"use client";

import { useEffect, useRef, useState, type ReactNode } from "react";
import { arrangeLayers, arrangements, placeGraphic } from "../layer-arrange";
import { moveLayers } from "../layer-arrange";
import { Copy, ClipboardPaste, Trash2, Group, Circle, Diamond, Hand, Magnet, Minus, MousePointer2, Pencil, Plus, RectangleHorizontal, Star, StickyNote,
  Triangle, Type, ArrowBigRight, MoveDownRight, Scan, Grid2X2 } from "lucide-react";
import { translations, type Locale } from "@/lib/i18n/translations";
import { clamp, makeLayer, saveSvg, toSvg, type Layer, type Scene, type ShapeKind } from "../scene";
import { OfficeGraphics } from "./OfficeGraphics";
import { Tool, ToolRow, fieldStyle } from "./ArtifactControls";
import { ArtifactSceneStage, type StageProps } from "./ArtifactSceneStage";
import { ArtifactLayerInspector, ArtifactTextTools } from "./ArtifactLayerInspector";

interface Props {
  scene: Scene;
  locale: Locale;
  title: string;
  variant: "board"|"design"|"slides";
  onChange: (scene: Scene) => void;
  original?: string;
  base?: string;
  children?: ReactNode;
  budget?:number;
  clipboard?: Layer[];
  copyLayers?: (layers:Layer[])=>void;
}

