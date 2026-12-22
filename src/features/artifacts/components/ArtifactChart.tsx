"use client";

import { useRef, useState } from "react";
import { ArrowDownWideNarrow, Download, Plus, Settings2, X } from "lucide-react";
import { translations, type Locale } from "@/lib/i18n/translations";
import { chartSchema, chartSeries, chartTypes, chartWarning, reorderChart, type Chart, type Series } from "../chart";
import { readChartTable } from "../chart-table";
import { parseArtifactData } from "../formats";
import { saveSvg } from "../scene";
import { Tool, ToolRow, fieldStyle } from "./ArtifactControls";
import { InvalidArtifact, type ViewerProps } from "./ArtifactViewerCommon";
import { ChartPlot } from "./ChartPlot";

export function ArtifactChart({ code, title, locale, onChangeCode }: ViewerProps) {
  const t = translations[locale];
  const [options,setOptions] = useState(false);
  const [failed,setFailed] = useState(false);
  const svg = useRef<SVGSVGElement>(null);
  const chart = parseArtifactData(code, chartSchema);
  if (!chart) return <InvalidArtifact kind="chart" locale={locale}/>;
  const { type, labels } = chart;
  const warning = chartWarning(chart);
  const series = chartSeries(chart,t.studioValue);
  const names = [t.studioBars,t.studioLine,t.studioArea,t.studioHorizontal,t.studioStacked,t.officePie,t.studioDonut,t.studioRadar,t.studioHeatmap];
  const axes = ["bar","horizontal","line","area","stacked"].includes(type);
  const pie = type==="pie" || type==="donut";
  const fmt = new Intl.NumberFormat(locale,{maximumSignificantDigits:6}).format;
  const change = (update:Partial<Chart>) => onChangeCode(JSON.stringify({...chart,...update},null,2));
  async function download(png:boolean) {
    if (!svg.current) return;
    setFailed(false);
    try {
      const clone = svg.current.cloneNode(true) as SVGSVGElement;
      clone.removeAttribute("class");
      clone.removeAttribute("style");
      await saveSvg(new XMLSerializer().serializeToString(clone),title,png);
    } catch { setFailed(true); }
  }
  return <div className="flex h-full flex-col overflow-auto bg-[var(--bg-secondary)] [container-type:size]">
    <ToolRow>
      {chartTypes.map((mode,i)=><Tool key={mode} title={names[i]} aria-pressed={mode===type}
        onClick={()=>change({type:mode})}>{names[i]}</Tool>)}
    </ToolRow>
    <ToolRow>
      <input type="color" title={t.studioColor} aria-label={t.studioColor} value={series[0].color} className="size-6 cursor-pointer"
        onChange={e=>change({color:e.target.value})}/>
      <Tool title={t.officeProperties} aria-pressed={options} onClick={()=>setOptions(!options)}><Settings2/>{t.officeProperties}</Tool>
      <Tool title={t.studioSort} onClick={()=>change(reorderChart(chart,labels.map((_,i)=>i).sort((a,b)=>chart.values[b]-chart.values[a])))}>
        <ArrowDownWideNarrow/>{t.studioSort}
      </Tool>
      <span className="ml-auto"/>
      <Tool title="SVG" disabled={!!warning} onClick={()=>void download(false)}><Download/>SVG</Tool>
      <Tool title="PNG" disabled={!!warning} onClick={()=>void download(true)}>PNG</Tool>
    </ToolRow>
    {options && <ToolRow>
      {(["subtitle","unit","source"] as const).map((key,i)=>{
        const label = [t.studioSubtitle,t.studioUnit,t.studioSource][i];
        return <input key={key} aria-label={label} placeholder={label} value={chart[key] ?? ""}
          className={fieldStyle+" w-32 grow"} onChange={e=>change({[key]:e.target.value})}/>;
      })}
      {axes && <label>{t.studioTarget} <input type="number" step="any" aria-label={t.studioTarget} className={fieldStyle+" w-20"}
        min={-1e15} max={1e15} value={chart.target ?? ""} onChange={e=>{
          if (e.target.validity.valid) change({target:e.target.value==="" ? undefined : e.target.valueAsNumber});
        }}/></label>}
      {(["legend","showValues","grid"] as const).map((key,i)=>{
        const fallback = [series.length>1 || !!chart.name || pie,
          pie || type==="heatmap" || (axes && series.length===1 && labels.length<16),true][i];
        if (key==="grid" && !axes && type!=="radar") return null;
        return <label className="flex items-center gap-1 px-1" key={key}>
          <input type="checkbox" checked={chart[key] ?? fallback} onChange={e=>change({[key]:e.target.checked})}/>
          {[t.officeLegend,t.officeLabels,t.studioGrid][i]}
        </label>;
      })}
    </ToolRow>}
    <div className="my-auto space-y-3 p-3 text-xs">
      {failed && <p role="alert">{t.studioDownloadError}</p>}
      {warning ? <p role="alert" className="rounded-xl bg-[var(--bg-primary)] p-5 text-[var(--danger)]">{t[warning]}</p> :
        <div className="overflow-x-auto rounded-xl border border-[var(--border-subtle)] bg-white">
          <ChartPlot chart={chart} title={title} locale={locale} svg={svg}/>
        </div>}
      <div className="flex flex-wrap gap-x-5 gap-y-1 px-1 tabular-nums text-[var(--text-secondary)]">
        {series.map((s,i)=>{
          const sum = s.values.reduce((a,b)=>a+b,0);
          return <span key={i} className="break-all"><b style={{color:s.color}}>● </b>{s.name} · Σ {fmt(sum)} · {t.studioAverage} {fmt(sum/labels.length)}</span>;
        })}
      </div>
      <ChartTable chart={chart} change={change} locale={locale}/>
    </div>
  </div>;
}

