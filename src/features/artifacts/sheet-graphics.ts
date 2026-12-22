import JSZip from "jszip";
import type { SpreadsheetSheetData as Sheet } from "./structured-types";
import { addGraphic, chartGraphic, linkPart, picture, readGraphic, relations, rootXml, sizeOf } from "./graphic-package";
import { attr, first, tags, drawingNs, relationNs } from "./native-chart";
import { boxSchema, fromRange, type Box } from "./office-graphic";
import { spreadsheetReader } from "./formula";

export async function addSheetGraphics(buffer:Buffer,sheets:Sheet[]) {
  if (!sheets.some(s=>s.graphics?.length)) return buffer;
  const zip=await JSZip.loadAsync(buffer);
  for (const [i,s] of sheets.entries()) {
    if (!s.graphics?.length) continue;
    const part="xl/worksheets/sheet"+(i+1)+".xml";
    const drawing="xl/drawings/drawing"+(i+1)+".xml";
    const xml=await zip.file(part)!.async("text");
    zip.file(part,xml.replace("</worksheet>",`<drawing xmlns:r="${relationNs}" r:id="rIdGraphics"/></worksheet>`));
    await linkPart(zip,part,"rIdGraphics","drawing",drawing,"application/vnd.openxmlformats-officedocument.drawing+xml");
    const read=spreadsheetReader(s.rows,sheets,i);
    const shapes=[];
    for (const [j,box] of s.graphics.entries()) {
      const {graphic:g,x,y,w,h}=box;
      const current=g.kind!=="image" && g.range ? {...g,data:fromRange(g.range,read) ?? g.data} : g;
      const id=await addGraphic(zip,drawing,(i+1)+"x"+(j+1),current,s.name);
      const cx=Math.round(w*9525),cy=Math.round(h*9525);
      const content=g.kind==="image" ? picture("xdr",id,j+2,g.alt,cx,cy) :
        `<xdr:graphicFrame macro=""><xdr:nvGraphicFramePr><xdr:cNvPr id="${j+2}" name="Chart ${j+1}"/><xdr:cNvGraphicFramePr/></xdr:nvGraphicFramePr>
        <xdr:xfrm><a:off x="0" y="0"/><a:ext cx="${cx}" cy="${cy}"/></xdr:xfrm>${chartGraphic(id)}</xdr:graphicFrame>`;
      shapes.push(`<xdr:oneCellAnchor><xdr:from><xdr:col>${Math.floor(x)}</xdr:col><xdr:colOff>0</xdr:colOff><xdr:row>${Math.floor(y)}</xdr:row><xdr:rowOff>0</xdr:rowOff></xdr:from>
        <xdr:ext cx="${cx}" cy="${cy}"/>${content}<xdr:clientData/></xdr:oneCellAnchor>`);
    }
    zip.file(drawing,`<xdr:wsDr xmlns:xdr="${drawingNs}spreadsheetDrawing" xmlns:a="${drawingNs}main">${shapes.join("")}</xdr:wsDr>`);
  }
  return zip.generateAsync({type:"nodebuffer",compression:"DEFLATE"});
}
export async function readSheetGraphics(buffer:Buffer,sheets:Sheet[]) {
  const zip=await JSZip.loadAsync(buffer);
  const book=await relations(zip,"xl/workbook.xml");
  const records=tags(rootXml(await zip.file("xl/workbook.xml")!.async("text")),"sheet");
  for (const [i,sheet] of sheets.entries()) {
    const part=book.get(records[i]?.getAttribute("r:id") ?? "") ?? "xl/worksheets/sheet"+(i+1)+".xml";
    const links=await relations(zip,part);
    const path=Array.from(links.values()).find(p=>/^xl\/drawings\/drawing\d+\.xml$/.test(p));
    if (!path) continue;
    const xml=await zip.file(path)?.async("text");
    if (!xml) continue;
    const refs=await relations(zip,path);
    const boxes:Box[]=[];
    for (const el of Array.from(rootXml(xml).children).slice(0,40)) {
      const g=await readGraphic(zip,refs,el,"xdr",sheet.name);
      if (!g) continue;
      const from=first(el,"xdr:from"),to=first(el,"xdr:to");
      const pos=(node:Element|undefined,key:string)=>Number(first(node,"xdr:"+key)?.textContent ?? 0);
      const x=pos(from,"col"),y=pos(from,"row");
      const size=sizeOf(el,"xdr:ext",9525);
      const w=size.w || Number(attr(el,"a:ext","cx"))/9525 || Math.max(80,(pos(to,"col")-x)*90);
      const h=size.h || Number(attr(el,"a:ext","cy"))/9525 || Math.max(50,(pos(to,"row")-y)*24);
      if (g.kind!=="image" && g.range) {
        const values=fromRange(g.range,spreadsheetReader(sheet.rows,sheets,i));
        if (values) g.data=values;
      }
      const box=boxSchema.safeParse({graphic:g,x,y,w,h});
      if (box.success) boxes.push(box.data);
    }
    if (boxes.length) sheet.graphics=boxes;
  }
  return sheets;
}