export function ArtifactSceneEditor({ scene, locale, title, variant, onChange, original, base, children, budget, clipboard=[], copyLayers }: Props) {
  const t = translations[locale];
  const board = variant === "board";
  const slides = variant === "slides";
  const { layers, width,height } = scene;
  const [active,setActive] = useState(-1);
  const [extra,setExtra]=useState<number[]>([]);
  const [mode,setMode] = useState<StageProps["mode"]>("pointer");
  const [snap,setSnap] = useState(false);
  const [zoom,setZoom] = useState<number>();
  const [fit,setFit] = useState(board ? 1 : .55);
  const [ink,setInk] = useState("#5262df");
  const [advanced,setAdvanced] = useState(false);
  const [typing,setTyping] = useState(false);
  const [error,setError] = useState(false);
  const stage = useRef<HTMLDivElement>(null);
  const root = useRef<HTMLDivElement>(null);
  const item = layers[active];
  const scale = zoom ?? fit;
  const full = layers.length >= 250;
  useEffect(() => {
    const el = stage.current;
    if (!el || typeof ResizeObserver === "undefined") return;
    const measure = () => setFit(board ? 1 : Math.max(.03,Math.min(2,(el.clientWidth-36)/width,(el.clientHeight-36)/height)));
    const observer = new ResizeObserver(measure);
    observer.observe(el);
    measure();
    return () => observer.disconnect();
  },[width,height,board]);

  const selected=[active,...extra].filter(i=>layers[i] && !layers[i].locked);
  const group=!board && selected.length>1 ? selected : [];
  const chosen=layers.filter((_,i)=>selected.includes(i));
  function select(i: number, extend=false) {
    if (extend && !board && layers[i] && !layers[i].locked) {
      const next=selected.includes(i) ? selected.filter(k=>k!==i) : [...selected,i];
      setActive(next[0] ?? -1); setExtra(next.slice(1));
    } else {
      setExtra([]); setActive(i);
    }
    setTyping(false);
    root.current?.focus({preventScroll:true});
  }
  function commit(next: Layer[]) { onChange({...scene,layers:next}); }
  function patch(value: Partial<Layer>) {
    commit(layers.map((l,i) => active===i ? {...l,...value} : l));
  }
  function paste(items:Layer[]) {
    if (!items.length || layers.length+items.length>250) return;
    const copies=items.map(l=>({...l,role:undefined,locked:false}));
    const ids=copies.map((_,i)=>i);
    commit([...layers,...moveLayers(copies,ids,20,20,width,height)]);
    select(layers.length);
    setExtra(ids.slice(1).map(i=>layers.length+i));
  }
  function selectAll() {
    const ids=layers.flatMap((l,i)=>l.locked ? [] : [i]);
    select(ids[0] ?? -1);
    setExtra(ids.slice(1));
  }
  function add(type: ShapeKind, copy?: Layer) {
    if (full) return;
    const el = stage.current;
    const offset = (layers.length%5)*14;
    const x = copy ? copy.x+22 : board && el ? (el.scrollLeft+el.clientWidth/2)/scale-90+offset : width*.32+offset;
    const y = copy ? copy.y+22 : board && el ? (el.scrollTop+el.clientHeight/2)/scale-70+offset : height*.32+offset;
    const layer = makeLayer(type,0,0,copy ? {...copy,role:undefined} :
      { ...(type==="text" && {text:t.officeText, color:slides ? "#5262df":"#17223b"}),
        ...(type==="note" && {fill:["#ffeb9d","#ffd0dd","#bfdeff","#bcf1d7"][layers.length%4]}) });
    layer.x = clamp(Math.round(x),0,Math.max(0,width-layer.w));
    layer.y = clamp(Math.round(y),0,Math.max(0,height-layer.h));
    commit([...layers,layer]);
    setMode("pointer");
    select(layers.length);
    if (!copy && (type==="note" || type==="text")) setTyping(true);
  }
  function remove() {
    if (!item || item.locked) return;
    commit(layers.filter((_,i) => !selected.includes(i))); select(-1);
  }
  function order(dir: number) {
    const next = [...layers];
    next.splice(active,1); next.splice(active+dir,0,item);
    commit(next); setActive(active+dir);
  }
  function edit(i: number) {
    if (!layers[i] || layers[i].graphic || layers[i].locked || ["line","ink"].includes(layers[i].type)) return;
    setExtra([]); setAdvanced(false); setActive(i); setTyping(true);
  }
  function tool(next: typeof mode) {
    setMode(next); select(-1);
  }
  async function download(png: boolean) {
    setError(false);
    try { await saveSvg(toSvg(scene,original),title,png); }
    catch { setError(true); }
  }
  const tools = [
    ["text",Type,t.officeText],["rect",RectangleHorizontal,t.officeBox],["ellipse",Circle,t.officeEllipse],
    ["diamond",Diamond,t.officeDiamond],["arrow",ArrowBigRight,t.officeArrow],["line",MoveDownRight,t.studioLine],
    ["triangle",Triangle,t.officeTriangle],["star",Star,t.officeStar],
  ] as const;
  return <div ref={root} tabIndex={0} className="flex h-full min-h-0 flex-col overflow-hidden outline-none" onKeyDown={e => {
    if ((e.target as HTMLElement).matches("input,textarea,select")) return;
    if (!board && (e.ctrlKey || e.metaKey)) {
      const key=e.key.toLowerCase();
      if (key==="a") { e.preventDefault(); selectAll(); return; }
      if (key==="c" && chosen.length) { e.preventDefault(); copyLayers?.(chosen); return; }
      if (key==="v" && clipboard.length) { e.preventDefault(); paste(clipboard); return; }
      if (key==="d" && chosen.length) { e.preventDefault(); paste(chosen); return; }
    }
    if (!item) return;
    if (e.key==="Escape") { select(-1); e.stopPropagation(); return; }
    if (item.locked) return;
    if (e.key==="Enter" && e.target===root.current) { e.preventDefault(); edit(active); return; }
    if (e.key==="Delete" || e.key==="Backspace") { e.preventDefault(); remove(); }
    if ((e.ctrlKey || e.metaKey) && e.key==="d") { e.preventDefault(); add(item.type,item); }
    if (!e.key.startsWith("Arrow")) return;
    e.preventDefault(); e.stopPropagation();
    const by = e.shiftKey ? 10:1;
    if (group.length) {
      commit(moveLayers(layers,group,e.key==="ArrowRight"?by:e.key==="ArrowLeft"?-by:0,
        e.key==="ArrowDown"?by:e.key==="ArrowUp"?-by:0,width,height));
      return;
    }
    patch({ x:clamp(item.x+(e.key==="ArrowRight"?by:e.key==="ArrowLeft"?-by:0),0,Math.max(0,width-item.w)),
      y:clamp(item.y+(e.key==="ArrowDown"?by:e.key==="ArrowUp"?-by:0),0,Math.max(0,height-item.h)) });
  }}>
    <div className="max-h-[48%] shrink-0 overflow-auto">
      <ToolRow>
        <Tool title={t.officeSelect} aria-pressed={mode==="pointer"} onClick={()=>tool("pointer")}><MousePointer2/></Tool>
        <Tool title={t.officePan} aria-pressed={mode==="pan"} onClick={()=>tool("pan")}><Hand/></Tool>
        {!board && <>
          <OfficeGraphics locale={locale} disabled={full} budget={budget} insert={({graphic,w,h})=>{
            const pos=placeGraphic(layers,width,height,w,h);
            const layer=makeLayer("rect",pos.x,pos.y,{...pos,graphic,fill:"none",radius:0});
            commit([...layers,layer]); setMode("pointer");select(layers.length);
          }}/>
          <Tool title={t.officeAllObjects} disabled={!layers.some(l=>!l.locked)} onClick={selectAll}><Group/></Tool>
          <Tool title={t.officeCopyObjects} disabled={!chosen.length} onClick={()=>copyLayers?.(chosen)}><Copy/></Tool>
          <Tool title={t.officePasteObjects} disabled={!clipboard.length || layers.length+clipboard.length>250}
            onClick={()=>paste(clipboard)}><ClipboardPaste/></Tool>
        </>}
        {board && <Tool title={t.studioAdd} disabled={full} onClick={()=>add("note")}><StickyNote/>{t.studioAdd}</Tool>}
        {!slides && <Tool title={t.officePen} aria-pressed={mode==="pen"} onClick={()=>tool(mode==="pen"?"pointer":"pen")}><Pencil/></Tool>}
        {mode==="pen" && <input aria-label={t.officeStroke} className="size-5" type="color" value={ink} onChange={e=>setInk(e.target.value)}/>}
        {tools.slice(0,board?5:8).map(([kind,Icon,label]) =>
          <Tool key={kind} title={label} disabled={full} onClick={()=>add(kind)}><Icon/></Tool>)}
        <Tool title={t.studioSnap} aria-pressed={snap} onClick={()=>setSnap(!snap)}><Magnet/></Tool>
        {board && <Tool title={t.studioArrange} onClick={()=>{
          const unlocked = layers.filter(l=>l.type==="note" && !l.locked);
          const cols = Math.max(1,Math.ceil(Math.sqrt(unlocked.length)));
          commit(layers.map(l=>{
            const i = unlocked.indexOf(l);
            return i<0 ? l:{...l,x:24+i%cols*196,y:24+Math.floor(i/cols)*164};
          }));
          stage.current?.scrollTo(0,0);
        }}><Grid2X2/></Tool>}
        {!board && <label className="ml-auto inline-flex items-center gap-1 text-[11px]">{t.officeFill}
          <input className="size-5 cursor-pointer" type="color" value={scene.background==="none"?"#ffffff":scene.background}
            onChange={e=>onChange({...scene,background:e.target.value})}/>
        </label>}
      </ToolRow>
      {group.length>0 && <ToolRow>
        <span>{group.length} {t.officeSelected}</span>
        <select aria-label={t.officeArrange} className={fieldStyle} value=""
          onChange={e=>commit(arrangeLayers(layers,group,e.target.value as typeof arrangements[number]))}>
          <option value="" disabled>{t.officeArrange}</option>
          {arrangements.map((action,i)=><option key={action} value={action} disabled={i>=6 && group.length<3}>
            {[t.officeLeft,t.officeCenter,t.officeRight,t.officeAlignTop,t.officeAlignMiddle,t.officeAlignBottom,t.officeSpaceX,t.officeSpaceY][i]}
          </option>)}
        </select>
        <Tool title={t.officeCopyObject} disabled={layers.length+chosen.length>250} onClick={()=>paste(chosen)}><Copy/></Tool>
        <Tool title={t.officeDeleteObject} onClick={remove}><Trash2/></Tool>
      </ToolRow>}
      {item && !group.length && <ArtifactLayerInspector item={item} width={width} height={height} locale={locale} patch={patch} remove={remove} first={active===0}
        last={active===layers.length-1} order={order} duplicate={()=>add(item.type,item)} full={full}
        advanced={advanced} toggle={()=>{setAdvanced(!advanced); setTyping(false);}} openText={()=>edit(active)}/>}
      {item && !item.locked && typing && <ArtifactTextTools item={item} locale={locale} patch={patch} close={()=>setTyping(false)}/>}
    </div>
    <div ref={stage} className="min-h-0 flex-1 overflow-auto bg-[var(--bg-secondary)] p-4"
      style={board ? {backgroundImage:"radial-gradient(var(--border-strong) 1px,transparent 1px)",backgroundSize:24*scale+"px "+24*scale+"px",backgroundAttachment:"local"}:{}}>
      <ArtifactSceneStage scene={scene} base={base} active={active} group={group} pick={select} mode={mode} snap={snap} edit={edit}
        zoom={scale} ink={ink} commit={commit}/>
    </div>
    <ToolRow>
      <select className={fieldStyle+" max-w-32"} value={item ? active : -1} aria-label={t.officeLayers}
        onChange={e=>{ setMode("pointer"); select(+e.target.value); }}>
        <option value={-1}>{t.officeLayers} · {layers.length}</option>
        {layers.map((l,i)=><option key={i} value={i}>{i+1}. {(l.graphic ? l.graphic.kind==="image"?t.officePicture:l.graphic.title||t.officeChart : "") || l.text.slice(0,26) || tools.find(([k])=>k===l.type)?.[2] || (l.type==="note"?t.studioCardText:t.officePen)}</option>)}
      </select>
      {children}
      {error && <span role="alert">{t.studioDownloadError}</span>}
      <span className="ml-auto"/>
      <Tool title={t.officeOut} onClick={()=>setZoom(Math.max(.05,scale/1.25))}><Minus/></Tool>
      <button type="button" className="cursor-pointer text-xs tabular-nums" onClick={()=>setZoom(1)}>{Math.round(scale*100)}%</button>
      <Tool title={t.officeIn} onClick={()=>setZoom(Math.min(5,scale*1.25))}><Plus/></Tool>
      <Tool title={t.studioFit} onClick={()=>{setZoom(board && stage.current ? Math.max(.03,Math.min((stage.current.clientWidth-36)/width,(stage.current.clientHeight-36)/height)):undefined);stage.current?.scrollTo(0,0);}}><Scan/></Tool>
      {!slides && <Tool title="SVG" onClick={()=>download(false)}>SVG</Tool>}
      <Tool title="PNG" onClick={()=>download(true)}>PNG</Tool>
    </ToolRow>
  </div>;
}
