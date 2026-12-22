import { clamp, makeLayer, sceneSchema, type Scene } from "./scene";
import { editorialLayout, fitText } from "./design-layouts";
import type { Locale } from "@/lib/i18n/translations";

type DesignKind = "poster" | "square" | "banner" | "blank" | Parameters<typeof editorialLayout>[0];

export function designTemplate(kind: DesignKind, title: string, locale:Locale="en"): Scene {
  const scene = layout(kind,title,locale);
  return {...scene,layers:scene.layers.map(fitText)};
}

function layout(kind:DesignKind,title:string,locale:Locale):Scene {
  if (kind==="story" || kind==="cover" || kind==="quote" || kind==="process") return editorialLayout(kind,title,locale);
  if (kind==="blank") return {width:960,height:600,background:"#ffffff",layers:[]};
  if (kind==="square") return {width:900,height:900,background:"#ffecd1",layers:[
    makeLayer("ellipse",82,74,{w:736,h:736,fill:"#fa763d"}),
    makeLayer("star",298,110,{w:296,h:296,fill:"#fff8db",rotation:14}),
    makeLayer("text",84,450,{w:732,h:256,text:title,size:78,bold:true,align:"center",color:"#29152c",font:"Georgia"}),
    makeLayer("line",356,708,{w:188,h:1,stroke:"#29152c",weight:7}),
  ]};
  if (kind==="banner") return {width:1200,height:480,background:"#123938",layers:[
    makeLayer("ellipse",740,52,{w:376,h:376,fill:"#b6e6bb"}),
    makeLayer("diamond",800,112,{w:256,h:256,fill:"#197364"}),
    makeLayer("ellipse",877,189,{w:102,h:102,fill:"#ffdf81"}),
    makeLayer("rect",72,82,{w:96,h:8,fill:"#ffdf81"}),
    makeLayer("text",72,152,{w:630,h:236,size:65,text:title,bold:true,color:"#f2fff3"}),
  ]};
  return {width:800,height:1000,background:"#191d35",layers:[
    makeLayer("ellipse",125,375,{w:550,h:550,fill:"#ffb275"}),
    makeLayer("triangle",60,490,{w:540,h:430,fill:"#7964da"}),
    makeLayer("triangle",280,550,{w:460,h:370,fill:"#393a87"}),
    makeLayer("text",66,52,{w:670,h:255,size:72,font:"Georgia",text:title,color:"#fff8eb"}),
    makeLayer("rect",66,326,{w:100,h:8,fill:"#ffb275"}),
  ]};
}

export function parseDesign(code: string): { scene: Scene; original: string } | null {
  if (typeof DOMParser === "undefined") return null;
  const doc = new DOMParser().parseFromString(code,"image/svg+xml");
  const root = doc.documentElement;
  if (root.localName !== "svg" || doc.querySelector("parsererror")) return null;
  const box = root.getAttribute("viewBox")?.trim().split(/[\s,]+/).map(Number);
  const width = box?.[2] || parseFloat(root.getAttribute("width") || "") || 800;
  const height = box?.[3] || parseFloat(root.getAttribute("height") || "") || 600;
  if (!root.hasAttribute("data-pw-background")) {
    const ratio = Math.min(1,4096/Math.max(width,height));
    return {scene: { width:Math.max(100,width*ratio), height:Math.max(100,height*ratio), background:"none",layers:[] },
      original:new XMLSerializer().serializeToString(root)};
  }
  try {
    const layers = Array.from(root.children).filter(el=>el.hasAttribute("data-pw-layer"))
      .map(el=>JSON.parse(el.getAttribute("data-pw-layer")!));
    const scene = sceneSchema.parse({width,height,layers,background:root.getAttribute("data-pw-background")});
    const image = root.querySelector("[data-pw-base] > image")?.getAttribute("href");
    const prefix = "data:image/svg+xml;charset=utf-8,";
    if (image?.startsWith(prefix)) return {scene,original:decodeURIComponent(image.slice(prefix.length))};
    const base = root.querySelector("[data-pw-base] > svg");
    return { scene,original:base ? new XMLSerializer().serializeToString(base) : "" };
  } catch { return null; }
}

export function resizeDesign(scene:Scene,width:number,height:number):Scene {
  const ratio=Math.min(width/scene.width,height/scene.height);
  const dx=(width-scene.width*ratio)/2, dy=(height-scene.height*ratio)/2;
  return {...scene,width,height,layers:scene.layers.map(l=>({...l,
    x:clamp(dx+l.x*ratio,-8192,8192),y:clamp(dy+l.y*ratio,-8192,8192),
    w:clamp(l.w*ratio,1,8192),h:clamp(l.h*ratio,1,8192),
    size:clamp(l.size*ratio,6,240),weight:clamp(l.weight*ratio,0,50),radius:clamp(l.radius*ratio,0,256),
  }))};
}

export function paletteFor(scene:Scene,original:string) {
  const colors=new Set<string>();
  const add = (color:string) => { if (color!=="none") colors.add(color.toLowerCase()); };
  add(scene.background);
  for (const layer of scene.layers) {
    add(layer.fill);
    add(layer.stroke);
    if (layer.text) add(layer.color);
  }
  for (const m of original.matchAll(/(?:fill|stroke|stop-color)\s*(?:=\s*["']|:)\s*(#[\da-f]{6})\b/gi)) add(m[1]);
  return [...colors];
}

export function replacePaint(scene:Scene,original:string,from:string,to:string) {
  const swap = (value:string) => value.toLowerCase()===from ? to : value;
  return {
    scene:{...scene,background:swap(scene.background),layers:scene.layers.map(l=>l.locked ? l : {
      ...l,fill:swap(l.fill),stroke:swap(l.stroke),color:swap(l.color),
    })},
    original:original.replace(/((?:fill|stroke|stop-color)\s*(?:=\s*["']|:)\s*)(#[\da-f]{6})\b/gi,
      (_,prefix,color)=>prefix+swap(color)),
  };
}
