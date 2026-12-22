"use client";

import dynamic from "next/dynamic";
import React, { useMemo, useState } from "react";
import {
  Calendar, Pencil, Plus, RotateCw, ZoomIn, ZoomOut,
  Download,
  FileArchive,
  FileText,
} from "lucide-react";
import { RichMarkdown } from "@/components/shared/RichMarkdown";
import { translations } from "@/lib/i18n/translations";
import { addCalendarEvent, calendarLabel, updateCalendarEvent } from "../calendar";
import { Tool, ToolRow, fieldStyle } from "./ArtifactControls";
import {
  parseIcsEvents,
  parseZipArchiveFromCode,
} from "../structured-types";

const ArtifactPdfReader = dynamic(() => import("./ArtifactPdfReader").then(m => m.ArtifactPdfReader), { ssr: false });

export const ArtifactPdfViewer = React.memo(function ArtifactPdfViewer({
  title,
  fileUrl,
  markdownSource,
  locale,
}: {
  title: string;
  fileUrl?: string;
  markdownSource?: string;
  locale: "vi" | "en";
}) {
  if (fileUrl) return <ArtifactPdfReader key={fileUrl} fileUrl={fileUrl} title={title} locale={locale}/>;
  return (
    <div className="h-full overflow-auto p-5">
      <RichMarkdown content={markdownSource || ""} />
    </div>
  );
});

export const ArtifactImageViewer = React.memo(function ArtifactImageViewer({
  title,
  fileUrl,
  locale,
}: {
  title: string;
  fileUrl?: string;
  locale: "vi" | "en";
}) {
  const isVi = locale === "vi";
  const t = translations[locale];
  const [zoom, setZoom] = useState(1);
  const [angle, setAngle] = useState(0);
  const [size, setSize] = useState("");
  if (!fileUrl) {
    return (
      <div className="flex h-full items-center justify-center p-6 text-xs opacity-60">
        {isVi ? "Không có URL ảnh để hiển thị." : "No image URL available."}
      </div>
    );
  }
  return (
    <div className="flex h-full flex-col overflow-hidden">
      <div
        className="flex items-center justify-between border-b px-3 py-1.5 text-xs shrink-0"
        style={{
          backgroundColor: "var(--bg-secondary)",
          borderColor: "var(--border-subtle)",
        }}
      >
        <span className="truncate font-medium">{title}</span>
        <a
          href={fileUrl}
          download={title}
          className="inline-flex items-center gap-1 rounded px-2 py-0.5 text-[11px] font-semibold"
          style={{
            backgroundColor: "var(--accent)",
            color: "var(--accent-foreground)",
          }}
        >
          <Download className="h-3 w-3" />
          <span>{isVi ? "Tải ảnh" : "Download"}</span>
        </a>
      </div>
      <ToolRow>
        <Tool title={t.studioZoom} disabled={zoom <= 0.25} onClick={() => setZoom(zoom-0.25)}><ZoomOut/></Tool>
        <span>{zoom*100}%</span>
        <Tool title={t.studioZoom} disabled={zoom >= 5} onClick={() => setZoom(zoom+0.25)}><ZoomIn/></Tool>
        <Tool title={t.studioRotate} onClick={() => setAngle((angle+90)%360)}><RotateCw/></Tool>
        <Tool title={t.studioReset} onClick={() => { setZoom(1); setAngle(0); }}>{t.studioReset}</Tool>
        <span className="ml-auto font-mono opacity-70">{size}</span>
      </ToolRow>
      <div className="min-h-0 flex-1 overflow-auto bg-[var(--bg-primary)]">
        <div className="relative m-auto" style={{ width: zoom*100+"%", height: zoom*100+"%", containerType: "size" }}>
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img src={fileUrl} alt={title}
            onLoad={e => setSize(e.currentTarget.naturalWidth+" × "+e.currentTarget.naturalHeight)}
            onDoubleClick={() => setZoom(zoom === 1 ? 2 : 1)}
            className="absolute top-1/2 left-1/2 max-w-none object-contain"
            style={{ width: angle%180 ? "100cqh" : "100%", height: angle%180 ? "100cqw" : "100%",
              transform: "translate(-50%, -50%) rotate("+angle+"deg)" }}/>
        </div>
      </div>
    </div>
  );
});