function ChartTable({chart,change,locale}:{chart:Chart;change:(c:Partial<Chart>)=>void;locale:Locale}) {
  const t = translations[locale];
  const [editing,setEditing] = useState<{row:number;col:number;value:string}>();
  const [paste,setPaste] = useState<string>();
  const table = paste ? readChartTable(paste) : null;
  const series = chartSeries(chart,t.studioValue);
  const {labels} = chart;
  function setSeries([first,...rest]:Series[],nextLabels=labels) {
    change({...first,labels:nextLabels,series:rest});
  }
  function update(col:number,patch:Partial<Series>) {
    setSeries(series.map((s,j)=>j===col ? {...s,...patch} : s));
  }
  return <details className="rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-elevated)] p-3">
    <summary className="cursor-pointer font-semibold">{t.studioEditChart} · {labels.length} × {series.length}</summary>
    <div className="mt-2 overflow-auto">
      <table className="w-full text-left">
        <thead><tr>
          <th className="min-w-28 font-medium">{t.studioLabel}</th>
          {series.map((s,j)=><th key={j} className="min-w-36 p-1">
            <div className="flex items-center gap-1">
              <input type="color" aria-label={t.officeSeriesColor+" "+(j+1)} value={s.color} className="size-5 shrink-0 cursor-pointer"
                onChange={e=>update(j,{color:e.target.value})}/>
              <input className={fieldStyle+" w-full"} aria-label={t.studioSeries+" "+(j+1)} value={s.name}
                onChange={e=>update(j,{name:e.target.value})}/>
              {series.length>1 && <Tool title={t.studioRemoveSeries+" "+(j+1)} onClick={()=>setSeries(series.filter((_,k)=>k!==j))}><X/></Tool>}
            </div>
          </th>)}<th/>
        </tr></thead>
        <tbody>{labels.map((label,i)=><tr key={i}>
          <td><input className={fieldStyle+" w-full"} aria-label={t.studioLabel+" "+(i+1)} value={label}
            onChange={e=>change({labels:labels.map((v,k)=>i===k?e.target.value:v)})}/></td>
          {series.map((s,j)=><td className="p-1" key={j}>
            <input className={fieldStyle+" w-full tabular-nums"} type="number" required step="any" min={-1e15} max={1e15}
              aria-label={s.name+" "+(i+1)} value={editing?.row===i && editing.col===j?editing.value:s.values[i]}
              onBlur={()=>setEditing(undefined)} onChange={e=>{
                setEditing({row:i,col:j,value:e.target.value});
                if (e.target.validity.valid) update(j,{values:s.values.map((v,k)=>i===k?e.target.valueAsNumber:v)});
              }}/>
          </td>)}
          <td><Tool title={t.studioRemoveRow} disabled={labels.length===1}
            onClick={()=>change(reorderChart(chart,labels.map((_,k)=>k).filter(k=>k!==i)))}><X/></Tool></td>
        </tr>)}</tbody>
      </table>
    </div>
    <div className="mt-2 flex flex-wrap gap-2">
      <Tool title={t.studioAddRow} disabled={labels.length>=100} onClick={()=>setSeries(
        series.map(s=>({...s,values:[...s.values,0]})),[...labels,String(labels.length+1)])}><Plus/>{t.studioAddRow}</Tool>
      <Tool title={t.studioAddSeries} disabled={series.length>=8} onClick={()=>setSeries(
        [...series,{name:t.studioSeries+" "+(series.length+1),values:labels.map(()=>0)}])}><Plus/>{t.studioAddSeries}</Tool>
      <Tool title={t.studioPasteTable} aria-pressed={paste!==undefined}
        onClick={()=>setPaste(paste===undefined?"":undefined)}>{t.studioPasteTable}</Tool>
    </div>
    {paste!==undefined && <div className="mt-2 space-y-2">
      <label className="block">{t.studioTableHelp}
        <textarea autoFocus wrap="off" rows={4} value={paste} aria-label={t.studioPasteTable}
          className={fieldStyle+" mt-2 block w-full font-mono"} onChange={e=>setPaste(e.target.value)}/>
      </label>
      {paste && !table && <p role="alert" className="text-[var(--danger)]">{t.studioTableError}</p>}
      <Tool title={t.studioUseTable} disabled={!table} onClick={()=>{
        if (!table) return;
        setSeries(table.columns.map((s,i)=>({...s,color:series[i]?.color})),table.labels);
        setPaste(undefined);
      }}>{t.studioUseTable} {table && " · "+table.labels.length+" × "+table.columns.length}</Tool>
    </div>}
  </details>;
}
