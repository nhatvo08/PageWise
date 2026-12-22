import { graphicSchema, previewUrl } from "./office-graphic";
import { z } from "zod";

export const hex = z.string().regex(/^#[a-f\d]{6}$/i);
const paint = z.union([hex, z.literal("none")]);
const dimension = z.number().min(1).max(8192);
export const layerSchema = z.object({
  type: z.enum(["text","rect","ellipse","triangle","diamond","star","arrow","line","ink","note"]),
  x: z.number().min(-8192).max(8192), y: z.number().min(-8192).max(8192),
  w: dimension, h: dimension, fill: paint, stroke: paint.default("none"),
  weight: z.number().min(0).max(50).default(2), radius: z.number().min(0).max(256).default(0),
  rotation: z.number().min(-360).max(360).default(0), opacity: z.number().min(0).max(1).default(1),
  text: z.string().default(""), font: z.enum(["Arial","Georgia","Courier New","Verdana"]).default("Arial"),
  size: z.number().min(6).max(240).default(24), bold: z.boolean().default(false),
  align: z.enum(["left","center","right"]).default("left"), color: hex.default("#17223b"),
  locked: z.boolean().default(false),
  graphic: graphicSchema.optional(), italic:z.boolean().optional(), underline:z.boolean().optional(),
  points: z.array(z.tuple([z.number().min(0).max(1),z.number().min(0).max(1)])).max(4096).optional(),
  role: z.enum(["title","subtitle","body","bullets","accent"]).optional(),
});
export type Layer = z.infer<typeof layerSchema>;
export type ShapeKind = Layer["type"];
export const sceneSchema = z.object({
  width: dimension.min(100), height: dimension.min(100), background: paint,
  layers: z.array(layerSchema).max(250),
});
export type Scene = z.infer<typeof sceneSchema>;

export function makeLayer(type: ShapeKind, x: number, y: number, options: Partial<Layer> = {}): Layer {
  const note = type === "note";
  return layerSchema.parse({ type, x, y, w: note ? 176 : type === "text" ? 250 : 140,
    h: note ? 144 : type === "text" ? 54 : type === "arrow" ? 38 : 110,
    fill: type === "text" || type === "ink" || type === "line" ? "none" : note ? "#ffeb9d" : "#5262df",
    stroke: type === "line" || type === "ink" ? "#4759d3" : "none",
    radius: note ? 8 : type === "rect" ? 12 : 0, size: note ? 16 : 24,
    ...options });
}

export const clamp = (n: number, min: number, max: number) => Math.max(min, Math.min(max,n));

export function layerPath(l: Layer) {
  const { type,w,h } = l;
  if (type === "line") return "M0 0L"+w+" "+h;
  if (type === "ink") return (l.points ?? []).map(([x,y],i) => (i ? "L":"M") + (x*w).toFixed(2)+" "+(y*h).toFixed(2)).join("");
  const points = type === "triangle" ? [[.5,0],[1,1],[0,1]] :
    type === "diamond" ? [[.5,0],[1,.5],[.5,1],[0,.5]] :
    type === "arrow" ? [[0,.32],[.62,.32],[.62,0],[1,.5],[.62,1],[.62,.68],[0,.68]] :
    Array.from({length:10},(_,i) => {
      const r = i % 2 ? .23 : .5;
      return [.5 + Math.sin(i*Math.PI/5)*r, .5 - Math.cos(i*Math.PI/5)*r];
    });
  return "M"+points.map(([x,y]) => x*w+" "+y*h).join("L")+"Z";
}

export function inkLayer(points: [number,number][], color: string, weight: number) {
  const xs = points.map(p=>p[0]), ys = points.map(p=>p[1]);
  const x = Math.min(...xs), y = Math.min(...ys);
  const w = Math.max(1,Math.max(...xs)-x), h = Math.max(1,Math.max(...ys)-y);
  return makeLayer("ink", x,y, { w,h,stroke:color,weight,
    points: points.map(([px,py]) => [(px-x)/w,(py-y)/h]) });
}

export function wrapLayerText(l: Layer) {
  const limit = Math.max(1, Math.floor((l.w-(l.type === "note" ? 24 : 4))/(l.size * (l.bold ? .56 : .51))));
  return l.text.split("\n").flatMap(line => {
    const lines = [""];
    for (const word of line.split(" ")) {
      const i = lines.length-1;
      if (lines[i].length && lines[i].length + word.length >= limit) lines.push(word);
      else lines[i] += (lines[i] ? " " : "") + word;
    }
    return lines;
  });
}

export function toSvg(scene: Scene, original = "") {
  const { width, height, background } = scene;
  const escape = (s: string) => s.replaceAll("&","&amp;").replaceAll("<","&lt;").replaceAll('"',"&quot;");
  const layers = scene.layers.map(l => {
    const { x,y,w,h } = l;
    const shape = l.graphic ? '<image href="'+escape(previewUrl(l.graphic))+'" width="'+w+'" height="'+h+'" preserveAspectRatio="none"/>' :
      l.type === "rect" || l.type === "note" || l.type === "text"
      ? '<rect width="'+w+'" height="'+h+'" rx="'+l.radius+'"/>'
      : l.type === "ellipse" ? '<ellipse cx="'+w/2+'" cy="'+h/2+'" rx="'+w/2+'" ry="'+h/2+'"/>'
      : '<path d="'+layerPath(l)+'"/>';
    const tx = l.align === "center" ? w/2 : l.align === "right" ? w-4 : l.type === "note" ? 12 : 2;
    const anchor = l.align === "center" ? "middle" : l.align === "right" ? "end" : "start";
    const text = l.text ? wrapLayerText(l).map((line,i) =>
      '<text font-style="'+(l.italic?"italic":"normal")+'" text-decoration="'+(l.underline?"underline":"none")+'" x="'+tx+'" y="'+(l.size*(1+i*1.23)+(l.type==="note"?8:0))+'" text-anchor="'+anchor+'" font-family="'+l.font+
      '" font-size="'+l.size+'" font-weight="'+(l.bold?700:400)+'" fill="'+l.color+'">'+escape(line)+'</text>').join("") : "";
    return '<g data-pw-layer="'+escape(JSON.stringify(l))+'" transform="translate('+x+' '+y+') rotate('+l.rotation+' '+w/2+' '+h/2+')" opacity="'+l.opacity+'">'+
      '<g stroke-linejoin="round" stroke-linecap="round" fill="'+l.fill+'" stroke="'+l.stroke+'" stroke-width="'+l.weight+'">'+shape+'</g>'+text+'</g>';
  });
  return '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 '+width+' '+height+'" width="'+width+'" height="'+height+'" data-pw-background="'+background+'">\n'+
    '<rect width="100%" height="100%" fill="'+background+'"/>\n'+(original ? '<g data-pw-base=""><image width="100%" height="100%" href="data:image/svg+xml;charset=utf-8,'+encodeURIComponent(original)+'"/></g>\n' : "")+layers.join("\n")+"\n</svg>";
}

export function saveSvg(source: string, title: string, png: boolean) {
  const save = (blob: Blob) => {
    const a = document.createElement("a");
    a.href = URL.createObjectURL(blob);
    a.download = title.replace(/\.svg$/i,"")+(png ? ".png" : ".svg");
    a.click();
    setTimeout(() => URL.revokeObjectURL(a.href),1500);
  };
  const blob = new Blob([source],{type:"image/svg+xml;charset=utf-8"});
  if (!png) return save(blob);
  const img = new Image();
  img.src = URL.createObjectURL(blob);
  return img.decode().then(() => {
    const scale = Math.min(2,4096/Math.max(img.naturalWidth,img.naturalHeight,1));
    const canvas = document.createElement("canvas");
    canvas.width = Math.max(1,Math.round(img.naturalWidth*scale));
    canvas.height = Math.max(1,Math.round(img.naturalHeight*scale));
    canvas.getContext("2d")!.drawImage(img,0,0,canvas.width,canvas.height);
    return new Promise<void>((resolve,reject) => canvas.toBlob(data => {
      if (!data) return reject();
      save(data); resolve();
    },"image/png"));
  }).finally(() => URL.revokeObjectURL(img.src));
}
