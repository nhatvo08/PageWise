import { parseDesign } from "./design";
import { fitText } from "./design-layouts";
import { layerSchema, sceneSchema, toSvg } from "./scene";

// A design fence contains a scene, never generated SVG markup or redundant
// data-pw attributes. Store it as an ordinary layered SVG for every consumer.
export function compileDesign(source:string) {
  if (source.startsWith("<svg")) return source;
  try {
    const data = JSON.parse(source);
    if (!Array.isArray(data?.layers) || data.layers.length>250) return null;
    const scene = sceneSchema.parse({...data,layers:data.layers.map((layer:unknown)=>{
      if (!layer || typeof layer!=="object") return layer;
      const line = "type" in layer && layer.type==="line";
      return {fill:"none",...(line && {stroke:"#17223b"}),...layer};
    })});
    const svg = toSvg({...scene,layers:scene.layers.map(fitText)});
    return svg.length<=1_000_000 ? svg : null;
  } catch { return null; }
}

const defaults = layerSchema.parse({type:"text",x:0,y:0,w:1,h:1,fill:"none"});
const required = new Set(["type","x","y","w","h","fill","stroke"]);

export function visualSource(kind:string,code:string) {
  if (kind==="chart") {
    try { return {language:"chart",source:JSON.stringify(JSON.parse(code))}; }
    catch { return {language:"chart",source:code}; }
  }
  if (kind!=="svg") return null;
  const design = parseDesign(code);
  if (!design || design.original) return {language:"svg",source:code};
  const layers = design.scene.layers.map(layer=>Object.fromEntries(Object.entries(layer)
    .filter(([k,v])=>required.has(k) || defaults[k as keyof typeof defaults]!==v)));
  return {language:"design",source:JSON.stringify({...design.scene,layers})};
}
