import JSZip from "jszip";
import ExcelJS from "exceljs";
import path from "node:path";
import { DOMParser } from "linkedom";
import { attr, chartPart, drawingNs, first, readChart, relationNs, tags } from "./native-chart";
import { graphicSchema, xmlText, type Graphic } from "./office-graphic";

const dir=path.posix;
const pkg="http://schemas.openxmlformats.org/package/2006/relationships";
export const rootXml=(xml:string)=>new DOMParser().parseFromString(xml,"text/xml").documentElement as unknown as Element;
const relPath=(part:string)=>dir.join(dir.dirname(part),"_rels",dir.basename(part)+".rels");
export async function relations(zip:JSZip,part:string) {
  const xml=await zip.file(relPath(part))?.async("text");
  const refs=new Map<string,string>();
  if (xml) for (const link of tags(rootXml(xml),"Relationship")) {
    const target=link.getAttribute("Target") ?? "";
    if (link.getAttribute("TargetMode")==="External" || !target) continue;
    const resolved=dir.normalize(target.startsWith("/") ? target.slice(1) : dir.join(dir.dirname(part),target));
    if (resolved.startsWith(part.split("/")[0]+"/")) refs.set(link.getAttribute("Id") ?? "",resolved);
  }
  return refs;
}
export async function linkPart(zip:JSZip,part:string,id:string,kind:string,target:string,mime:string) {
  const rel=relPath(part);
  const xml=await zip.file(rel)?.async("text") ?? `<Relationships xmlns="${pkg}"></Relationships>`;
  const link=`<Relationship Id="${id}" Type="${relationNs}/${kind}" Target="${dir.relative(dir.dirname(part),target)}"/>`;
  zip.file(rel,xml.replace(/<Relationships([^>]*)\/>/,"<Relationships$1></Relationships>").replace("</Relationships>",link+"</Relationships>"));
  const types=await zip.file("[Content_Types].xml")!.async("text");
  zip.file("[Content_Types].xml",types.replace("</Types>",`<Override PartName="/${target}" ContentType="${mime}"/></Types>`));
}

export async function addGraphic(zip:JSZip,part:string,key:string,g:Graphic,sheet?:string) {
  const folder=part.split("/")[0], id="rIdPW"+key;
  if (g.kind==="image") {
    const ext=g.src.startsWith("data:image/png")?"png":"jpeg";
    const file=folder+"/media/pw"+key+"."+ext;
    zip.file(file,Buffer.from(g.src.split(",")[1],"base64"));
    await linkPart(zip,part,id,"image",file,"image/"+ext);
  } else {
    const file=folder+"/charts/chart"+key+".xml";
    zip.file(file,chartPart(g,sheet));
    await linkPart(zip,part,id,"chart",file,"application/vnd.openxmlformats-officedocument.drawingml.chart+xml");
    if (!sheet) {
      const book=new ExcelJS.Workbook();
      book.addWorksheet("Data").addRows(g.data);
      const data=folder+"/embeddings/Data"+key+".xlsx";
      zip.file(data,await book.xlsx.writeBuffer());
      await linkPart(zip,file,"rIdData","package",data,"application/vnd.openxmlformats-officedocument.spreadsheetml.sheet");
    }
  }
  return id;
}

export function chartGraphic(id:string) {
  return `<a:graphic xmlns:a="${drawingNs}main"><a:graphicData uri="${drawingNs}chart"><c:chart xmlns:c="${drawingNs}chart" xmlns:r="${relationNs}" r:id="${id}"/></a:graphicData></a:graphic>`;
}
export function picture(prefix:"pic"|"p"|"xdr",id:string,index:number,alt:string,cx:number,cy:number,x=0,y=0,rot=0,opacity=1,locked=false) {
  return `<${prefix}:pic xmlns:a="${drawingNs}main" xmlns:r="${relationNs}" xmlns:pic="${drawingNs}picture">
    <${prefix}:nvPicPr><${prefix}:cNvPr id="${index}" name="Picture ${index}" descr="${xmlText(alt)}"/>
    <${prefix}:cNvPicPr><a:picLocks noMove="${+locked}" noResize="${+locked}"/></${prefix}:cNvPicPr>${prefix==="p"?"<p:nvPr/>":""}</${prefix}:nvPicPr>
    <${prefix}:blipFill><a:blip r:embed="${id}"><a:alphaModFix amt="${Math.round(opacity*100000)}"/></a:blip><a:stretch><a:fillRect/></a:stretch></${prefix}:blipFill>
    <${prefix}:spPr><a:xfrm rot="${Math.round(rot*60000)}"><a:off x="${x}" y="${y}"/><a:ext cx="${cx}" cy="${cy}"/></a:xfrm><a:prstGeom prst="rect"><a:avLst/></a:prstGeom></${prefix}:spPr>
  </${prefix}:pic>`;
}

