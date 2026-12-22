"use client";

import { useState } from "react";
import { Eye, EyeOff, Move } from "lucide-react";
import { translations, type Locale } from "@/lib/i18n/translations";
import { anchor, chartRows, fromRange, previewUrl, type Box } from "../office-graphic";
import type { SheetPoint, sheetRange } from "../sheet-range";
import type { SpreadsheetSheetData } from "../structured-types";
import { OfficeGraphics } from "./OfficeGraphics";
import { fieldStyle, Tool } from "./ArtifactControls";

export function useSheetGraphics(sheet:SpreadsheetSheetData,locale:Locale,point:SheetPoint,
  range:ReturnType<typeof sheetRange>,read:(r:number,c:number)=>string,patch:(s:SpreadsheetSheetData)=>void,
  budget:number,filtered:boolean) {
  const t=translations[locale];
  const [selected,setSelected]=useState(-1);
  const [hidden,setHidden]=useState(false);
  const graphics=sheet.graphics ?? [];
  const current=graphics[selected];
  const rows=Array.from(range.indices);
  const source=filtered || !rows.length ? undefined : anchor(rows[0],range.left)+":"+anchor(rows.at(-1)!,range.right);
  function live(box:Box) {
    const g=box.graphic;
    if (g.kind==="image" || !g.range) return box;
    return {...box,graphic:{...g,data:fromRange(g.range,read) ?? g.data}};
  }
  const activeGraphic=current?.graphic;
  const rebind=!!(activeGraphic && activeGraphic.kind!=="image" && source && chartRows(range.values));
  function change(index:number,box:Box) {
    patch({...sheet,graphics:graphics.map((g,i)=>i===index ? box : g)});
  }
  const tools=<><OfficeGraphics locale={locale} budget={budget} range={source} values={range.values} disabled={graphics.length>=40}
    insert={box=>{
      const chart=box.graphic.kind!=="image";
      const x=chart ? range.left : point.col;
      const last=rows.at(-1) ?? point.row;
      const y=chart ? Math.min(9999,Math.max(last+1,Math.min(last+3,sheet.rows.length))) : point.row;
      patch({...sheet,graphics:[...graphics,{...box,x,y}]});
      setSelected(graphics.length);setHidden(false);
      requestAnimationFrame(()=>document.querySelector('[data-sheet-object="'+graphics.length+'"]')?.scrollIntoView({block:"nearest",inline:"nearest"}));
    }} current={current && live(current)} change={box=>change(selected,box)}
    remove={()=>{ patch({...sheet,graphics:graphics.filter((_,i)=>i!==selected)});setSelected(-1); }}/>
    {!!graphics.length && <>
      <select className={fieldStyle+" max-w-32"} aria-label={t.officeObjects} value={current ? selected : -1}
        onChange={e=>setSelected(+e.target.value)}>
        <option value={-1}>{t.officeObjects}</option>
        {graphics.map(({x,y,graphic:g},i)=><option key={i} value={i}>{anchor(y,x)} · {g.kind==="image"?g.alt:g.title}</option>)}
      </select>
      <Tool title={t.officeHideGraphics} aria-pressed={hidden} onClick={()=>setHidden(!hidden)}>{hidden?<EyeOff/>:<Eye/>}</Tool>
      {activeGraphic && activeGraphic.kind!=="image" && <Tool title={t.officeRebind} disabled={!rebind}
        onClick={()=>change(selected,{...current,graphic:{...activeGraphic,range:source,data:fromRange(source!,read)!}})}>{t.officeRebind}</Tool>}
      {current && <Tool title={t.officeMoveHere} onClick={()=>{change(selected,{...current,x:point.col,y:point.row});setHidden(false);}}><Move/>{anchor(point.row,point.col)}</Tool>}
    </>}
  </>;
  const objects=new Map<string,React.ReactNode[]>();
  if (!hidden) graphics.forEach((box,i)=>{
    const {graphic:g,w,h,x,y}=live(box);
    const key=anchor(y,x);
    const nodes=objects.get(key) ?? [];
    nodes.push(<button type="button" key={i} data-sheet-object={i} aria-pressed={selected===i}
      aria-label={g.kind==="image"?g.alt:g.title} onClick={e=>{e.stopPropagation();setSelected(i);}}
      className="absolute top-0 left-0 z-[3] cursor-move touch-none bg-contain bg-center bg-no-repeat shadow-md aria-pressed:ring-2 aria-pressed:ring-[var(--accent)]"
      style={{width:w,height:h,backgroundImage:'url("'+previewUrl(g)+'")',backgroundSize:"100% 100%"}}
      onMouseDown={e=>e.stopPropagation()}
      onPointerDown={e=>{
        const el=e.currentTarget, table=el.closest("table");
        const startX=e.clientX,startY=e.clientY;
        el.setPointerCapture(e.pointerId);
        el.onpointermove=ev=>{el.style.transform="translate("+(ev.clientX-startX)+"px,"+(ev.clientY-startY)+"px)";};
        el.onlostpointercapture=()=>{el.style.transform="";el.onpointermove=null;el.onpointerup=null;};
        el.onpointerup=ev=>{
          setSelected(i);
          if (Math.hypot(ev.clientX-startX,ev.clientY-startY)<5) return;
          const rect=el.getBoundingClientRect();
          const target=Array.from(table?.querySelectorAll<HTMLElement>("td[data-address]") ?? []).find(cell=>{
            const b=cell.getBoundingClientRect();
            return rect.left+2>=b.left && rect.left+2<b.right && rect.top+2>=b.top && rect.top+2<b.bottom;
          });
          if (target) change(i,{...box,x:Number(target.dataset.col),y:Number(target.dataset.row)});
        };
      }}/>);
    objects.set(key,nodes);
  });
  return {tools,objects,reset:()=>{setSelected(-1);setHidden(false);}};
}
