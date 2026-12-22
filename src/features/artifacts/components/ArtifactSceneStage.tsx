"use client";

import { previewUrl } from "../office-graphic";
import { moveLayers } from "../layer-arrange";
import { useRef, useState } from "react";
import { clamp, inkLayer, layerPath, wrapLayerText, type Layer, type Scene } from "../scene";

export function LayerGraphic({ item }: { item: Layer }) {
  const l = item;
  if (l.graphic) return <image aria-label={l.graphic.kind==="image"?l.graphic.alt:l.graphic.title} href={previewUrl(l.graphic)}
    opacity={l.opacity} width={l.w} height={l.h} preserveAspectRatio="none"/>;
  const tx = l.align === "center" ? l.w/2 : l.align === "right" ? l.w-4 : l.type === "note" ? 12 : 2;
  return <g opacity={l.opacity}>
    <g fill={l.fill} stroke={l.stroke} strokeWidth={l.weight} strokeLinecap="round" strokeLinejoin="round">
      {["rect","note","text"].includes(l.type) ? <rect width={l.w} height={l.h} rx={l.radius}/> :
        l.type === "ellipse" ? <ellipse rx={l.w/2} ry={l.h/2} cx={l.w/2} cy={l.h/2}/> :
        <path d={layerPath(l)}/>}
    </g>
    {l.text && wrapLayerText(l).map((line,i) => <text key={i} x={tx}
      y={l.size*(1+i*1.23)+(l.type==="note"?8:0)} fontFamily={l.font} fontWeight={l.bold?700:400}
      fontStyle={l.italic?"italic":undefined} textDecoration={l.underline?"underline":undefined} fontSize={l.size} fill={l.color} textAnchor={l.align==="center" ? "middle" : l.align==="right" ? "end":"start"}>{line}</text>)}
  </g>;
}

export const transformLayer = (l: Layer) =>
  "translate("+l.x+" "+l.y+") rotate("+l.rotation+" "+l.w/2+" "+l.h/2+")";

export function SceneThumbnail({ scene }: { scene: Scene }) {
  return <svg className="block w-full" viewBox={"0 0 "+scene.width+" "+scene.height}>
    <rect width="100%" height="100%" fill={scene.background}/>
    {scene.layers.map((l,i) => <g key={i} transform={transformLayer(l)}><LayerGraphic item={l}/></g>)}
  </svg>;
}

export interface StageProps {
  scene: Scene;
  base?: string;
  active: number;
  group?: number[];
  pick: (i: number, extend?: boolean) => void;
  edit: (i: number) => void;
  mode: "pointer" | "pan" | "pen";
  snap: boolean;
  zoom: number;
  ink: string;
  commit: (layers: Layer[]) => void;
}

type Drag = { x: number; y: number; index: number; pointer: number; op: "move"|"resize"|"pen"|"pan";
  points: [number,number][]; left: number; top: number; next?: Layer };

