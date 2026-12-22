import { describe,it,expect } from "vitest";
import { writeFile } from "node:fs/promises";
import { join } from "node:path";
import JSZip from "jszip";
import {
  defaultChart, fromRange, graphicBox, wordFigure, makeLayer, chartRows, previewUrl, parseWorkbookFromCode,
  parseSlideDeckFromCode, editSheetStructure, type Box, type SpreadsheetSheetData,
} from "@/features/artifacts";
import { buildExportedArtifactBinary, inspectFileBufferToArtifact } from "@/features/artifacts/server";

const png="data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mNk+A8AAQUBAScY42YAAAAASUVORK5CYII=";
const picture={...graphicBox({kind:"image",src:png,alt:"Logo & mark"},64,64),x:5,y:1};
const chart={...defaultChart(false),title:"Sales & costs",labels:true};
const sample=graphicBox(chart);
const styles={B2:{format:"vnd" as const,digits:3,font:"Georgia" as const,vertical:"top" as const}};
const sheet:SpreadsheetSheetData={name:"Quarter's data",rows:chart.data,styles,graphics:[
  {...sample,x:0,y:6,graphic:{...chart,range:"A1:C5"}},picture,
]};
const slide={title:"",notes:"Review margin",transition:"fade",scene:{width:960,height:540,background:"#ffffff",layers:[
  makeLayer("text",30,18,{text:"Metrics",italic:true,underline:true,role:"title"}),
  makeLayer("rect",32,96,{graphic:chart,w:480,h:288}),
  makeLayer("rect",612,116,{graphic:picture.graphic,w:64,h:64,rotation:15,opacity:.8}),
]}};
const word="<article><p>Start <sup>2</sup><sub>3</sub></p>"+wordFigure(sample)+wordFigure(picture)+
  '<table><tr><td style="background-color: #abcdef"><p>End</p></td></tr></table></article>';
const sources={xlsx:JSON.stringify({sheets:[sheet]}),docx:word,pptx:JSON.stringify({slides:[slide]})};

async function cycle(format:keyof typeof sources,content:string) {
  const {buffer,fileName}=await buildExportedArtifactBinary({format,content,title:"Studio"});
  const zip=await JSZip.loadAsync(buffer);
  const artifact=await inspectFileBufferToArtifact({buffer,id:"test",fileName,fileUrl:"",origin:"attachment"});
  return {zip,code:artifact.code,buffer};
}
describe("Native Office graphics",()=>{
  for (const format of ["xlsx","docx","pptx"] as const) {
    it("writes and reopens native graphics twice in "+format,async()=>{
      const result=await cycle(format,sources[format]);
      if (process.env.PW_GRAPHIC_FIXTURES) await writeFile(join(process.env.PW_GRAPHIC_FIXTURES,"Studio."+format),result.buffer);
      for (const {zip,code} of [result,await cycle(format,result.code)]) {
        const parts=Object.keys(zip.files);
        const files=parts.filter(p=>/\/charts\/chart[^/]+\.xml$/.test(p));
        expect(files).toHaveLength(1);
        const chartXml=await zip.file(files[0])!.async("text");
        expect(chartXml).toContain("Sales &amp; costs");
        expect(chartXml).toContain("<c:barChart>");
        expect(chartXml.match(/<c:ser>/g)).toHaveLength(2);
        expect(parts.filter(p=>p.endsWith(".png"))).toHaveLength(1);
        if (format==="xlsx") {
          const parsed=parseWorkbookFromCode(code,"xlsx").sheets[0];
          expect(parsed.graphics).toMatchObject(sheet.graphics!);
          expect(parsed.styles).toMatchObject(styles);
          expect(chartXml).toContain("'Quarter''s data'!$C$2:$C$5");
        } else {
          const book=parts.find(p=>p.endsWith(".xlsx"))!;
          expect(book).toBeTruthy();
          const embedded=await JSZip.loadAsync(await zip.file(book)!.async("nodebuffer"));
          expect(await embedded.file("xl/worksheets/sheet1.xml")!.async("text")).toContain("<v>63</v>");
          if (format==="docx") {
            expect(code.match(/data-office=/g)).toHaveLength(2);
            expect(code).toContain("Sales &amp; costs");
            expect(code).toContain("Quarter");
            expect(code).toContain("background-color: #abcdef");
            expect(code).toContain("<sup>2</sup>");
            expect(code).toContain("<sub>3</sub>");
            expect(code).toContain(png);
          } else {
            const theme=await zip.file("ppt/theme/theme1.xml")!.async("text");
            expect(theme.match(/<a:effectStyle>/g)).toHaveLength(3);
            expect(theme.match(/<a:ea typeface=/g)).toHaveLength(2);
            const layers=parseSlideDeckFromCode(code).slides[0].scene!.layers;
            expect(layers[0]).toMatchObject({italic:true,underline:true});
            expect(layers[1].graphic).toMatchObject(chart);
            expect(layers[2]).toMatchObject({graphic:picture.graphic,x:612,y:116,rotation:15,opacity:.8});
          }
        }
      }
    });
  }

  it("refreshes caches and updates anchors after structural edits",async()=>{
    const sheets=editSheetStructure([sheet],0,"row",0,1);
    sheets[0].rows[2][1]="=2*55";
    const {code,zip}=await cycle("xlsx",JSON.stringify({sheets}));
    const parsed=parseWorkbookFromCode(code,"xlsx").sheets[0];
    expect(parsed.graphics![0]).toMatchObject({y:7,graphic:{range:"A2:C6"}});
    const xml=await zip.file("xl/charts/chart1x1.xml")!.async("text");
    expect(xml).toContain("<c:v>110</c:v>");
    expect(xml).toContain("$B$3:$B$6");
  });

  it("round trips all chart types with negative values and escaped labels",async()=>{
    for (const kind of ["pie","area","line","bar","column"] as const) {
      const graphic={...chart,kind,data:[["Group","Data"],["<A>",-1],["B",2]]};
      const {code}=await cycle("pptx",JSON.stringify({slides:[{...slide,scene:{...slide.scene,
        layers:[makeLayer("rect",2,3,{graphic})]}}]}));
      const g=parseSlideDeckFromCode(code).slides[0].scene?.layers[0].graphic;
      expect(g).toMatchObject({kind,labels:true,title:chart.title});
      expect(g && "data" in g && g.data[1]).toEqual(["<A>",-1]);
      expect(decodeURIComponent(previewUrl(graphic))).not.toContain("<A>");
    }
  });

  it("does not reuse stale values after source cells are cleared or become errors",()=>{
    expect(fromRange("A1:B3",(r,c)=>[["Item","Sales"],["Q1",""],["Q2","#REF!"]][r][c]))
      .toEqual([["Item","Sales"],["Q1",""],["Q2",""]]);
  });

  it("rejects unsafe URLs, oversized ranges and ragged data",()=>{
    expect(chartRows([["A","B"],["1","oops"]])).toBeUndefined();
    expect(chartRows([["A","B"],["1","2","3"]])).toBeUndefined();
    expect(chartRows(Array.from({length:202},()=>["A","2"]))).toBeUndefined();
    const bad={graphic:{kind:"image",src:"https://example.com/not-embedded",alt:""}} as Box;
    const parsed=parseWorkbookFromCode(JSON.stringify({sheets:[{...sheet,graphics:[{...picture,...bad}]}]}),"xlsx");
    expect(parsed.sheets[0].graphics).toBeUndefined();
  });
});
