"use client";

import { useEffect, useRef, useState } from "react";
import { ChevronLeft, ChevronRight, Download, Scan, ZoomIn, ZoomOut } from "lucide-react";
import { loadPdfjs, PdfPageCanvas } from "@/components/viewer/PdfPageCanvas";
import type { PdfDocumentLike, PdfLoadingTaskLike } from "@/components/viewer/pdf-types";
import { translations, type Locale } from "@/lib/i18n/translations";
import { Tool, ToolRow, fieldStyle } from "./ArtifactControls";

const emptyHighlights: never[] = [];

export function ArtifactPdfReader({ title, fileUrl, locale }: { title: string; fileUrl: string; locale: Locale }) {
  const t = translations[locale];
  const [doc, setDoc] = useState<PdfDocumentLike>();
  const [page, setPage] = useState(1);
  const [scale, setScale] = useState<number>();
  const [fit, setFit] = useState(1);
  const [query, setQuery] = useState("");
  const [fallback, setFallback] = useState(false);
  const container = useRef<HTMLDivElement>(null);
  useEffect(() => {
    let cancelled = false;
    let task: PdfLoadingTaskLike | undefined;
    async function open() {
      const pdfjs = await loadPdfjs();
      if (cancelled) return;
      task = pdfjs.getDocument({ url: fileUrl });
      const pdf = await task.promise;
      if (!cancelled) setDoc(pdf);
    }
    void open().catch(() => { if (!cancelled) setFallback(true); });
    return () => { cancelled = true; void task?.destroy().catch(() => {}); };
  }, [fileUrl]);

  useEffect(() => {
    const stage = container.current;
    if (!doc || !stage) return;
    let cancelled = false;
    const observer = new ResizeObserver(() => resize());
    let width = 0;
    function resize() {
      if (stage && width) setFit(Math.max(0.1, Math.min(3, (stage.clientWidth - 36) / width)));
    }
    stage.scrollTo(0,0);
    void doc.getPage(page).then(p => {
      if (cancelled) return;
      width = p.getViewport({ scale: 1 }).width;
      resize();
      observer.observe(stage);
    }).catch(() => { if (!cancelled) setFallback(true); });
    return () => { cancelled = true; observer.disconnect(); };
  }, [page, doc]);

  const zoom = scale ?? fit;
  return <div className="flex h-full flex-col bg-[var(--bg-secondary)]">
    <ToolRow>
      {doc && !fallback && <>
        <Tool title={t.studioPrevious} disabled={page <= 1} onClick={() => setPage(page-1)}><ChevronLeft/></Tool>
        <input type="number" key={page} min={1} max={doc.numPages} defaultValue={page}
          className={fieldStyle + " w-16"} aria-label={t.studioPage}
          onKeyDown={e => { if (e.key === "Enter") e.currentTarget.blur(); }}
          onBlur={e => {
            if (e.target.value && e.target.validity.valid) setPage(e.target.valueAsNumber);
            else e.target.value = String(page);
          }}/>
        / {doc.numPages}
        <Tool title={t.studioNextItem} disabled={page >= doc.numPages} onClick={() => setPage(page+1)}><ChevronRight/></Tool>
        <Tool title={t.studioZoom} disabled={zoom <= 0.2} onClick={() => setScale(Math.max(0.2,zoom-0.2))}><ZoomOut/></Tool>
        {Math.round(zoom*100)}%
        <Tool title={t.studioZoom} disabled={zoom >= 3} onClick={() => setScale(Math.min(3,zoom+0.2))}><ZoomIn/></Tool>
        <Tool title={t.studioFit} aria-pressed={!scale} onClick={() => setScale(undefined)}><Scan/></Tool>
        <input type="search" className={fieldStyle + " w-32 flex-1"} placeholder={t.studioFindPage}
          value={query} onChange={e => setQuery(e.target.value)}/>
      </>}
      <a href={fileUrl} download={title} className="ml-auto inline-flex items-center gap-1 px-2"><Download size={14}/>PDF</a>
    </ToolRow>
    {fallback ? <iframe title={title} src={fileUrl} className="min-h-0 flex-1 border-0"/> :
      <div ref={container} className="min-h-0 flex-1 overflow-auto p-3">
        {doc ? <PdfPageCanvas key={page} pdfDoc={doc} pageNumber={page} scale={zoom} searchQuery={query.trim()}
          locale={locale} estimatedHeight={800} isHighlightedPage={false} pageHighlights={emptyHighlights}
          noteCount={0} dragMode="none"/> : <p className="p-4 text-sm">{t.studioUpdating}</p>}
      </div>}
  </div>;
}