export function ArtifactSceneStage({ scene, active, group=[], mode, snap, zoom, commit, pick, edit, base, ink }: StageProps) {
  const stage = useRef<SVGSVGElement>(null);
  const drag = useRef<Drag | null>(null);
  const [preview, setPreview] = useState<{ item: Layer; index: number }>();
  const { width, height, layers } = scene;
  const size = clamp(9/zoom,5,36);

  function begin(e: React.PointerEvent, index: number, resize = false) {
    if (drag.current || e.button > 1 || !stage.current) return;
    const scroller = stage.current.parentElement!;
    const pan = mode === "pan" || e.button === 1;
    const pen = mode === "pen" && !pan;
    const bounds = stage.current.getBoundingClientRect();
    if (!pan && !pen && index>=0 && (e.shiftKey || e.metaKey || e.ctrlKey) && !resize) {
      e.preventDefault(); pick(index,true); return;
    }
    if (!pan && !group.includes(index)) pick(pen ? -1 : index);
    if (!pan && !pen && (index < 0 || layers[index]?.locked)) return;
    if (pen && layers.length >= 250) return;
    e.preventDefault();
    (e.target as Element).setPointerCapture(e.pointerId);
    drag.current = { pointer:e.pointerId, index: pen ? layers.length : index, x:e.clientX,y:e.clientY,
      left: scroller.scrollLeft, top: scroller.scrollTop,
      op: pan ? "pan" : pen ? "pen" : resize ? "resize" : "move",
      points:[[clamp((e.clientX-bounds.left)/zoom,0,width),clamp((e.clientY-bounds.top)/zoom,0,height)]] };
  }

  function move(e: React.PointerEvent<SVGSVGElement>) {
    const d = drag.current;
    if (!d || d.pointer !== e.pointerId) return;
    const dx = (e.clientX-d.x)/zoom, dy = (e.clientY-d.y)/zoom;
    if (d.op === "pan") {
      const parent = e.currentTarget.parentElement!;
      parent.scrollLeft = d.left - dx*zoom;
      parent.scrollTop = d.top - dy*zoom;
      return;
    }
    if (d.op === "pen") {
      if (d.points.length >= 4096) return;
      const [x,y] = d.points[0];
      d.points.push([clamp(x+dx,0,width),clamp(y+dy,0,height)]);
      d.next = inkLayer(d.points,ink,3);
    } else {
      const l = layers[d.index];
      if (!l) return;
      const quantize = (v:number) => snap ? Math.round(v/12)*12 : Math.round(v);
      if (d.op === "resize") {
        const w = clamp(quantize(l.w+dx),10,width);
        const h = clamp(e.shiftKey ? Math.round(w*l.h/l.w) : quantize(l.h+dy),10,height);
        d.next = { ...l,w,h };
      } else {
        d.next = { ...l,x:clamp(quantize(l.x+dx),0,Math.max(0,width-l.w)),y:clamp(quantize(l.y+dy),0,Math.max(0,height-l.h)) };
      }
    }
    setPreview({ index:d.index, item:d.next });
  }

  function finish(e: React.PointerEvent, apply: boolean) {
    const d = drag.current;
    if (!d || d.pointer !== e.pointerId) return;
    drag.current = null;
    setPreview(undefined);
    if (!apply || !d.next) return;
    if (d.op==="move" && group.includes(d.index)) {
      commit(moveLayers(layers,group,d.next.x-layers[d.index].x,d.next.y-layers[d.index].y,width,height));
      return;
    }
    const next = layers.slice();
    next[d.index] = d.next;
    commit(next);
  }

  const moving=preview && group.includes(preview.index);
  const visible = moving ? moveLayers(layers,group,preview.item.x-layers[preview.index].x,
    preview.item.y-layers[preview.index].y,width,height) : layers.slice();
  if (preview && !moving) visible[preview.index] = preview.item;
  return <svg ref={stage} data-scene="" width={width*zoom} height={height*zoom} viewBox={"0 0 "+width+" "+height}
    className="mx-auto block max-w-none select-none"
    style={{ touchAction: "none", cursor: mode==="pan" ? "grab" : mode==="pen" ? "crosshair":"default",
      backgroundColor: scene.background === "none" ? "transparent":scene.background,
      boxShadow: scene.background === "none" ? undefined : "0 5px 24px #10182b24" }}
    onPointerDown={e => {
      const node = (e.target as Element).closest("[data-item]");
      begin(e, node ? Number(node.getAttribute("data-item")) : -1, (e.target as Element).hasAttribute("data-handle"));
    }}
    onPointerMove={move} onPointerUp={e => finish(e,true)} onLostPointerCapture={e => finish(e,false)}
    onPointerCancel={e => finish(e,false)}
    onDoubleClick={e => {
      const node = (e.target as Element).closest("[data-item]");
      if (node && mode==="pointer") edit(Number(node.getAttribute("data-item")));
    }}>
    {base && <image width={width} height={height} href={base} pointerEvents="none"/>}
    {visible.map((l,i) => <g key={i} data-item={i} transform={transformLayer(l)}
      style={{ cursor:mode === "pointer" ? l.locked ? "default" : "move" : "inherit" }}>
      <LayerGraphic item={l}/>
      {l.type === "ink" || l.type === "line" ?
        <path d={layerPath(l)} stroke="transparent" fill="none" strokeWidth={size*1.7}/> :
        <rect width={l.w} height={l.h} fill="transparent"/>}
      {(active === i || group.includes(i)) && mode === "pointer" && <>
        <rect width={l.w} height={l.h} fill="none" stroke="#3688ff" vectorEffect="non-scaling-stroke" strokeWidth={1.8}
          strokeDasharray={l.locked?"4 4":undefined} pointerEvents="none"/>
        {!l.locked && !group.length && <rect data-handle="" x={l.w-size} y={l.h-size} width={size*1.6} height={size*1.6} rx={size/4}
          fill="white" stroke="#3688ff" strokeWidth={size/5} style={{cursor:"nwse-resize"}}/>}
      </>}
    </g>)}
  </svg>;
}
