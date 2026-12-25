import { describe, expect, it } from "vitest";
import JSZip from "jszip";
import {
  arrangeLayers, changeSheetName, computeWordPagination, editSheetStructure, fillRight, makeLayer, moveLayers,
  pageAtPosition, pageSetup, sheetRange, spreadsheetReader, wordArticle, wordPageMetrics, type SpreadsheetSheetData,
} from "@/features/artifacts";
import { buildExportedArtifactBinary, inspectFileBufferToArtifact } from "@/features/artifacts/server";

async function reopen(format:"xlsx"|"pptx"|"docx",content:string) {
  const {buffer,fileName}=await buildExportedArtifactBinary({format,title:"Office",content});
  const {code}=await inspectFileBufferToArtifact({buffer,fileName,id:"office",fileUrl:"",origin:"attachment"});
  return {code,zip:await JSZip.loadAsync(buffer)};
}

describe("Workbook calculations",()=>{
  it("evaluates lazy branches, conditional aggregates, text, lookup and math",()=>{
    const rows=[
      ["Tea",2],["Coffee",3],["Tea",5],
      ['=IF(AND(B1<B3,OR(TRUE,FALSE)),UPPER(A1)&" "&B1,1/0)','=COUNTIF(B1:B3,">="&B2)'],
      ['=SUMIF(A1:A3,"tea",B1:B3)','=AVERAGEIF(A1:A3,"Tea",B1:B3)'],
      ['=VLOOKUP("Coffee",A1:B3,2,FALSE)','=IFERROR(VLOOKUP("X",A1:B3,2,0),"missing")'],
      ["=100*25%+2^3","=ROUND(-2.5,0)"],
      ["=IF(TRUE,4,A8)","=COUNTA(A1:B3)"],
      ["=SUM(A9:B9)","=SUM(A1:XFD999999)"],
    ];
    const read=spreadsheetReader(rows);
    expect(rows.slice(3).map((_,i)=>[read(i+3,0),read(i+3,1)])).toEqual([
      ["TEA 2","2"],["7","3.5"],["3","missing"],["33","-3"],["4","6"],["#CYCLE!","#REF!"],
    ]);
  });

  it("preserves qualified refs across rename and reports deletion or cross-sheet cycles",()=>{
    const sheets=[
      {name:"Q 1",rows:[[4,3,"=Data!C1"]]},
      {name:"Data",rows:[["=SUM('Q 1'!A1:B1)",'="Q 1!A1"', "='Q 1'!C1"]]},
    ];
    const changed=changeSheetName(sheets,0,"O'Brien");
    expect(changed[1].rows[0][0]).toBe("=SUM('O''Brien'!A1:B1)");
    const read=spreadsheetReader(changed[1].rows,changed,1);
    expect([read(0,0),read(0,1),read(0,2)]).toEqual(["7","Q 1!A1","#CYCLE!"]);
    expect(sheetRange(changed[1].rows,[0],{row:0,col:0},{row:0,col:1},read).sum).toBe(7);
    expect(spreadsheetReader(changeSheetName(changed,0)[0].rows)(0,0)).toBe("#REF!");
  });

  it("adjusts ranges and absolute references across sheets while editing rows or columns",()=>{
    const data={name:"Q 1",rows:[[2,8],["=SUM($A$1:B1)",4]],widths:{1:123},styles:{B1:{bold:true}}};
    const summary={name:"Total",rows:[["=SUM('Q 1'!$A$1:B2)",'=B1&"B1"', "='Q 1'!$B$1"]]};
    const inserted=editSheetStructure([data,summary],0,"col",1,1);
    expect(inserted[0]).toMatchObject({rows:[[2,"",8],["=SUM($A$1:C1)","",4]],widths:{2:123},styles:{C1:{bold:true}}});
    expect(inserted[1].rows[0]).toEqual(["=SUM('Q 1'!$A$1:C2)",'=B1&"B1"', "='Q 1'!$C$1"]);
    const removed=editSheetStructure(inserted,0,"row",0,-1);
    expect(removed[0].rows[0][0]).toBe("=SUM(#REF!)");
    expect(removed[1].rows[0]).toEqual(["=SUM('Q 1'!$A$1:C1)",'=B1&"B1"', "=#REF!"]);
  });

  it("copies formulas and formatting horizontally, leaving the original untouched",()=>{
    const sheet={name:"Prices",rows:[['=A$1+$B3+Z1&"A1"']],styles:{A1:{size:14}}};
    const next=fillRight(sheet,new Set([0]),0,2);
    expect(next.rows[0][2]).toBe('=C$1+$B3+AB1&"A1"');
    expect(next.styles.C1).toEqual({size:14});
    expect(sheet.rows[0]).toHaveLength(1);
  });

  it("round trips real Excel conditional formatting and cell borders",async()=>{
    const sheet:SpreadsheetSheetData={name:"Sales",rows:[[10],["=A1*2"]],
      styles:{A2:{underline:true,size:14,border:true,rule:{op:"gt",threshold:15,fill:"#abc123"}}}};
    const {zip,code}=await reopen("xlsx",JSON.stringify({sheets:[sheet]}));
    const xml=await zip.file("xl/worksheets/sheet1.xml")!.async("string");
    expect(xml).toContain('operator="greaterThan"');
    expect(JSON.parse(code).sheets[0]).toMatchObject(sheet);
  });
});

