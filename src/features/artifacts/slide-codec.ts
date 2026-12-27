import { addGraphic, chartGraphic, picture, readGraphic, relations } from "./graphic-package";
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
    `<a:p><a:pPr algn="${alignment[l.align]}"><a:buNone/></a:pPr><a:r><a:rPr sz="${Math.round(100*l.size)}" b="${+l.bold}" i="${+!!l.italic}" u="${l.underline?"sng":"none"}">${paint(l.color,l.opacity)}<a:latin typeface="${l.font}"/></a:rPr><a:t>${escape(line)}</a:t></a:r></a:p>`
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

async function slideXml(scene: Scene, theme:SlideThemeId, layout:SlideLayoutId, zip:JSZip, part:string, slide:number) {
  const content=[];
  for (const [i,l] of scene.layers.entries()) {
    if (!l.graphic) {content.push(shape(l,i)); continue;}
    const id=await addGraphic(zip,part,slide+"x"+(i+1),l.graphic);
    const x=units(l.x), y=units(l.y), cx=units(l.w), cy=units(l.h);
    content.push(l.graphic.kind==="image" ? picture("p",id,i+2,l.graphic.alt,cx,cy,x,y,l.rotation,l.opacity,l.locked) :
      `<p:graphicFrame><p:nvGraphicFramePr><p:cNvPr id="${i+2}" name="Chart ${i+1}"/>
      <p:cNvGraphicFramePr><a:graphicFrameLocks noMove="${+l.locked}" noResize="${+l.locked}"/></p:cNvGraphicFramePr><p:nvPr/></p:nvGraphicFramePr>
      <p:xfrm><a:off x="${x}" y="${y}"/><a:ext cx="${cx}" cy="${cy}"/></p:xfrm>${chartGraphic(id)}</p:graphicFrame>`);
  }
  return `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<p:sld xmlns:a="http://schemas.openxmlformats.org/drawingml/2006/main" xmlns:p="http://schemas.openxmlformats.org/presentationml/2006/main">
  <p:cSld name="PW-${theme}-${layout}">
    <p:bg><p:bgPr>${paint(scene.background)}<a:effectLst/></p:bgPr></p:bg>
    <p:spTree>
      <p:nvGrpSpPr><p:cNvPr id="1" name=""/><p:cNvGrpSpPr/><p:nvPr/></p:nvGrpSpPr>
      <p:grpSpPr/>
      ${content.join("\n")}
    </p:spTree>
  </p:cSld><p:clrMapOvr><a:masterClrMapping/></p:clrMapOvr>
</p:sld>`;
}

export async function renderSlides(buffer:Buffer, deck:SlideDeckData) {
  const zip = await JSZip.loadAsync(buffer);
  for (const [i,slide] of deck.slides.entries()) {
    // Keep native flowing columns for untouched two-column outlines.
    const path="ppt/slides/slide"+(i+1)+".xml";
    let xml=!slide.scene && slide.layout==="two_column" && !slide.transition && !slide.hidden
      ? await zip.file(path)!.async("text")
      : await slideXml(sceneForSlide(slide,deck.theme),deck.theme,slide.layout ?? "content",zip,path,i+1);
    if (slide.hidden) xml=xml.replace("<p:sld ",'<p:sld show="0" ');
    if (slide.transition) {
      const effect=slide.transition==="fade" ? "<p:fade/>" : '<p:'+slide.transition+' dir="l"/>';
      xml=xml.replace("</p:sld>",'<p:transition spd="med">'+effect+'</p:transition></p:sld>');
    }
    zip.file(path,xml);
  }
  return zip.generateAsync({type:"nodebuffer",compression:"DEFLATE"});
}

const node = (parent:Element | undefined,tag:string) => parent?.getElementsByTagName(tag)[0];
const attr = (parent:Element | undefined,tag:string,key:string) => node(parent,tag)?.getAttribute(key);
function fill(el?:Element) {
  const solid = Array.from(el?.children ?? []).find(c=>c.nodeName==="a:solidFill");
  const rgb = attr(solid,"a:srgbClr","val");
  return rgb ? "#"+rgb : "none";
}

const IMPORTED_SHAPE_TYPES: Record<string, Layer["type"]> = {
  rect: "rect", roundRect: "rect", ellipse: "ellipse", triangle: "triangle",
  diamond: "diamond", star5: "star", rightArrow: "arrow", line: "line",
};

async function readGraphicLayer(
  el: Element, zip: JSZip, refs: Map<string, string>, dx: number, dy: number, factor: number,
) {
  const graphic = await readGraphic(zip, refs, el, "p");
  if (!graphic) return null;
  const lock = node(el, "a:picLocks") ?? node(el, "a:graphicFrameLocks");
  return {
    type: "rect",
    graphic,
    fill: "none",
    x: dx + Number(attr(el, "a:off", "x")) / emu * factor,
    y: dy + Number(attr(el, "a:off", "y")) / emu * factor,
    w: Number(attr(el, "a:ext", "cx")) / emu * factor,
    h: Number(attr(el, "a:ext", "cy")) / emu * factor,
    locked: lock?.getAttribute("noMove") === "1",
    opacity: Number(attr(el, "a:alphaModFix", "amt") ?? 100000) / 100000,
    rotation: Number(attr(el, "a:xfrm", "rot") ?? 0) / 60000,
  };
}

