"use client";

import React, { useEffect, useRef, useState, useCallback, useMemo } from "react";
import {
  ZoomIn,
  ZoomOut,
  ChevronLeft,
  ChevronRight,
  Loader2,
  AlertCircle,
  StickyNote,
} from "lucide-react";
import { useScrollUnitTracker } from "./useScrollUnitTracker";
import type { HighlightItem, NavigationRequest } from "./types";

// Cache pdfjs-dist dynamic import once per browser session
// eslint-disable-next-line @typescript-eslint/no-explicit-any
let pdfjsCachedPromise: Promise<any> | null = null;
function loadPdfjs() {
  if (!pdfjsCachedPromise) {
    pdfjsCachedPromise = import("pdfjs-dist").then((mod) => {
      mod.GlobalWorkerOptions.workerSrc = "/pdf.worker.min.mjs";
      return mod;
    });
  }
  return pdfjsCachedPromise;
}

interface PdfViewerProps {
  documentId: string;
  totalUnits: number;
  currentUnit: number;
  highlights: HighlightItem[];
  noteCounts?: Map<number, number>;
  navigationRequest: NavigationRequest | null;
  onUnitChange: (unitIndex: number) => void;
  onQuickNoteForUnit?: (unitIndex: number) => void;
}

interface PdfPageCanvasProps {
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  pdfDoc: any;
  pageNumber: number;
  scale: number;
  isHighlightedPage: boolean;
  highlightCount: number;
  noteCount: number;
  onQuickNote?: (unitIndex: number) => void;
}

const PdfPageCanvas = React.memo(function PdfPageCanvas({
  pdfDoc,
  pageNumber,
  scale,
  isHighlightedPage,
  highlightCount,
  noteCount,
  onQuickNote,
}: PdfPageCanvasProps) {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const textLayerRef = useRef<HTMLDivElement | null>(null);
  const [dims, setDims] = useState<{ width: number; height: number } | null>(null);

  useEffect(() => {
    let cancelled = false;
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    let renderTask: any = null;

    async function render() {
      try {
        const pdfjs = await loadPdfjs();
        const page = await pdfDoc.getPage(pageNumber);
        if (cancelled) return;

        const dpr = Math.min(window.devicePixelRatio || 1, 1.5);
        const viewport = page.getViewport({ scale });
        setDims({ width: viewport.width, height: viewport.height });

        const canvas = canvasRef.current;
        if (canvas) {
          const ctx = canvas.getContext("2d");
          if (ctx) {
            canvas.width = Math.floor(viewport.width * dpr);
            canvas.height = Math.floor(viewport.height * dpr);
            canvas.style.width = `${viewport.width}px`;
            canvas.style.height = `${viewport.height}px`;
            ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
            renderTask = page.render({ canvasContext: ctx, viewport });
            await renderTask.promise;
          }
        }

        if (cancelled) return;
        const textContainer = textLayerRef.current;
        if (textContainer) {
          textContainer.innerHTML = "";
          textContainer.style.setProperty("--scale-factor", String(scale));
          const textContent = await page.getTextContent();
          if (cancelled) return;
          const textLayer = new pdfjs.TextLayer({
            textContentSource: textContent,
            container: textContainer,
            viewport,
          });
          await textLayer.render();
        }
      } catch {
        // Ignore cancelled render errors
      }
    }

    render();
    return () => {
      cancelled = true;
      try {
        renderTask?.cancel();
      } catch {
        // ignore
      }
    };
  }, [pdfDoc, pageNumber, scale]);

  return (
    <div
      data-unit-index={pageNumber}
      data-unit-label={`Trang ${pageNumber}`}
      className="relative mx-auto my-4 shadow-md rounded-md overflow-hidden border transition-shadow"
      style={{
        width: dims ? `${dims.width}px` : "auto",
        minHeight: dims ? `${dims.height}px` : "600px",
        backgroundColor: "#ffffff",
        borderColor: isHighlightedPage ? "var(--accent)" : "var(--border-subtle)",
        boxShadow: isHighlightedPage ? "0 0 0 2px var(--accent)" : undefined,
      }}
    >
      <canvas ref={canvasRef} className="block" />
      <div ref={textLayerRef} className="pdf-text-layer" />

      <div className="absolute bottom-2 right-2 flex items-center gap-1.5 select-none">
        {onQuickNote && (
          <button
            type="button"
            onClick={() => onQuickNote(pageNumber)}
            className="inline-flex items-center gap-1 rounded-md px-2 py-0.5 text-[11px] font-medium cursor-pointer hover:opacity-90"
            style={{
              backgroundColor: "var(--accent)",
              color: "var(--accent-foreground)",
            }}
          >
            <StickyNote className="h-3 w-3" />
            <span>+ Ghi chú</span>
          </button>
        )}
        <div
          className="rounded-md px-2 py-0.5 text-[11px] font-medium pointer-events-none"
          style={{
            backgroundColor: "rgba(0,0,0,0.62)",
            color: "#ffffff",
          }}
        >
          Trang {pageNumber}
          {noteCount > 0 ? ` · ${noteCount} note` : ""}
          {highlightCount > 0 ? ` · ${highlightCount} hl` : ""}
        </div>
      </div>
    </div>
  );
});