export function ArtifactIcsViewer({ code, locale, onChangeCode }: {
  title: string; code: string; locale: "vi" | "en"; onChangeCode?: (code: string) => void;
}) {
  const t = translations[locale];
  const events = useMemo(() => parseIcsEvents(code), [code]);
  const [query, setQuery] = useState("");
  const [editing, setEditing] = useState(-1);
  const [day, setDay] = useState("");
  const [name, setName] = useState("");
  const matches = events.map((event,i) => ({ event, i })).filter(({ event,i }) =>
    i === editing || [event.summary, event.location, event.description, event.start, calendarLabel(event.start,locale)]
      .join(" ").toLowerCase().includes(query.toLowerCase())
  ).sort((a,b) => a.event.start.localeCompare(b.event.start));
  return <div className="flex h-full flex-col">
    <ToolRow>
      <Calendar size={16}/>{matches.length} / {events.length}
      <input className={fieldStyle + " flex-1"} type="search" value={query} placeholder={t.studioFilter}
        onChange={e => setQuery(e.target.value)}/>
    </ToolRow>
    {onChangeCode && /^END:VCALENDAR/im.test(code) && <ToolRow>
      <input type="date" aria-label={t.studioDay} className={fieldStyle} value={day} onChange={e => setDay(e.target.value)}/>
      <input className={fieldStyle + " flex-1"} placeholder={t.studioEvent} value={name} onChange={e => setName(e.target.value)}/>
      <Tool title={t.studioAddEvent} disabled={!day || !name.trim()} onClick={() => {
        onChangeCode(addCalendarEvent(code,day,name,crypto.randomUUID(),new Date()));
        setDay(""); setName(""); setQuery(""); setEditing(-1);
      }}><Plus/></Tool>
    </ToolRow>}
    <div className="flex-1 space-y-3 overflow-auto p-4">
      {!matches.length && <p className="text-xs">{t.studioNoMatches}</p>}
      {matches.map(({ event, i }) => <article key={i} className="rounded-xl border border-[var(--border-subtle)] p-4 text-xs">
        <div className="flex items-center justify-between gap-2 text-[var(--accent)]">
          <time>{calendarLabel(event.start,locale)}{event.end && " → " + calendarLabel(event.end,locale)} {event.timezone}</time>
          {onChangeCode && <Tool title={t.studioEdit} aria-pressed={editing === i} onClick={() => setEditing(editing === i ? -1 : i)}><Pencil/></Tool>}
        </div>
        {editing === i ? (["summary","location","description"] as const).map((key,j) =>
          <label className="mt-2 block" key={key}>{[t.studioHeading,t.studioLocation,t.studioDescription][j]}
            <textarea className={fieldStyle + " mt-1 w-full"} rows={j === 2 ? 3 : 1} value={event[key] ?? ""}
              onChange={e => onChangeCode?.(updateCalendarEvent(code,i, (["SUMMARY","LOCATION","DESCRIPTION"] as const)[j],e.target.value))}/>
          </label>
        ) : <>
          <h3 className="mb-1 text-base font-semibold">{event.summary}</h3>
          <p className="opacity-70">{event.location}</p>
          <p className="mt-2 whitespace-pre-wrap">{event.description}</p>
        </>}
      </article>)}
    </div>
  </div>;
}

export const ArtifactZipViewer = React.memo(function ArtifactZipViewer({
  code,
  locale,
}: {
  code: string;
  locale: "vi" | "en";
}) {
  const isVi = locale === "vi";
  const [query, setQuery] = useState("");
  const archive = useMemo(() => parseZipArchiveFromCode(code), [code]);
  const [selectedPath, setSelectedPath] = useState<string>(
    archive.entries[0]?.path ?? ""
  );

  const filtered = archive.entries.filter(e => (e.path + " " + (e.content ?? "")).toLowerCase().includes(query.toLowerCase()));
  const activeEntry = filtered.find(e => e.path === selectedPath) ?? filtered[0];

  return (
    <div className="grid h-full grid-cols-1 md:grid-cols-3 divide-y md:divide-y-0 md:divide-x overflow-hidden" style={{ borderColor: "var(--border-subtle)" }}>
      <div
        className="overflow-auto p-2 space-y-1"
        style={{ backgroundColor: "var(--bg-secondary)" }}
      >
        <div className="flex items-center gap-1.5 px-2 py-1 text-[11px] font-semibold opacity-70">
          <FileArchive className="h-3.5 w-3.5" />
          <span>
            {archive.entries.length} {isVi ? "tệp" : "files"}
          </span>
        </div>
        <input type="search" className={fieldStyle + " w-full"} placeholder={translations[locale].studioFilter} value={query} onChange={e => setQuery(e.target.value)}/>
        {filtered.map((entry) => {
          const isSelected = activeEntry?.path === entry.path;
          return (
            <button
              key={entry.path}
              type="button"
              onClick={() => setSelectedPath(entry.path)}
              className="flex w-full items-center justify-between gap-2 rounded-lg px-2 py-1.5 text-left text-[11px] cursor-pointer"
              style={{
                backgroundColor: isSelected ? "var(--accent-soft)" : "transparent",
                color: isSelected ? "var(--accent)" : "var(--text-primary)",
              }}
            >
              <span className="inline-flex items-center gap-1.5 truncate">
                <FileText className="h-3 w-3 shrink-0" />
                <span className="truncate font-mono">{entry.path}</span>
              </span>
              <span className="text-[10px] opacity-60 shrink-0">
                {entry.size < 1024
                  ? `${entry.size}B`
                  : `${(entry.size / 1024).toFixed(1)}KB`}
              </span>
            </button>
          );
        })}
      </div>

      <div className="md:col-span-2 overflow-auto p-3.5">
        {!activeEntry ? (
          <p className="text-xs opacity-60">
            {translations[locale].studioNoMatches}
          </p>
        ) : activeEntry.content !== undefined ? (
          <>
            <Tool title={activeEntry.path} onClick={() => {
              const a = document.createElement("a");
              a.href = URL.createObjectURL(new Blob([activeEntry.content!], { type: "text/plain" }));
              a.download = activeEntry.path.split("/").pop() || "file.txt";
              a.click();
              setTimeout(() => URL.revokeObjectURL(a.href), 1000);
            }}><Download/>{activeEntry.path}</Tool>
            <pre className="mt-3 text-xs">{activeEntry.content}</pre>
          </>
        ) : (
          <p className="text-xs opacity-70">
            {isVi
              ? `Tệp nhị phân (${activeEntry.path}, ${(activeEntry.size / 1024).toFixed(1)} KB) không hỗ trợ xem dạng văn bản.`
              : `Binary file (${activeEntry.path}, ${(activeEntry.size / 1024).toFixed(1)} KB) cannot be previewed as text.`}
          </p>
        )}
      </div>
    </div>
  );
});
