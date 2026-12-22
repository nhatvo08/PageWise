import { clamp, type Layer } from "./scene";

export const arrangements=["left","center","right","top","middle","bottom","spaceX","spaceY"] as const;
export type Arrangement=typeof arrangements[number];

export function moveLayers(layers:Layer[], indices:number[], dx:number, dy:number, width:number, height:number) {
  const selected=indices.filter(i=>layers[i] && !layers[i].locked);
  const items=selected.map(i=>layers[i]);
  if (!items.length) return layers;
  const left=Math.min(...items.map(l=>l.x)), top=Math.min(...items.map(l=>l.y));
  const right=Math.max(...items.map(l=>l.x+l.w)), bottom=Math.max(...items.map(l=>l.y+l.h));
  const x=clamp(dx,-left,Math.max(-left,width-right));
  const y=clamp(dy,-top,Math.max(-top,height-bottom));
  return layers.map((l,i)=>selected.includes(i) ? {...l,x:l.x+x,y:l.y+y} : l);
}

export function arrangeLayers(layers:Layer[], indices:number[], action:Arrangement) {
  const horizontal=["left","center","right","spaceX"].includes(action);
  const axis=horizontal ? "x":"y", size=horizontal ? "w":"h";
  const selected=indices.filter(i=>layers[i] && !layers[i].locked).sort((a,b)=>layers[a][axis]-layers[b][axis]);
  if (selected.length<2) return layers;
  const items=selected.map(i=>layers[i]);
  const start=items[0][axis], end=Math.max(...items.map(l=>l[axis]+l[size]));
  const gap=(end-start-items.reduce((sum,l)=>sum+l[size],0))/(items.length-1);
  let cursor=start;
  const next=layers.slice();
  for (const i of selected) {
    const l=layers[i];
    const position=action.startsWith("space") ? cursor :
      action==="left" || action==="top" ? start : action==="right" || action==="bottom" ? end-l[size] :
      (start+end-l[size])/2;
    next[i]={...l,[axis]:position};
    cursor+=l[size]+gap;
  }
  return next;
}

// Prefer a clear area below the title, shrinking proportionally only if necessary.
export function placeGraphic(layers:Layer[],width:number,height:number,w:number,h:number) {
  const margin=12;
  const obstacles=layers.filter(l=>l.w<width*.98 || l.h<height*.98);
  const scale=Math.min(1,(width-2*margin)/w,(height-2*margin)/h);
  for (const factor of [1,.9,.8,.7,.6,.5,.4]) {
    const cw=Math.max(1,Math.floor(w*scale*factor)),ch=Math.max(1,Math.floor(h*scale*factor));
    const xs=[(width-cw)/2,margin,width-cw-margin,...obstacles.map(l=>l.x+l.w+margin)];
    const ys=[height-ch-margin,(height-ch)/2,margin,...obstacles.map(l=>l.y+l.h+margin)];
    for (const y of ys) for (const x of xs) {
      if (x<margin || y<margin || x+cw>width-margin || y+ch>height-margin) continue;
      if (obstacles.every(l=>l.x+l.w+margin<=x || l.y+l.h+margin<=y ||
        x+cw+margin<=l.x || y+ch+margin<=l.y)) return {x,y,w:cw,h:ch};
    }
  }
  return {x:(width-w*scale)/2,y:(height-h*scale)/2,w:w*scale,h:h*scale};
}