export const PdfViewer = React.memo(function PdfViewer({
  documentId,
  totalUnits,
  currentUnit,
  highlights,
  noteCounts,
  navigationRequest,
  onUnitChange,
  onQuickNoteForUnit,
}: PdfViewerProps) {
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  const [pdfDoc, setPdfDoc] = useState<any>(null);
  const [numPages, setNumPages] = useState(totalUnits || 1);
  const [scale, setScale] = useState(1.15);
  const [pageInput, setPageInput] = useState(String(currentUnit || 1));
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [flashPage, setFlashPage] = useState<number | null>(null);
  const containerRef = useRef<HTMLDivElement | null>(null);
  const navLockUntilRef = useRef<number>(0);

  useEffect(() => {
    let cancelled = false;
    async function loadPdf() {
      setLoading(true);
      setError(null);
      try {
        const pdfjs = await loadPdfjs();
        const loadingTask = pdfjs.getDocument({
          url: `/api/documents/${documentId}/file`,
        });
        const doc = await loadingTask.promise;
        if (cancelled) return;
        setPdfDoc(doc);
        setNumPages(doc.numPages);
      } catch (err) {
        if (!cancelled) {
          setError(err instanceof Error ? err.message : "Failed to load PDF");
        }
      } finally {
        if (!cancelled) setLoading(false);
      }
    }
    loadPdf();
    return () => {
      cancelled = true;
    };
  }, [documentId]);

  const jumpToPage = useCallback(
    (page: number) => {
      const clamped = Math.max(1, Math.min(numPages, page));
      navLockUntilRef.current = Date.now() + 700;
      setPageInput(String(clamped));
      onUnitChange(clamped);
      setFlashPage(clamped);
      setTimeout(() => setFlashPage(null), 1400);
      requestAnimationFrame(() => {
        const el = containerRef.current?.querySelector(
          `[data-unit-index="${clamped}"]`
        );
        el?.scrollIntoView({ behavior: "smooth", block: "start" });
      });
    },
    [numPages, onUnitChange]
  );

  // Focused 5-page window so user can scroll naturally across adjacent pages with live page detection
  const startPage = Math.max(1, currentUnit - 2);
  const endPage = Math.min(numPages, currentUnit + 2);

  useScrollUnitTracker({
    containerRef,
    onUnitChange,
    lockUntilRef: navLockUntilRef,
    enabled: Boolean(pdfDoc),
    depsKey: `${startPage}-${endPage}`,
  });

  useEffect(() => {
    if (navigationRequest) {
      jumpToPage(navigationRequest.unitIndex);
    }
  }, [navigationRequest, jumpToPage]);

  useEffect(() => {
    setPageInput(String(currentUnit));
  }, [currentUnit]);

  const highlightCounts = useMemo(() => {
    const map = new Map<number, number>();
    for (const h of highlights) {
      map.set(h.unitIndex, (map.get(h.unitIndex) || 0) + 1);
    }
    return map;
  }, [highlights]);

  const visiblePages: number[] = [];
  for (let p = startPage; p <= endPage; p++) {
    visiblePages.push(p);
  }

  return (
    <div className="flex h-full flex-col">
      <div
        className="flex flex-wrap items-center justify-between gap-2 border-b px-3 py-1.5 text-xs shrink-0"
        style={{
          backgroundColor: "var(--bg-secondary)",
          borderColor: "var(--border-subtle)",
        }}
      >
        <div className="flex items-center gap-1.5">
          <button
            type="button"
            disabled={currentUnit <= 1}
            onClick={() => jumpToPage(currentUnit - 1)}
            className="rounded-md border p-1 cursor-pointer disabled:opacity-40"
            style={{
              backgroundColor: "var(--bg-elevated)",
              borderColor: "var(--border-subtle)",
            }}
          >
            <ChevronLeft className="h-3.5 w-3.5" />
          </button>
          <form
            onSubmit={(e) => {
              e.preventDefault();
              jumpToPage(parseInt(pageInput, 10) || 1);
            }}
            className="flex items-center gap-1"
          >
            <input
              value={pageInput}
              onChange={(e) => setPageInput(e.target.value)}
              className="w-12 rounded-md border px-1.5 py-0.5 text-center text-xs outline-none"
              style={{
                backgroundColor: "var(--bg-elevated)",
                borderColor: "var(--border-subtle)",
              }}
            />
            <span style={{ color: "var(--text-muted)" }}>/ {numPages}</span>
          </form>
          <button
            type="button"
            disabled={currentUnit >= numPages}
            onClick={() => jumpToPage(currentUnit + 1)}
            className="rounded-md border p-1 cursor-pointer disabled:opacity-40"
            style={{
              backgroundColor: "var(--bg-elevated)",
              borderColor: "var(--border-subtle)",
            }}
          >
            <ChevronRight className="h-3.5 w-3.5" />
          </button>
        </div>

        <div className="flex items-center gap-1.5">
          <button
            type="button"
            onClick={() => setScale((s) => Math.max(0.6, +(s - 0.15).toFixed(2)))}
            className="rounded-md border p-1 cursor-pointer"
            style={{
              backgroundColor: "var(--bg-elevated)",
              borderColor: "var(--border-subtle)",
            }}
          >
            <ZoomOut className="h-3.5 w-3.5" />
          </button>
          <span className="w-11 text-center font-mono">
            {Math.round(scale * 100)}%
          </span>
          <button
            type="button"
            onClick={() => setScale((s) => Math.min(2.5, +(s + 0.15).toFixed(2)))}
            className="rounded-md border p-1 cursor-pointer"
            style={{
              backgroundColor: "var(--bg-elevated)",
              borderColor: "var(--border-subtle)",
            }}
          >
            <ZoomIn className="h-3.5 w-3.5" />
          </button>
        </div>
      </div>

      <div
        ref={containerRef}
        className="flex-1 overflow-auto px-4 py-4"
        style={{ backgroundColor: "var(--bg-secondary)" }}
      >
        {loading ? (
          <div className="flex h-64 items-center justify-center">
            <Loader2
              className="h-6 w-6 animate-spin"
              style={{ color: "var(--accent)" }}
            />
          </div>
        ) : error ? (
          <div
            className="mx-auto max-w-md rounded-xl border p-5 text-center space-y-2"
            style={{
              backgroundColor: "var(--bg-elevated)",
              borderColor: "var(--danger)",
              color: "var(--danger)",
            }}
          >
            <AlertCircle className="mx-auto h-6 w-6" />
            <p className="text-sm">{error}</p>
          </div>
        ) : pdfDoc ? (
          <div>
            {startPage > 1 && (
              <div className="text-center mb-2">
                <button
                  type="button"
                  onClick={() => jumpToPage(Math.max(1, currentUnit - 2))}
                  className="rounded-lg border px-3 py-1 text-xs font-medium cursor-pointer"
                  style={{
                    backgroundColor: "var(--bg-elevated)",
                    borderColor: "var(--border-subtle)",
                  }}
                >
                  ↑ Trang trước (Trang {startPage - 1})
                </button>
              </div>
            )}

            {visiblePages.map((pageNum) => (
              <PdfPageCanvas
                key={pageNum}
                pdfDoc={pdfDoc}
                pageNumber={pageNum}
                scale={scale}
                isHighlightedPage={flashPage === pageNum}
                highlightCount={highlightCounts.get(pageNum) || 0}
                noteCount={noteCounts?.get(pageNum) || 0}
                onQuickNote={onQuickNoteForUnit}
              />
            ))}

            {endPage < numPages && (
              <div className="text-center mt-2 mb-6">
                <button
                  type="button"
                  onClick={() => jumpToPage(Math.min(numPages, currentUnit + 2))}
                  className="rounded-lg border px-3 py-1 text-xs font-medium cursor-pointer"
                  style={{
                    backgroundColor: "var(--bg-elevated)",
                    borderColor: "var(--border-subtle)",
                  }}
                >
                  ↓ Trang tiếp theo (Trang {endPage + 1})
                </button>
              </div>
            )}
          </div>
        ) : null}
      </div>
    </div>
  );
});
