"use client";

import { useEffect, useRef, useState } from "react";
import { Crop, ChartColumn, ImagePlus, Pencil, Trash2, X } from "lucide-react";
import { translations, type Locale } from "@/lib/i18n/translations";
import { chartRows, defaultChart, graphicBox, kinds, previewUrl, type Box, type ChartData } from "../office-graphic";
import { fieldStyle, Tool } from "./ArtifactControls";

type Props={
  locale:Locale;
  current?:Box;
  insert:(box:Box)=>void;
  change?:(box:Box)=>void;
  remove?:()=>void;
  range?:string;
  values?:string[][];
  disabled?:boolean;
  hideInsert?:boolean;
  budget?:number;
};

async function loadPicture(file:File) {
  if (!["image/png","image/jpeg","image/webp"].includes(file.type) || file.size>15*1024*1024) throw Error();
  const url=URL.createObjectURL(file);
  try {
    const img=new Image();
    img.src=url;
    await img.decode();
    if (img.naturalHeight*img.naturalWidth>40000000) throw Error();
    const canvas=document.createElement("canvas");
    let scale=Math.min(1,1920/Math.max(img.naturalWidth,img.naturalHeight));
    let src="";
    for (let attempt=0;attempt<5;attempt++) {
      canvas.width=Math.max(1,Math.round(img.naturalWidth*scale));
      canvas.height=Math.max(1,Math.round(img.naturalHeight*scale));
      canvas.getContext("2d")!.drawImage(img,0,0,canvas.width,canvas.height);
      src=canvas.toDataURL(file.type==="image/jpeg"?"image/jpeg":"image/png",.88);
      if (src.length<650000) break;
      scale*=.75;
    }
    const ratio=Math.min(Math.max(1,32/Math.max(canvas.width,canvas.height)),480/canvas.width,350/canvas.height);
    return graphicBox({kind:"image",src,alt:file.name.slice(0,200)},Math.max(1,Math.round(canvas.width*ratio)),Math.max(1,Math.round(canvas.height*ratio)));
  } finally { URL.revokeObjectURL(url); }
}

export function OfficeGraphics({locale,current,insert,change,remove,range,values,disabled,hideInsert,budget=6_000_000}:Props) {
  const t=translations[locale];
  const file=useRef<HTMLInputElement>(null);
  const [draft,setDraft]=useState<{box:Box;editing:boolean}>();
  const [warning,setWarning]=useState("");
  function chart() {
    const graphic=defaultChart(locale==="vi");
    if (values) {
      const data=chartRows(values);
      if (!data || !range) {setWarning(t.officePickRange);return;}
      graphic.data=data;
      graphic.range=range;
      graphic.title=String(data[0][1] || graphic.title).slice(0,160);
    }
    setWarning("");
    setDraft({box:graphicBox(graphic),editing:false});
  }
  return <>
    {!hideInsert && <>
      <Tool title={t.officeInsertChart} disabled={disabled} onClick={chart}><ChartColumn/></Tool>
      <Tool title={t.officeInsertImage} disabled={disabled} onClick={()=>file.current?.click()}><ImagePlus/></Tool>
      <input ref={file} hidden type="file" accept="image/png,image/jpeg,image/webp" aria-label={t.officeInsertImage}
        onChange={async e=>{
          const value=e.target.files?.[0];
          e.target.value="";
          if (!value) return;
          try {
            const box=await loadPicture(value);
            if (box.graphic.kind!=="image" || box.graphic.src.length>Math.min(3999900,budget-3000)) throw Error();
            setWarning("");setDraft({box,editing:false});
          } catch {setWarning(t.officeBadImage);}
        }}/>
    </>}
    {current && change && <Tool title={t.officeEditGraphic} onClick={()=>setDraft({box:current,editing:true})}>
      <Pencil/>{t.officeEditGraphic}
    </Tool>}
    {current && remove && <Tool title={t.officeDeleteObject} onClick={remove}><Trash2/></Tool>}
    {warning && <button type="button" role="alert" className="max-w-80 cursor-pointer text-left text-[var(--danger)]" onClick={()=>setWarning("")}>{warning} ×</button>}
    {draft && <GraphicDialog initial={draft.box} locale={locale} close={()=>setDraft(undefined)}
      save={box=>{ if (draft.editing) change?.(box); else insert(box);setDraft(undefined); }}/>}
  </>;
}