function readRawShapeLayer(el: Element, hasPwMark: boolean) {
  const name = hasPwMark ? attr(el, "p:cNvPr", "name") : undefined;
  const [, role, type] = name?.startsWith("PW-") ? name.split("-") : [];
  const props = node(el, "p:spPr");
  const w = Number(attr(props, "a:ext", "cx")) / emu;
  const h = Number(attr(props, "a:ext", "cy")) / emu;
  const p = node(el, "a:rPr");
  const align = attr(el, "a:pPr", "algn");
  const round = Number(attr(props, "a:gd", "fmla")?.split(" ")[1] ?? 0);
  const text = Array.from(el.getElementsByTagName("a:p"))
    .map(par => Array.from(par.getElementsByTagName("a:t")).map(t => t.textContent).join(""))
    .join("\n");
  const pFill = fill(p);
  return {
    props, p, w, h, type,
    layer: {
      role: role === "shape" ? undefined : role,
      type,
      x: Number(attr(props, "a:off", "x")) / emu,
      y: Number(attr(props, "a:off", "y")) / emu,
      w, h,
      rotation: Number(attr(props, "a:xfrm", "rot") ?? 0) / 60000,
      opacity: Number(attr(el, "a:alpha", "val") ?? 100000) / 100000,
      fill: fill(props),
      stroke: fill(node(props, "a:ln")),
      weight: Number(attr(props, "a:ln", "w") ?? 0) / emu,
      radius: Math.round(Math.min(w, h) * round / 100000),
      text,
      locked: attr(el, "a:spLocks", "noMove") === "1",
      color: pFill === "none" ? undefined : pFill,
      italic: p?.getAttribute("i") === "1" || undefined,
      underline: p?.getAttribute("u") === "sng" || undefined,
      font: attr(p, "a:latin", "typeface") ?? undefined,
      bold: p?.getAttribute("b") === "1",
      align: align === "ctr" ? "center" : align === "r" ? "right" : "left",
      size: Number(p?.getAttribute("sz") ?? 2400) / 100,
    },
  };
}

function readShapeLayer(el: Element, hasPwMark: boolean, isTitle: boolean, dx: number, dy: number, factor: number) {
  const { props, p, w, h, type, layer } = readRawShapeLayer(el, hasPwMark);
  if (type) return layer;
  const preset = attr(props, "a:prstGeom", "prst") ?? "";
  const textbox = ["1", "true"].includes(attr(el, "p:cNvSpPr", "txBox") ?? "");
  const kind = textbox || (!preset && layer.text) ? "text" : IMPORTED_SHAPE_TYPES[preset] ?? "rect";
  const family = layer.font && ["Georgia", "Verdana", "Courier New"].includes(layer.font) ? layer.font : "Arial";
  const missingFill = layer.fill === "none" && kind !== "text" && !layer.text && !node(props, "a:noFill");
  return {
    ...layer,
    type: kind,
    role: isTitle ? "title" : undefined,
    font: family,
    x: dx + layer.x * factor,
    y: dy + layer.y * factor,
    w: layer.w * factor,
    h: layer.h * factor,
    radius: preset === "roundRect" ? Math.min(16, w * factor / 4, h * factor / 4) : 0,
    size: Math.max(6, Math.min(240, factor * (p?.getAttribute("sz") ? layer.size : isTitle ? 36 : 22))),
    bold: layer.bold || p?.getAttribute("b") === "true",
    fill: missingFill ? "#5262df" : layer.fill,
  };
}

// Read actual DrawingML so moving or editing an exported shape in PowerPoint survives a re-import.
export async function readSlideScene(xml:string,notes:string|undefined,dimensions:{width:number;height:number},zip:JSZip,part:string) {
  const root = new DOMParser().parseFromString(xml,"text/xml").documentElement as unknown as Element;
  const m = attr(root,"p:cSld","name")?.match(/^PW-(corporate|academic|light|dark)-(title|content|two_column)$/);
  const shapes=Array.from(node(root,"p:spTree")?.children ?? []).filter(el=>["p:sp","p:pic","p:graphicFrame"].includes(el.nodeName));
  const refs=await relations(zip,part);
  if (!m && (!shapes.length || node(root,"p:grpSp") || node(root,"a:tbl"))) return;
  const factor=m ? 1 : Math.min(960*emu/dimensions.width,540*emu/dimensions.height);
  const dx=m ? 0 : (960-dimensions.width*factor/emu)/2;
  const dy=m ? 0 : (540-dimensions.height*factor/emu)/2;
  const titleShape=shapes.find(el=>["title","ctrTitle"].includes(attr(el,"p:ph","type") ?? "")) ??
    shapes.find(el=>node(el,"a:t")?.textContent);
  const layers=[];
  for (const el of shapes) {
    if (el.nodeName!=="p:sp") {
      const graphicLayer = await readGraphicLayer(el, zip, refs, dx, dy, factor);
      if (graphicLayer) layers.push(graphicLayer);
      continue;
    }
    layers.push(readShapeLayer(el, Boolean(m), el === titleShape, dx, dy, factor));
  }
  if (!m && !layers.length) return;
  const bg=fill(node(root,"p:bgPr"));
  const scene = sceneSchema.safeParse({width:960,height:540,background:!m && bg==="none" ? "#ffffff" : bg,layers});
  if (!scene.success) return;
  const transition=node(root,"p:transition")?.firstElementChild?.nodeName.slice(2);
  return {theme:(m?.[1] ?? "light") as SlideThemeId,slide:slideFromScene({title:"",notes,layout:(m?.[2] ?? "content") as SlideLayoutId,
    hidden:["0","false"].includes(root.getAttribute("show") ?? "") || undefined,
    transition:transition==="fade" || transition==="push" || transition==="wipe" ? transition : undefined,
  },scene.data)};
}
