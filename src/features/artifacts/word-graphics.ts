import JSZip from "jszip";
import { randomUUID } from "node:crypto";
import { addGraphic, chartGraphic, picture, readGraphic, relations, rootXml, sizeOf } from "./graphic-package";
import { xmlText, boxSchema, decodeBox, wordFigure, type Box } from "./office-graphic";
import { drawingNs } from "./native-chart";

// Preserve the position of block drawings through the paragraph and list converters.
export function extractFigures(doc:Document) {
  const boxes:Box[]=[];
  const token="PW"+randomUUID();
  for (const figure of doc.querySelectorAll("figure[data-office]")) {
    const box=decodeBox(figure.getAttribute("data-office") ?? "");
    if (!box) { figure.remove(); continue; }
    const p=doc.createElement("p");
    p.setAttribute("style","text-align:center");
    p.textContent=token+boxes.length;
    boxes.push(box);
    figure.replaceWith(p);
  }
  return async (buffer:Buffer,maxWidth:number)=>{
    if (!boxes.length) return buffer;
    const zip=await JSZip.loadAsync(buffer);
    const part="word/document.xml";
    let xml=await zip.file(part)!.async("text");
    for (const [i,{graphic:g,w,h}] of boxes.entries()) {
      const id=await addGraphic(zip,part,String(i+1),g);
      const ratio=Math.min(1,maxWidth/w);
      const cx=Math.round(w*ratio*9525),cy=Math.round(h*ratio*9525);
      const drawing=g.kind==="image" ? `<a:graphic xmlns:a="${drawingNs}main"><a:graphicData uri="${drawingNs}picture">${picture("pic",id,i+1,g.alt,cx,cy)}</a:graphicData></a:graphic>` : chartGraphic(id);
      xml=xml.replace(new RegExp("<w:t[^>]*>"+token+i+"</w:t>"),()=>`<w:drawing><wp:inline xmlns:wp="${drawingNs}wordprocessingDrawing" distT="0" distB="0" distL="0" distR="0">
        <wp:extent cx="${cx}" cy="${cy}"/><wp:docPr id="${i+1}" name="Object ${i+1}" descr="${xmlText(g.kind==="image"?g.alt:g.title)}"/>${drawing}</wp:inline></w:drawing>`);
    }
    zip.file(part,xml);
    return zip.generateAsync({type:"nodebuffer",compression:"DEFLATE"});
  };
}

export async function prepareWordDrawings(buffer:Buffer) {
  const zip=await JSZip.loadAsync(buffer);
  const path="word/document.xml";
  const xml=await zip.file(path)?.async("text");
  const token="PW"+randomUUID();
  const figures:string[]=[];
  if (xml && xml.length<=8_000_000 && xml.includes("<w:drawing")) {
    const links=await relations(zip,path);
    const pieces=xml.split(/(<w:drawing\b[^>]*>[\s\S]*?<\/w:drawing>)/);
    for (let i=1;i<pieces.length;i+=2) {
      const el=rootXml(pieces[i]);
      const graphic=await readGraphic(zip,links,el,"pic");
      if (!graphic) continue;
      const size=sizeOf(el,"wp:extent",9525);
      const box=boxSchema.safeParse({graphic,x:0,y:0,...size});
      if (!box.success) continue;
      pieces[i]="<w:t>"+token+figures.length+"</w:t>";
      figures.push(wordFigure(box.data));
    }
    if (figures.length) {
      zip.file(path,pieces.join(""));
      buffer=await zip.generateAsync({type:"nodebuffer"});
    }
  }
  function restore(html:string) {
    return html.replace(new RegExp("<p[^>]*>"+token+"(\\d+)</p>|"+token+"(\\d+)","g"),
      (_,a,b)=>figures[Number(a ?? b)] ?? "");
  }
  return {buffer,zip,xml,restore};
}
