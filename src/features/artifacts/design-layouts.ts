import { translations, type Locale } from "@/lib/i18n/translations";
import { makeLayer, wrapLayerText, type Layer, type Scene } from "./scene";

export const themes = {
  studioInk:["#f0efff","#211d47","#6456de","#ffc35a","#b1a6ff"],
  studioSea:["#e3f7f3","#073c41","#087e81","#f59b66","#92dbbf"],
  studioSand:["#fff0d9","#4c1d21","#c34c33","#e9ab48","#f7c2a7"],
  studioNight:["#121831","#fff7df","#9282ff","#ff926b","#414b85"],
};

export function restyle(scene:Scene,key:keyof typeof themes):Scene {
  const [paper,ink,...accents] = themes[key];
  const colors = new Map<string,string>();
  const accent = (color:string) => {
    if (color==="none") return color;
    if (!colors.has(color)) colors.set(color,accents[colors.size%accents.length]);
    return colors.get(color)!;
  };
  return {...scene,background:scene.background==="none"?"none":paper,
    layers:scene.layers.map(l=>{
      if (l.locked || l.graphic) return l;
      const fill = accent(l.fill);
      const rgb = fill.match(/[a-f0-9]{2}/gi)?.map(x=>parseInt(x,16));
      const color = rgb ? (rgb[0]*.299+rgb[1]*.587+rgb[2]*.114>150?"#162136":"#ffffff") : ink;
      return {...l,fill,stroke:accent(l.stroke),color};
    })};
}

export function overflows(layer:Layer) {
  if (!layer.text || layer.graphic) return false;
  const lines = wrapLayerText(layer);
  const pad = layer.type==="note"?24:4;
  return (lines.length*1.23-.1)*layer.size+pad>layer.h ||
    lines.some(line=>line.length*layer.size*(layer.bold ? .56 : .51)+pad>layer.w);
}

export function fitText(layer:Layer) {
  if (layer.locked || !overflows(layer)) return layer;
  let lo=6, hi=Math.floor(layer.size);
  while (lo<hi) {
    const mid=Math.ceil((lo+hi)/2);
    if (overflows({...layer,size:mid})) hi=mid-1;
    else lo=mid;
  }
  return {...layer,size:lo};
}

export function editorialLayout(kind:"story"|"process"|"cover"|"quote", title:string, locale:Locale):Scene {
  const t=translations[locale];
  function text(x:number,y:number,w:number,h:number,value:string,size:number,color:string,style:Partial<Layer>={}) {
    return fitText(makeLayer("text",x,y,{w,h,text:value,size,color,...style}));
  }
  if (kind==="story") return {width:720,height:1280,background:"#073d41",layers:[
    makeLayer("ellipse",60,64,{w:600,h:600,fill:"#edbf5c"}),
    makeLayer("ellipse",143,147,{w:434,h:434,fill:"#ff8862"}),
    makeLayer("ellipse",226,230,{w:268,h:268,fill:"#073d41"}),
    makeLayer("star",280,284,{w:160,h:160,fill:"#e1fff0",rotation:12}),
    text(56,732,608,320,title,84,"#e1fff0",{bold:true}),
    makeLayer("rect",56,1102,{w:608,h:3,fill:"#95d7b6"}),
    text(56,1140,600,68,t.studioIntro,29,"#95d7b6"),
  ]};
  if (kind==="cover") return {width:800,height:1200,background:"#f7e9d4",layers:[
    makeLayer("rect",46,46,{w:708,h:1108,fill:"none",stroke:"#692d27",weight:3,radius:0}),
    text(90,100,620,288,title,80,"#501e27",{font:"Georgia",align:"center"}),
    makeLayer("ellipse",140,416,{w:520,h:520,fill:"#c85135"}),
    ...Array.from({length:7},(_,i)=>makeLayer("rect",198+i*34,480+i*30,{
      w:200,h:272,fill:"#f7e9d4",stroke:"#501e27",weight:3,radius:2,
    })),
    text(90,1038,620,74,t.studioAuthor,34,"#501e27",{align:"center",bold:true}),
  ]};
  if (kind==="quote") return {width:1080,height:810,background:"#ebe8fc",layers:[
    makeLayer("rect",72,76,{w:8,h:650,fill:"#6252d9"}),
    text(132,52,220,184,"“",154,"#6252d9",{font:"Georgia",bold:true}),
    text(144,236,820,350,title,72,"#282451",{font:"Georgia",italic:true}),
    makeLayer("rect",144,642,{w:54,h:4,fill:"#6252d9"}),
    text(220,618,680,80,t.studioAuthor,32,"#5049a4",{bold:true}),
  ]};
  return {width:1200,height:675,background:"#f1f5fd",layers:[
    text(60,50,1080,145,title,58,"#14264b",{bold:true}),
    ...[t.studioStart,t.studioApply,t.studioReview].flatMap((label,i)=>{
      const x=60+i*368;
      const color=["#395fb5","#167877","#943764"][i];
      return [
        makeLayer("rect",x,220,{w:344,h:393,radius:24,fill:"#ffffff"}),
        makeLayer("ellipse",x+30,254,{w:84,h:84,fill:color}),
        text(x+30,274,84,48,"0"+(i+1),32,"#ffffff",{bold:true,align:"center"}),
        text(x+30,366,286,85,label,32,color,{bold:true}),
        text(x+30,464,286,125,t.studioIntro,23,"#344568"),
      ];
    }),
  ]};
}
