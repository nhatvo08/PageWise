import { describe, expect, it } from "vitest";
import JSZip from "jszip";
import {
  applySlideTheme, buildArtifactSeed, boardSchema, changeRange, formatCell, makeLayer,
  paletteFor, replacePaint, resizeDesign, relayoutSlide, removeSheetRow, sceneForSlide, shiftFormula, slideFromScene, toSvg, validSheetName,
} from "@/features/artifacts";
import { buildExportedArtifactBinary, inspectFileBufferToArtifact } from "@/features/artifacts/server";

async function roundTrip(format:"docx"|"xlsx"|"pptx", content:string) {
  const {buffer,fileName} = await buildExportedArtifactBinary({format,title:"Sample",content});
  const artifact = await inspectFileBufferToArtifact({id:"sample",fileName,buffer,fileUrl:"",origin:"attachment"});
  return {zip:await JSZip.loadAsync(buffer),code:artifact.code};
}

describe("Office editors",()=>{
  it("writes Word styles, text emphasis and real tables",async()=>{
    const {zip,code} = await roundTrip("docx",'<article><h1>Kế hoạch</h1><p style="text-align: center"><strong>Đề xuất</strong> <span style="color: #345678; font-size: 18pt">A &amp; B</span></p><table><tr><td>123</td><td>ABC</td></tr></table></article>');
    const xml = await zip.file("word/document.xml")!.async("text");
    for (const value of ["Heading1","<w:tbl>","345678",'w:val="36"','w:val="center"']) expect(xml).toContain(value);
    expect(code).toContain("<strong>Đề xuất</strong>");
    expect(code).toContain("<table>");
    expect(code).toContain("text-align: center");
    expect(code).toContain("color: #345678");
    expect(code).toContain("font-size: 18pt");
    expect(code).toContain("Kế hoạch");
  });

  it("retains styles, freeze, widths, text IDs and formulas through Excel",async()=>{
    const sheet = {name:"Sales",rows:[["ID","Rate"],["0012",0.5],["Total","=SUM(B2:B2)"]],
      widths:{"1":175},freeze:true,styles:{B2:{bold:true,fill:"#00ccff",format:"percent",align:"right"}}};
    const {code} = await roundTrip("xlsx",JSON.stringify({sheets:[sheet]}));
    expect(JSON.parse(code).sheets[0]).toMatchObject(sheet);
    expect(formatCell("0.5","percent","en")).toBe("50%");
    expect(validSheetName("sales",[{name:sheet.name,rows:sheet.rows}],1)).toBe(false);
  });

  it("fills visible rows using absolute and relative references without rewriting strings",()=>{
    const formula = '=SUM(A1:$B$5,$B1,C$8,"A1")';
    const sheet = {name:"F",rows:[[formula],["hidden"]],styles:{A1:{bold:true}}};
    const filled = changeRange(sheet,new Set([0,2]),0,0,"fill");
    expect(filled.rows).toEqual([[formula],["hidden"],['=SUM(A3:$B$5,$B3,C$8,"A1")']]);
    expect(filled.styles.A3).toEqual({bold:true});
    expect(removeSheetRow(filled,1).styles?.A2).toEqual({bold:true});
    expect(shiftFormula("=A1+A2", -1,0)).toBe("=#REF!+A1");
  });

  it("preserves editable DrawingML, speaker notes and layer order when reopening",async()=>{
    const slide = {title:"A & B",notes:"Private notes",bullets:["A","B"]};
    const scene = sceneForSlide(slide,"dark");
    scene.layers.push(makeLayer("star",413,140,{rotation:32,opacity:.6,fill:"#ab1234",text:"28"}));
    const changed = applySlideTheme(relayoutSlide(slideFromScene(slide,scene),"two_column","dark"),"light");
    const {zip,code} = await roundTrip("pptx",JSON.stringify({theme:"light",slides:[changed]}));
    const xml = await zip.file("ppt/slides/slide1.xml")!.async("text");
    expect(xml).toContain('prst="star5"');
    expect(xml).toContain("A &amp; B");
    expect(xml).not.toContain(slide.notes);
    const deck = JSON.parse(code);
    expect(deck.theme).toBe("light");
    expect(deck.slides[0]).toMatchObject({...slide,layout:"two_column"});
    expect(deck.slides[0].scene.layers.at(-1)).toMatchObject(scene.layers.at(-1)!);
  });

  it("resizes without stretching circles and updates shared colors except on locked objects",()=>{
    const source = '<svg><rect fill="#3355FF"/></svg>';
    const scene = {width:1200,height:480,background:"#ffffff",layers:[
      makeLayer("ellipse",20,30,{w:100,h:100,fill:"#3355ff"}),
      makeLayer("rect",20,70,{fill:"#3355ff",locked:true}),
    ]};
    const resized = resizeDesign(scene,1080,1080);
    expect(resized.layers[0].w).toBe(resized.layers[0].h);
    expect(paletteFor(scene,source)).toEqual(["#ffffff","#3355ff"]);
    const changed = replacePaint(scene,source,"#3355ff","#cc2244");
    expect(changed.scene.layers.map(l=>l.fill)).toEqual(["#cc2244","#3355ff"]);
    expect(changed.original).toContain("#cc2244");
  });

  it("keeps legacy notes and escapes user text in SVG",()=>{
    const board = JSON.parse(buildArtifactSeed("whiteboard","vi").code);
    expect(boardSchema.parse(board).cards.length).toBeGreaterThan(0);
    const svg = toSvg({width:800,height:600,background:"#ffffff",layers:[makeLayer("text",1,2,{text:'<g id="A">&B'})]});
    expect(svg).not.toContain('<g id="A">');
    expect(svg).toContain("data-pw-layer");
  });
});
