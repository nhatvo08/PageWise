"use client";

import { OfficeGraphics } from "./OfficeGraphics";
import { Italic, Underline, AlignCenter, AlignLeft, AlignRight, Bold, Lock, Unlock, Trash2, Copy, ArrowDown, ArrowUp, Settings2 } from "lucide-react";
import { translations, type Locale } from "@/lib/i18n/translations";
import { clamp, type Layer } from "../scene";
import { Tool, ToolRow, fieldStyle } from "./ArtifactControls";

interface Props {
  locale: Locale;
  item: Layer;
  width: number;
  height: number;
  advanced: boolean;
  toggle: () => void;
  patch: (value: Partial<Layer>) => void;
  order: (dir: number) => void;
  duplicate: () => void;
  remove: () => void;
  openText: () => void;
  first: boolean;
  last: boolean;
  full: boolean;
}

export function ArtifactLayerInspector({ item,width,height,locale,patch,advanced,toggle,order,duplicate,remove,openText,first,last,full }: Props) {
  const t = translations[locale];
  const number = (key: "x"|"y"|"w"|"h"|"rotation"|"weight"|"radius"|"size", label:string, min:number, max:number) =>
    <label className="flex items-center gap-1 text-[11px] text-[var(--text-secondary)]" key={key}>
      {label}
      <input type="number" aria-label={label} className={fieldStyle+" w-[64px] tabular-nums"} min={min} max={max}
        value={Math.round(item[key])} onChange={e => patch({[key]:clamp(Number(e.target.value),min,max)})}/>
    </label>;
  const color = (key: "fill"|"stroke"|"color", label:string) =>
    <label className="inline-flex items-center gap-1 px-1 text-[11px]">{label}
      <input aria-label={label} type="color" className="size-5 cursor-pointer" value={item[key]==="none"?"#5262df":item[key]}
        onChange={e => patch({[key]:e.target.value})}/>
    </label>;
  const line = ["line","ink"].includes(item.type);
  return <>
    <ToolRow>
      <Tool title={item.locked ? t.officeUnlock : t.officeLock} aria-pressed={item.locked} onClick={() => patch({locked:!item.locked})}>
        {item.locked ? <Lock/> : <Unlock/>}
      </Tool>
      {!item.locked && <>
        {item.graphic && <OfficeGraphics locale={locale} hideInsert insert={()=>{}} current={{...item,graphic:item.graphic}}
          change={({graphic,w,h})=>patch({graphic,w,h})}/>}
        {!item.graphic && !line && <Tool title={t.officeEditText} onClick={openText}>{t.officeEditText}</Tool>}
        {!item.graphic && !line && item.type !== "text" && color("fill", t.officeFill)}
        {(item.text || item.type==="text" || item.type==="note") && color("color",t.officeTextColor)}
        {line && color("stroke",t.officeStroke)}
        <Tool title={t.officeProperties} aria-pressed={advanced} onClick={toggle}><Settings2/>{t.officeProperties}</Tool>
        <span className="ml-auto"/>
        <Tool title={t.officeBack} disabled={first} onClick={() => order(-1)}><ArrowDown/></Tool>
        <Tool title={t.officeFront} disabled={last} onClick={() => order(1)}><ArrowUp/></Tool>
        <Tool title={t.officeCopyObject} disabled={full} onClick={duplicate}><Copy/></Tool>
        <Tool title={t.officeDeleteObject} onClick={remove}><Trash2/></Tool>
      </>}
    </ToolRow>
    {advanced && !item.locked && <ToolRow>
      {number("x","X",0,8192)}{number("y","Y",0,8192)}{number("w","W",1,8192)}{number("h","H",1,8192)}
      <Tool title={t.officeCenterObject} onClick={()=>patch({x:Math.round((width-item.w)/2),y:Math.round((height-item.h)/2)})}>
        <AlignCenter/>{t.officeCenterObject}
      </Tool>
      {(!item.graphic || item.graphic.kind==="image") && <>
      {number("rotation","°",-360,360)}
      <label className="flex items-center gap-1 text-[11px]">{t.officeOpacity}
        <input className="w-20" type="range" min={0} max={1} step={0.05} value={item.opacity}
          onChange={e=>patch({opacity:+e.target.value})}/>{Math.round(item.opacity*100)}%
      </label>
      </>}
      {!item.graphic && <>
      {!line && color("stroke",t.officeStroke)}
      {number("weight",t.officeWeight,0,50)}
      {["text","note","rect"].includes(item.type) && number("radius",t.officeRadius,0,256)}
      {!line && <>
        <Tool title={t.officeNoFill} onClick={() => patch({fill:"none"})}>{t.officeNoFill}</Tool>
        <Tool title={t.officeNoStroke} onClick={() => patch({stroke:"none"})}>{t.officeNoStroke}</Tool>
      </>}
      </>}
    </ToolRow>}
  </>;
}

export function ArtifactTextTools({ item,locale,patch,close }: Pick<Props,"item"|"locale"|"patch"> & {close:()=>void}) {
  const t = translations[locale];
  return <ToolRow>
    <textarea autoFocus aria-label={t.officeEditText} rows={2} value={item.text} className={fieldStyle+" min-w-36 flex-1"}
      onKeyDown={e => { if (e.key==="Escape" || (e.key==="Enter" && e.ctrlKey)) { e.stopPropagation(); close(); } }}
      onChange={e=>patch({text:e.target.value})}/>
    <select className={fieldStyle+" max-w-24"} value={item.font} aria-label={t.officeFont}
      onChange={e => patch({font:e.target.value as Layer["font"]})}>
      {["Arial","Georgia","Courier New","Verdana"].map(name=><option key={name}>{name}</option>)}
    </select>
    <input aria-label={t.officeSize} className={fieldStyle+" w-16"} type="number" min={6} max={240}
      value={item.size} onChange={e=>patch({size:clamp(+e.target.value,6,240)})}/>
    <Tool title={t.studioItalic} aria-pressed={!!item.italic} onClick={()=>patch({italic:!item.italic})}><Italic/></Tool>
    <Tool title={t.officeUnderline} aria-pressed={!!item.underline} onClick={()=>patch({underline:!item.underline})}><Underline/></Tool>
    <Tool title={t.studioBold} aria-pressed={item.bold} onClick={() => patch({bold:!item.bold})}><Bold/></Tool>
    {([["left",AlignLeft,t.officeLeft],["center",AlignCenter,t.officeCenter],["right",AlignRight,t.officeRight]] as const)
      .map(([align,Icon,label]) => <Tool key={align} title={label} aria-pressed={item.align===align} onClick={()=>patch({align})}><Icon/></Tool>)}
    <Tool title={t.officeDone} onClick={close}>{t.officeDone}</Tool>
  </ToolRow>;
}
