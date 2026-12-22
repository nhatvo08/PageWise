import { z } from "zod";
import { hex } from "./scene";

export const chartTypes = ["bar","line","area","horizontal","stacked","pie","donut","radar","heatmap"] as const;
const values = z.array(z.number().min(-1e15).max(1e15)).min(1).max(100);
const seriesSchema = z.object({name:z.string(), values, color:hex.optional()});
export type Series = z.infer<typeof seriesSchema>;
export const chartSchema = z.object({
  type: z.enum(chartTypes).default("bar"),
  labels: z.array(z.string()).min(1).max(100),
  values: values.optional(),
  name: z.string().optional(),
  color: hex.optional(),
  series: z.array(seriesSchema).max(8).optional(),
  unit: z.string().optional(),
  subtitle: z.string().optional(),
  source: z.string().optional(),
  legend: z.boolean().optional(),
  showValues: z.boolean().optional(),
  grid: z.boolean().optional(),
  target: z.number().min(-1e15).max(1e15).optional(),
}).transform((data,ctx) => {
  // Keep the original single-series shape. Also accept a series-only AI response.
  if (data.values) return {...data,values:data.values};
  const [first,...rest] = data.series ?? [];
  if (!first) {
    ctx.addIssue({code:"custom",path:["values"],message:"Missing series"});
    return z.NEVER;
  }
  return {...data,...first,series:rest};
}).refine(c => (c.series?.length ?? 0)<8 && [c,...c.series ?? []].every(s=>s.values.length===c.labels.length));
export type Chart = z.infer<typeof chartSchema>;
export const chartColors = ["#5162d4","#0d9488","#ea782e","#a855c7","#dc475e","#0284c7","#b48b16","#659331"];

export function chartSeries(chart:Chart, label:string) {
  const {name,values,color} = chart;
  return [{name:name ?? label,values,color},...chart.series ?? []]
    .map((s,i)=>({...s,color:s.color ?? chartColors[i]}));
}

export function reorderChart(chart:Chart, order:number[]) {
  return {...chart,labels:order.map(i=>chart.labels[i]),values:order.map(i=>chart.values[i]),
    series:chart.series?.map(s=>({...s,values:order.map(i=>s.values[i])}))};
}

export function chartWarning(chart:Chart) {
  if (chart.type==="pie" || chart.type==="donut") {
    if (chart.series?.length || chart.labels.length>12 || chart.values.some(v=>v<0) || !chart.values.some(v=>v>0))
      return "studioPieWarning";
  }
  if (chart.type==="radar" && (chart.labels.length<3 || chart.labels.length>12 ||
    [chart,...chart.series ?? []].some(s=>s.values.some(v=>v<0)))) return "studioRadarWarning";
}

export function chartScale(chart:Chart) {
  const positive = chart.labels.map(()=>0);
  const negative = chart.labels.map(()=>0);
  const bands = [chart,...chart.series ?? []].map(s=>s.values.map((v,i)=>{
    const totals = v<0 ? negative : positive;
    const start = chart.type==="stacked" ? totals[i] : 0;
    const end = start+v;
    totals[i] = end;
    return {start,end};
  }));
  const ends = bands.flat().map(p=>p.end);
  const low = Math.min(0,chart.target ?? 0,...ends);
  const high = Math.max(0,chart.target ?? 0,...ends);
  const raw = (high-low || 1)/5;
  const magnitude = 10**Math.floor(Math.log10(raw));
  const step = Math.max(Number.MIN_VALUE, ([1,2,2.5,5,10].find(v=>v*magnitude>=raw) ?? 10)*magnitude);
  const first = Math.floor(low/step);
  const last = Math.ceil(high/step) || (low===0 ? 5 : 0);
  const ticks = Array.from({length:last-first+1},(_,i)=>(first+i)*step);
  const ratio = (v:number) => (v/step-first)/(last-first);
  return {bands,ticks,ratio};
}