describe("Word layout",()=>{
  it("reopens paragraph, section, page break, footer field and merged cells",async()=>{
    const page={...pageSetup(""),paper:"Letter" as const,margin:25,landscape:true,
      header:"Kế hoạch & <2026>",footer:"Internal",numbered:true};
    const source=wordArticle('<p style="margin-left: 36pt; line-height: 2; margin-bottom: 12pt">First</p>'+
      '<div data-page-break="true"></div><p>Second</p>'+
      '<table><tr><td colspan="2"><p>Merged</p></td></tr><tr><td>A</td><td>B</td></tr></table>',page);
    const {zip,code}=await reopen("docx",source);
    const xml=await zip.file("word/document.xml")!.async("string");
    for (const s of ['w:orient="landscape"','w:line="480"','w:after="240"','w:left="720"','w:type="page"','w:gridSpan']) expect(xml).toContain(s);
    expect(code).toContain("data-page-break");
    expect(code).toContain('colspan="2"');
    expect(code).toContain("line-height: 2");
    expect(pageSetup(code)).toEqual(page);
  });

  it("paginates manual page breaks and overflowing blocks into separate pages",()=>{
    const metrics=wordPageMetrics(794,210,297,20,20);
    // Manual page break creates page 2 and positions the break height across the page gap
    const manual=computeWordPagination([
      {pos:0,nodeSize:10,isPageBreak:false,height:40,marginTop:0,marginBottom:10},
      {pos:10,nodeSize:1,isPageBreak:true,height:0,marginTop:0,marginBottom:0},
      {pos:11,nodeSize:10,isPageBreak:false,height:40,marginTop:0,marginBottom:10},
    ],metrics);
    expect(manual.pageCount).toBe(2);
    expect(manual.breaks).toHaveLength(1);
    expect(manual.breaks[0].height).toBe(metrics.pageHeight+metrics.gap-50);
    expect(pageAtPosition(manual,2)).toBe(1);
    expect(pageAtPosition(manual,14)).toBe(2);

    // Natural overflow pushes the overflowing block onto page 2 with a spacer
    const bodyHeight=metrics.pageHeight-2*metrics.margin;
    const overflow=computeWordPagination([
      {pos:0,nodeSize:10,isPageBreak:false,height:bodyHeight-20,marginTop:0,marginBottom:10},
      {pos:10,nodeSize:10,isPageBreak:false,height:60,marginTop:0,marginBottom:10},
    ],metrics);
    expect(overflow.pageCount).toBe(2);
    expect(overflow.spacers).toHaveLength(1);
    expect(overflow.spacers[0]).toEqual({pos:10,height:metrics.pageHeight+metrics.gap-(bodyHeight-10),kind:"block"});
    expect(pageAtPosition(overflow,12)).toBe(2);
  });
});

describe("Slide editing",()=>{
  it("aligns, spaces and moves a selection within bounds, skipping locked layers",()=>{
    const items=[makeLayer("rect",0,0,{w:50}),makeLayer("rect",90,10,{w:30}),
      makeLayer("rect",200,90,{w:60}),makeLayer("star",60,20,{locked:true})];
    const ids=[0,2,1,3];
    const spaced=arrangeLayers(items,ids,"spaceX");
    expect(spaced.map(l=>l.x)).toEqual([0,110,200,60]);
    const aligned=arrangeLayers(spaced,ids,"bottom");
    expect(aligned.map(l=>l.y)).toEqual([90,90,90,20]);
    expect(moveLayers(aligned,ids,100,0,300,540).map(l=>l.x)).toEqual([40,150,240,60]);
    expect(items[0].y).toBe(0);
  });
  it("uses presentation order and imports standard positioned shapes without Pagewise tags",async()=>{
    const slides=[{title:"First",notes:"One"},{title:"Second",notes:"Two"}];
    const {zip}=await reopen("pptx",JSON.stringify({slides}));
    const main=await zip.file("ppt/presentation.xml")!.async("text");
    const ids=main.match(/<p:sldId\s[^>]*\/>/g)!;
    expect(ids).toHaveLength(2);
    zip.file("ppt/presentation.xml",main.replace(ids[0],"TEMP_ID").replace(ids[1],ids[0]).replace("TEMP_ID",ids[1]));
    const path="ppt/slides/slide2.xml";
    zip.file(path,(await zip.file(path)!.async("text")).replaceAll("PW-","Office-"));
    const buffer=await zip.generateAsync({type:"nodebuffer"});
    const {code}=await inspectFileBufferToArtifact({buffer,fileName:"external.pptx",id:"x",fileUrl:"",origin:"attachment"});
    const deck=JSON.parse(code);
    expect(deck.slides.map((s:{title:string})=>s.title)).toEqual(["Second","First"]);
    expect(deck.slides[0].notes).toContain("Two");
    expect(deck.slides[0].scene.layers[1]).toMatchObject({type:"text",text:"Second",role:"title"});
  });

  it("writes native PowerPoint transitions and hidden flags",async()=>{
    const slides=[{title:"One",transition:"fade"},{title:"Two",hidden:true,transition:"push"},{title:"Three",transition:"wipe"}];
    const {zip,code}=await reopen("pptx",JSON.stringify({slides}));
    const xml=await zip.file("ppt/slides/slide2.xml")!.async("text");
    expect(xml).toContain('show="0"');
    expect(xml).toContain('<p:push dir="l"/>');
    expect(JSON.parse(code).slides).toMatchObject(slides);
  });
});