// The category heading and unused series in a pie chart are present only
// in the embedded workbook. Read simple Data sheets without opening external links.
async function embeddedTable(zip:JSZip,path:string) {
  const links=await relations(zip,path);
  const name=Array.from(links.values()).find(v=>v.endsWith(".xlsx"));
  const file=name && zip.file(name);
  if (!file) return;
  try {
    const bytes=await file.async("nodebuffer");
    if (bytes.length>2000000) return;
    const book=await JSZip.loadAsync(bytes);
    const main=await book.file("xl/workbook.xml")?.async("text");
    if (!main || attr(rootXml(main),"sheet","name")!=="Data") return;
    const strings=await book.file("xl/sharedStrings.xml")?.async("text");
    const xml=await book.file("xl/worksheets/sheet1.xml")?.async("text");
    if (!xml || xml.length>1_000_000 || (strings?.length ?? 0)>1_000_000) return;
    const list=strings ? tags(rootXml(strings),"si").map(el=>el.textContent ?? "") : [];
    const rows=tags(rootXml(xml),"row");
    if (rows.length>201) return;
    return rows.map(r=>tags(r,"c").map(c=>{
      const v=first(c,"v")?.textContent ?? "";
      return c.getAttribute("t")==="s" ? list[Number(v)] ?? "" : v===""?"":Number(v);
    }));
  } catch { return; }
}

export async function readGraphic(zip:JSZip,links:Map<string,string>,el:Element,prefix:string,sheet?:string):Promise<Graphic|undefined> {
  const chart=attr(el,"c:chart","r:id");
  const id=chart || attr(el,"a:blip","r:embed");
  const target=id && links.get(id);
  if (!target) return;
  const file=zip.file(target);
  if (!file) return;
  if (chart) {
    const root=rootXml(await file.async("text"));
    const data=readChart(root,sheet);
    if (data && !sheet && first(first(root,"c:cat"),"c:f")?.textContent?.match(/^'?Data'?!\$A\$2:/)) {
      const table=await embeddedTable(zip,target);
      if (table?.length===data.data.length && table[0].length>=data.data[0].length) {
        data.data[0][0]=String(table[0][0] ?? "").slice(0,256);
        if (data.kind==="pie" && table[0].length>2 && table.every((r,i)=>String(r[0])===String(data.data[i][0]))) {
          const enriched=graphicSchema.safeParse({...data,data:table});
          if (enriched.success) return enriched.data;
        }
      }
    }
    return data;
  }
  const bytes=await file.async("nodebuffer");
  if (bytes.length>2_999_960) return;
  const mime=bytes[0]===137?"png":"jpeg";
  const alt=attr(el,prefix+":cNvPr","descr") || attr(el,"wp:docPr","descr") || "";
  return graphicSchema.safeParse({kind:"image",alt:alt.replaceAll("&quot;",'"').replaceAll("&lt;","<").replaceAll("&gt;",">").replaceAll("&apos;","'").replaceAll("&amp;","&").slice(0,200),src:"data:image/"+mime+";base64,"+bytes.toString("base64")}).data;
}
export function sizeOf(el:Element,tag:string,unit:number) {
  const extent=first(el,tag);
  return {w:Number(extent?.getAttribute("cx"))/unit,h:Number(extent?.getAttribute("cy"))/unit};
}
