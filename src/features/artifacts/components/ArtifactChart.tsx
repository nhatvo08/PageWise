"use client";

import { useRef, useState } from "react";
import { ArrowDownWideNarrow, Download, Plus, X } from "lucide-react";
import { Tool, ToolRow } from "./ArtifactControls";
import { translations } from "@/lib/i18n/translations";
import { chartSchema, parseArtifactData } from "../formats";
import { InvalidArtifact, type ViewerProps } from "./ArtifactViewerCommon";

export function ArtifactChart({ code, title, locale, onChangeCode }: ViewerProps) {
  const t = translations[locale];
  const [editing, setEditing] = useState<{ index: number; value: string } | null>(null);
  const svg = useRef<SVGSVGElement>(null);
  const chart = parseArtifactData(code, chartSchema);
  if (!chart) return <InvalidArtifact kind="chart" locale={locale}/>;
  const { labels, values, type, color = "#5162d4" } = chart;
  const total = values.reduce((a,b) => a+b, 0);
  function exportChart() {
    if (!svg.current) return;
    const clone = svg.current.cloneNode(true) as SVGSVGElement;
    clone.removeAttribute("class");
    clone.removeAttribute("style");
    const data = new XMLSerializer().serializeToString(clone)
      .replaceAll("var(--text-primary)", "#172133").replaceAll("var(--text-secondary)", "#485665")
      .replaceAll("var(--border-subtle)", "#e2e8f0").replaceAll("var(--border-strong)", "#94a3b8")
      .replaceAll("var(--danger)", "#dc3545");
    const a = document.createElement("a");
    a.href = URL.createObjectURL(new Blob([data], { type: "image/svg+xml" }));
    a.download = title + ".svg";
    a.click();
    setTimeout(() => URL.revokeObjectURL(a.href), 1000);
  }
  const commit = (nextLabels: string[], nextValues: number[]) =>
    onChangeCode(JSON.stringify({ ...chart, labels: nextLabels, values: nextValues }, null, 2));
  const width = Math.max(480, values.length * 86);
  const high = Math.max(0, ...values);
  const low = Math.min(0, ...values);
  const x = (i: number) => (i + 0.5) * width / values.length;
  const y = (v: number) => 38 + 228 * ((high - v) / (high - low || 1));
  const fmt = new Intl.NumberFormat(locale, { maximumSignificantDigits: 6, notation: "compact" });
  return (
    <div className="flex h-full flex-col overflow-auto p-5">
      <div className="my-auto">
        <div className="mb-6 flex flex-wrap items-center justify-between gap-3">
          <h3 className="break-words text-lg font-semibold">{title}</h3>
          <div className="flex rounded-lg bg-[var(--bg-secondary)] p-1">
            {(["bar","line","area"] as const).map(mode => (
              <button type="button" key={mode} aria-pressed={mode === type}
                className="cursor-pointer rounded-md px-3 py-1 text-xs aria-pressed:bg-[var(--bg-elevated)] aria-pressed:text-[var(--accent)] aria-pressed:shadow-sm"
                onClick={() => onChangeCode(JSON.stringify({ ...chart, type: mode }, null, 2))}>
                {mode === "bar" ? t.studioBars : mode === "line" ? t.studioLine : t.studioArea}
              </button>
            ))}
          </div>
        </div>
        <ToolRow>
          <input type="color" title={t.studioColor} value={color} className="size-6 cursor-pointer"
            onChange={e => onChangeCode(JSON.stringify({ ...chart, color: e.target.value },null,2))}/>
          <Tool title={t.studioSort} onClick={() => {
            const sorted = values.map((v,i) => ({ v, label: labels[i] })).sort((a,b) => b.v-a.v);
            commit(sorted.map(d => d.label), sorted.map(d => d.v));
          }}><ArrowDownWideNarrow/>{t.studioSort}</Tool>
          <Tool title="SVG" onClick={exportChart}><Download/>SVG</Tool>
          <span className="ml-auto tabular-nums">Σ {fmt.format(total)} · {t.studioAverage} {fmt.format(total/values.length)}</span>
        </ToolRow>
        <div className="overflow-x-auto">
          <svg ref={svg} role="img" aria-label={title} viewBox={"0 0 " + width + " 320"}
            className="mx-auto w-full max-w-[900px]" style={{ minWidth: values.length * 62 }}>
            {[0, 1, 2, 3, 4].map(i => <path key={i} d={"M0 " + (38 + i * 57) + "h" + width}
              stroke="var(--border-subtle)" strokeDasharray="4 4"/>)}
            <path d={"M0 " + y(0) + "h" + width} stroke="var(--border-strong)"/>
            {type === "area" && <polygon fill={color} opacity=".17"
              points={[x(0)+","+y(0), ...values.map((v,i) => x(i)+","+y(v)), x(values.length-1)+","+y(0)].join(" ")}/>}
            {type !== "bar" && <polyline fill="none" stroke={color} strokeWidth="3"
              points={values.map((v,i) => x(i) + "," + y(v)).join(" ")}/>}
            {values.map((v, i) => (
              <g key={i} textAnchor="middle" fontSize="13" fill="var(--text-primary)">
                <title>{labels[i] + " · " + v.toLocaleString(locale)}</title>
                {type === "bar"
                  ? <rect x={x(i)-23} y={Math.min(y(0),y(v))} width={46} rx={5}
                      height={Math.abs(y(v)-y(0))} fill={v < 0 ? "var(--danger)" : color}/>
                  : <circle cx={x(i)} cy={y(v)} r="5" fill={color}/>}
                <text x={x(i)} y={y(v)+(v < 0 ? 18 : -12)} fontWeight="600">{fmt.format(v)}</text>
                <text x={x(i)} y="309" fill="var(--text-secondary)">
                  {labels[i].length > 10 ? labels[i].slice(0,9) + "…" : labels[i]}
                </text>
              </g>
            ))}
          </svg>
        </div>
        <details className="mt-5 rounded-xl border border-[var(--border-subtle)] p-3 text-xs">
          <summary className="cursor-pointer font-medium">{t.studioEditChart}</summary>
          <div className="mt-3 grid grid-cols-[minmax(0,1fr)_minmax(0,1fr)_auto] items-center gap-2">
            <span>{t.studioLabel}</span><span>{t.studioValue}</span><span />
            {labels.map((label, i) => (
              <div className="contents" key={i}>
                <input className="min-w-0 rounded-md bg-[var(--bg-secondary)] p-2" value={label}
                  aria-label={t.studioLabel + " " + (i + 1)}
                  onChange={e => commit(labels.map((v,j) => i === j ? e.target.value : v), values)}/>
                <input className="min-w-0 rounded-md bg-[var(--bg-secondary)] p-2" type="number" step="any"
                  aria-label={t.studioValue + " " + (i + 1)}
                  value={editing?.index === i ? editing.value : values[i]}
                  min={-1e15} max={1e15} required
                  onBlur={() => setEditing(null)}
                  onChange={e => {
                    setEditing({ index: i, value: e.target.value });
                    if (e.target.validity.valid) commit(labels, values.map((v,j) => i === j ? e.target.valueAsNumber : v));
                  }}/>
                <button type="button" title={t.studioRemoveRow} disabled={labels.length === 1}
                  className="cursor-pointer p-1 disabled:opacity-40"
                  onClick={() => commit(labels.filter((_,j) => i !== j), values.filter((_,j) => i !== j))}>
                  <X className="size-4"/>
                </button>
              </div>
            ))}
          </div>
          <button type="button" disabled={labels.length >= 100}
            className="mt-3 flex cursor-pointer items-center gap-1 text-[var(--accent)] disabled:opacity-40"
            onClick={() => commit([...labels, String(labels.length + 1)], [...values, 0])}>
            <Plus className="size-4"/>{t.studioAddRow}
          </button>
        </details>
      </div>
    </div>
  );
}
