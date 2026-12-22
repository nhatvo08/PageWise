import JSZip from "jszip";
import { DOMParser } from "linkedom";
import { sceneSchema, type Layer, type Scene } from "./scene";
import { sceneForSlide, slideFromScene } from "./slide-scene";
import type { SlideDeckData, SlideLayoutId, SlideThemeId } from "./structured-types";

const geom = {rect:"rect",ellipse:"ellipse",text:"rect",note:"roundRect",line:"line",ink:"line",
  star:"star5",diamond:"diamond",triangle:"triangle",arrow:"rightArrow"};
const alignment = {left:"l",right:"r",center:"ctr"};
const emu = 12700;
const units = (n:number) => Math.round(n*emu);
const escape = (s:string) => s.replaceAll("&","&amp;").replaceAll("<","&lt;").replaceAll(">","&gt;")
  .split("").filter(c=>c==="\t" || c.charCodeAt(0)>=32).join("");
const paint = (hex:string,opacity=1) => hex==="none" ? "<a:noFill/>" :
  '<a:solidFill><a:srgbClr val="'+hex.slice(1)+'"><a:alpha val="'+Math.round(opacity*100000)+'"/></a:srgbClr></a:solidFill>';

function shape(l:Layer,index:number) {
  const preset = l.radius && geom[l.type]==="rect" ? "roundRect" : geom[l.type];
  const r = Math.round(Math.min(.5,l.radius/Math.min(l.w,l.h))*100000);
  const radius = preset==="roundRect" ? '<a:gd name="adj" fmla="val '+r+'"/>' : "";
  const text = l.text.split("\n").map(line =>
    `<a:p><a:pPr algn="${alignment[l.align]}"><a:buNone/></a:pPr><a:r><a:rPr sz="${Math.round(100*l.size)}" b="${+l.bold}">${paint(l.color,l.opacity)}<a:latin typeface="${l.font}"/></a:rPr><a:t>${escape(line)}</a:t></a:r></a:p>`
  ).join("");
  return `<p:sp>
    <p:nvSpPr><p:cNvPr id="${index+2}" name="PW-${l.role ?? "shape"}-${l.type}"/><p:cNvSpPr txBox="${+(l.type==="text")}"><a:spLocks noMove="${+l.locked}" noResize="${+l.locked}"/></p:cNvSpPr><p:nvPr/></p:nvSpPr>
    <p:spPr><a:xfrm rot="${Math.round(l.rotation*60000)}"><a:off x="${units(l.x)}" y="${units(l.y)}"/><a:ext cx="${units(l.w)}" cy="${units(l.h)}"/></a:xfrm>
      <a:prstGeom prst="${preset}"><a:avLst>${radius}</a:avLst></a:prstGeom>${paint(l.fill,l.opacity)}
      <a:ln w="${units(l.weight)}">${paint(l.stroke,l.opacity)}</a:ln>
    </p:spPr>
    <p:txBody><a:bodyPr anchor="t" wrap="square" lIns="25400" rIns="25400" tIns="0" bIns="0"/><a:lstStyle/>${text}</p:txBody>
  </p:sp>`;
}

function slideXml(scene: Scene, theme:SlideThemeId, layout:SlideLayoutId) {
  return `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<p:sld xmlns:a="http://schemas.openxmlformats.org/drawingml/2006/main" xmlns:p="http://schemas.openxmlformats.org/presentationml/2006/main">
  <p:cSld name="PW-${theme}-${layout}">
    <p:bg><p:bgPr>${paint(scene.background)}<a:effectLst/></p:bgPr></p:bg>
    <p:spTree>
      <p:nvGrpSpPr><p:cNvPr id="1" name=""/><p:cNvGrpSpPr/><p:nvPr/></p:nvGrpSpPr>
      <p:grpSpPr/>
      ${scene.layers.map(shape).join("\n")}
    </p:spTree>
  </p:cSld><p:clrMapOvr><a:masterClrMapping/></p:clrMapOvr>
</p:sld>`;
}

export async function renderSlides(buffer:Buffer, deck:SlideDeckData) {
  const zip = await JSZip.loadAsync(buffer);
  deck.slides.forEach((slide,i)=>{
    // Keep native flowing columns for untouched two-column outlines.
    if (!slide.scene && slide.layout==="two_column") return;
    const scene = sceneForSlide(slide,deck.theme);
    zip.file("ppt/slides/slide"+(i+1)+".xml",slideXml(scene,deck.theme,slide.layout ?? "content"));
  });
  return zip.generateAsync({type:"nodebuffer",compression:"DEFLATE"});
}

const node = (parent:Element | undefined,tag:string) => parent?.getElementsByTagName(tag)[0];
const attr = (parent:Element | undefined,tag:string,key:string) => node(parent,tag)?.getAttribute(key);
function fill(el?:Element) {
  const solid = Array.from(el?.children ?? []).find(c=>c.nodeName==="a:solidFill");
  const rgb = attr(solid,"a:srgbClr","val");
  return rgb ? "#"+rgb : "none";
}

// Read actual DrawingML so moving or editing an exported shape in PowerPoint survives a re-import.
export function readSlideScene(xml:string,notes?:string) {
  if (!xml.includes("PW-")) return;
  const root = new DOMParser().parseFromString(xml,"text/xml").documentElement as unknown as Element;
  const m = attr(root,"p:cSld","name")?.match(/^PW-(corporate|academic|light|dark)-(title|content|two_column)$/);
  if (!m) return;
  const layers = Array.from(root.getElementsByTagName("p:sp")).map(el=>{
    const [,role,type] = attr(el,"p:cNvPr","name")?.split("-") ?? [];
    const props = node(el,"p:spPr");
    const w = Number(attr(props,"a:ext","cx"))/emu, h = Number(attr(props,"a:ext","cy"))/emu;
    const p = node(el,"a:rPr");
    const align = attr(el,"a:pPr","algn");
    const round = Number(attr(props,"a:gd","fmla")?.split(" ")[1] ?? 0);
    return {role:role==="shape"?undefined:role,type,
      x:Number(attr(props,"a:off","x"))/emu,y:Number(attr(props,"a:off","y"))/emu,w,h,
      rotation:Number(attr(props,"a:xfrm","rot") ?? 0)/60000,
      opacity:Number(attr(el,"a:alpha","val") ?? 100000)/100000,
      fill:fill(props),stroke:fill(node(props,"a:ln")),weight:Number(attr(props,"a:ln","w") ?? 0)/emu,
      radius:Math.round(Math.min(w,h)*round/100000),
      text:Array.from(el.getElementsByTagName("a:p")).map(par=>
        Array.from(par.getElementsByTagName("a:t")).map(t=>t.textContent).join("")).join("\n"),
      locked:attr(el,"a:spLocks","noMove")==="1",color:fill(p)==="none"?undefined:fill(p),
      font:attr(p,"a:latin","typeface") ?? undefined,bold:p?.getAttribute("b")==="1",
      align:align==="ctr"?"center":align==="r"?"right":"left",size:Number(p?.getAttribute("sz") ?? 2400)/100,
    };
  });
  const scene = sceneSchema.safeParse({width:960,height:540,background:fill(node(root,"p:bgPr")),layers});
  if (!scene.success) return;
  return {theme:m[1] as SlideThemeId,slide:slideFromScene({title:"",notes,layout:m[2] as SlideLayoutId},scene.data)};
}