function GraphicDialog({initial,locale,save,close}:{initial:Box;locale:Locale;save:(box:Box)=>void;close:()=>void}) {
  const t=translations[locale];
  const dialog=useRef<HTMLDialogElement>(null);
  const [box,setBox]=useState(initial);
  const g=box.graphic;
  const [table,setTable]=useState(()=>g.kind==="image"?"":g.data.map(r=>r.join("\t")).join("\n"));
  const [lock,setLock]=useState(true);
  const [ratio,setRatio]=useState(initial.w/initial.h);
  const [crop,setCrop]=useState(false);
  const [edges,setEdges]=useState([0,0,0,0]);
  const [left,top,right,bottom]=edges;
  const [busy,setBusy]=useState(false);
  const [bad,setBad]=useState(false);
  const replace=useRef<HTMLInputElement>(null);
  useEffect(()=>{ dialog.current?.showModal(); },[]);
  const rows=g.kind==="image" ? undefined : g.range ? g.data :
    chartRows(table.replace(/[\r\n]+$/,"").split(/\r?\n/).map(row=>row.split("\t")));
  const valid=g.kind==="image" || !!rows;
  const result=g.kind!=="image" && rows ? {...g,data:rows} : g;
  function update(patch:Partial<ChartData>) {
    if (g.kind!=="image") setBox({...box,graphic:{...g,...patch}});
  }
  function resize(key:"w"|"h",value:number) {
    if (value>4096 || value<1) return;
    const other=key==="w"?"h":"w";
    const linked=Math.round(key==="w"?value/ratio:value*ratio);
    setBox({...box,[key]:value,...(lock && {[other]:Math.min(4096,Math.max(1,linked))})});
  }
  async function apply() {
    if (result.kind!=="image" || !edges.some(Boolean)) { save({...box,graphic:result}); return; }
    setBusy(true);
    try {
      const image=new Image();
      image.src=result.src;
      await image.decode();
      const canvas=document.createElement("canvas");
      canvas.width=Math.max(1,Math.round(image.naturalWidth*(100-left-right)/100));
      canvas.height=Math.max(1,Math.round(image.naturalHeight*(100-top-bottom)/100));
      if (canvas.width*canvas.height>40000000) throw Error();
      canvas.getContext("2d")!.drawImage(image,-Math.round(image.naturalWidth*left/100),-Math.round(image.naturalHeight*top/100));
      const src=canvas.toDataURL(result.src.startsWith("data:image/jpeg")?"image/jpeg":"image/png",.92);
      if (src.length>3999900 || src==="data:,") throw Error();
      save({...box,w:Math.max(1,Math.round(box.w*(100-left-right)/100)),
        h:Math.max(1,Math.round(box.h*(100-top-bottom)/100)),graphic:{...result,src}});
    } catch {setBad(true);} finally {setBusy(false);}
  }
  return <dialog ref={dialog} className="m-auto max-h-[90dvh] w-[min(680px,94vw)] overflow-auto rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-primary)] p-4 text-xs text-[var(--text-primary)] shadow-xl backdrop:bg-black/50"
    onCancel={close} onMouseDown={e=>e.stopPropagation()} onKeyDown={e=>e.stopPropagation()}>
    <div className="mb-3 flex items-center justify-between">
      <strong className="text-sm">{g.kind==="image"?t.officePicture:t.officeChart}</strong>
      <Tool title={t.studioClose} onClick={close}><X/></Tool>
    </div>
    <svg className="mb-4 h-[min(28dvh,260px)] w-full rounded-lg bg-[var(--bg-secondary)]" viewBox={"0 0 "+box.w+" "+box.h}>
      <image href={previewUrl(result)} width={box.w} height={box.h} preserveAspectRatio="none"/>
      {edges.some(Boolean) && <path fill="black" opacity={.6} fillRule="evenodd"
        d={"M0 0H"+box.w+"V"+box.h+"H0Z M"+box.w*left/100+" "+box.h*top/100+" H"+box.w*(1-right/100)+" V"+box.h*(1-bottom/100)+" H"+box.w*left/100+"Z"}/>}
    </svg>
    {g.kind==="image" ? <>
      <div className="flex flex-wrap items-center gap-2">
        <input ref={replace} hidden type="file" accept="image/png,image/jpeg,image/webp" onChange={async e=>{
          const value=e.target.files?.[0];e.target.value="";
          if (!value) return;
          setBusy(true);setBad(false);
          try {
            const updated=await loadPicture(value);
            if (updated.graphic.kind!=="image" || updated.graphic.src.length>3999900) throw Error();
            const aspect=updated.w/updated.h;
            setRatio(aspect);
            setBox({...box,h:lock?Math.min(4096,Math.max(1,Math.round(box.w/aspect))):box.h,
              graphic:{...updated.graphic,alt:g.alt}});
            setEdges([0,0,0,0]);
          } catch { setBad(true); } finally { setBusy(false); }
        }}/>
        <Tool title={t.officeReplaceImage} onClick={()=>replace.current?.click()}><ImagePlus/>{t.officeReplaceImage}</Tool>
        <Tool title={t.officeCrop} aria-pressed={crop} onClick={()=>setCrop(!crop)}><Crop/>{t.officeCrop}</Tool>
        <label className="flex flex-1 items-center gap-2">{t.officeAlt}
      <input maxLength={200} className={fieldStyle+" flex-1"} value={g.alt} onChange={e=>setBox({...box,graphic:{...g,alt:e.target.value}})}/>
        </label>
      </div>
      {crop && <div className="mt-2 grid grid-cols-2 gap-2">
        {[t.officeCropLeft,t.officeCropTop,t.officeCropRight,t.officeCropBottom].map((label,i)=>
          <label className="flex items-center gap-2" key={label}>{label}
            <input aria-label={label} type="range" className="min-w-0 flex-1" min="0" max={95-edges[(i+2)%4]} value={edges[i]}
              onChange={e=>setEdges(edges.map((v,k)=>i===k?+e.target.value:v))}/>{edges[i]}%
          </label>)}
        <button type="button" className="cursor-pointer text-left text-[var(--accent)]" onClick={()=>setEdges([0,0,0,0])}>{t.officeResetCrop}</button>
      </div>}
      {bad && <p role="alert" className="text-[var(--danger)]">{t.officeBadImage}</p>}
    </> : <>
      <div className="flex flex-wrap items-center gap-2">
        <select className={fieldStyle} aria-label={t.officeChartType} value={g.kind} onChange={e=>update({kind:e.target.value as ChartData["kind"]})}>
          {kinds.map((k,i)=><option key={k} value={k}>{[t.officeColumn,t.officeBar,t.officeLine,t.officeArea,t.officePie][i]}</option>)}
        </select>
        <input className={fieldStyle+" flex-1"} maxLength={160} aria-label={t.officeChartTitle} value={g.title} onChange={e=>update({title:e.target.value})}/>
        <input className="size-6" type="color" aria-label={t.officeSeriesColor} value={g.color} onChange={e=>update({color:e.target.value})}/>
        <label><input type="checkbox" checked={g.legend} onChange={()=>update({legend:!g.legend})}/> {t.officeLegend}</label>
        <label><input type="checkbox" checked={g.labels} onChange={()=>update({labels:!g.labels})}/> {t.officeLabels}</label>
      </div>
      {g.kind==="pie" && <p className="my-2">{t.officePieHelp}</p>}
      {g.range ? <p className="my-3 font-mono">{t.officeSourceRange} · {g.range}</p> : <>
        <p className="mt-3 mb-1 text-[var(--text-secondary)]">{t.officeChartHelp}</p>
        <textarea aria-label={t.officeChartData} rows={5} wrap="off" className={fieldStyle+" w-full font-mono [tab-size:12]"}
          value={table} onChange={e=>setTable(e.target.value)}
          onKeyDown={e=>{if (e.key==="Tab" && !e.shiftKey) {
            e.preventDefault(); const input=e.currentTarget;
            input.setRangeText("\t",input.selectionStart,input.selectionEnd,"end"); setTable(input.value);
          }}}/>
        {!valid && <p role="alert" className="text-[var(--danger)]">{t.officePickRange}</p>}
      </>}
    </>}
    <div className="mt-4 flex flex-wrap items-center gap-2">
      {(["w","h"] as const).map(k=><label key={k}>{k==="w"?t.officeWidth:t.officeHeight}
        <input key={String(box[k])} type="number" min={1} max={4096} defaultValue={Math.round(box[k])} className={fieldStyle+" ml-1 w-20"}
          onBlur={e=>resize(k,+e.target.value)}/>
      </label>)}
      <label><input type="checkbox" checked={lock} onChange={()=>{if (!lock) setRatio(box.w/box.h);setLock(!lock);}}/> {t.officeRatio}</label>
      <button type="button" className="ml-auto cursor-pointer rounded-md bg-[var(--accent)] px-4 py-2 font-semibold text-white disabled:opacity-40"
        disabled={!valid || busy} onClick={apply}>{t.officeApply}</button>
    </div>
  </dialog>;
}
