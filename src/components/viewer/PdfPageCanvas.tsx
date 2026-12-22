"use client";

import { usePreferences } from "@/features/settings";
import React, { useEffect, useMemo, useRef, useState } from "react";
import { StickyNote } from "lucide-react";
import type { VisionCaptureRequest } from "@/features/vision";
import type {
  PdfDocumentLike,
  PdfPageLike,
  PdfRenderTaskLike,
  PdfTextLayerLike,
} from "./pdf-types";
import {
  findTextRangesInContainer,
  parseHighlightLocator,
  rangesToNormalizedRects,
} from "./highlight-locator";
import {
  PdfHighlightLayer,
  type ResolvedPdfHighlight,
  type SearchMatchRect,
} from "./PdfHighlightLayer";
import type { HighlightAnchorRect } from "./HighlightPopover";
import type { HighlightItem, NormalizedRect } from "./types";

// Cache pdfjs-dist dynamic import once per browser session
type PdfjsModule = typeof import("pdfjs-dist");
let pdfjsCachedPromise: Promise<PdfjsModule> | null = null;
export function loadPdfjs() {
  if (!pdfjsCachedPromise) {
    pdfjsCachedPromise = import("pdfjs-dist")
      .then((mod) => {
        mod.GlobalWorkerOptions.workerSrc = "/pdf.worker.min.mjs";
        return mod;
      })
      .catch((err) => {
        pdfjsCachedPromise = null;
        throw err;
      });
  }
  return pdfjsCachedPromise;
}

/**
 * Renders any PDF page offscreen to a bounded JPEG data URL for on-demand Vision LLM OCR.
 */
export async function renderPdfPageToJpegDataUrl(
  pdfDoc: PdfDocumentLike,
  pageNumber: number,
  maxEdge = 1800
): Promise<string> {
  const page = await pdfDoc.getPage(pageNumber);
  try {
    const baseViewport = page.getViewport({ scale: 1 });
    const longest = Math.max(baseViewport.width, baseViewport.height, 1);
    const scale = Math.min(2.2, Math.max(1.2, maxEdge / longest));
    const viewport = page.getViewport({ scale });

    const canvas = document.createElement("canvas");
    canvas.width = Math.max(1, Math.floor(viewport.width));
    canvas.height = Math.max(1, Math.floor(viewport.height));
    const ctx = canvas.getContext("2d");
    if (!ctx) throw new Error("Canvas 2D context unavailable");

    ctx.fillStyle = "#ffffff";
    ctx.fillRect(0, 0, canvas.width, canvas.height);
    const renderTask = page.render({ canvasContext: ctx, canvas, viewport });
    await renderTask.promise;

    return canvas.toDataURL("image/jpeg", 0.85);
  } finally {
    if (typeof page.cleanup === "function") {
      page.cleanup();
    }
  }
}

export type PdfDragMode = "none" | "vision" | "area_highlight";

export interface AreaHighlightCapture {
  unitIndex: number;
  unitLabel: string;
  selectedText: string;
  normalizedRect: NormalizedRect;
}

interface PdfPageCanvasProps {
  pdfDoc: PdfDocumentLike;
  pageNumber: number;
  scale: number;
  estimatedHeight: number;
  isHighlightedPage: boolean;
  pageHighlights: HighlightItem[];
  activeHighlightId?: string | null;
  passageSnippet?: string | null;
  passageNonce?: number | null;
  searchQuery?: string;
  activeSearchIndex?: number;
  noteCount: number;
  dragMode: PdfDragMode;
  locale: "vi" | "en";
  onMeasureHeight?: (pageNumber: number, height: number) => void;
  onQuickNote?: (unitIndex: number) => void;
  onSnipCapture?: (capture: VisionCaptureRequest) => void;
  onAreaHighlightCapture?: (capture: AreaHighlightCapture) => void;
  onInspectHighlight?: (item: HighlightItem, rect: HighlightAnchorRect) => void;
}

interface DragBox {
  x: number;
  y: number;
  w: number;
  h: number;
}

export const PdfPageCanvas = React.memo(function PdfPageCanvas({
  pdfDoc,
  pageNumber,
  scale,
  estimatedHeight,
  isHighlightedPage,
  pageHighlights,
  activeHighlightId,
  passageSnippet,
  passageNonce,
  searchQuery,
  activeSearchIndex = -1,
  noteCount,
  dragMode,
  locale,
  onMeasureHeight,
  onQuickNote,
  onSnipCapture,
  onAreaHighlightCapture,
  onInspectHighlight,
}: PdfPageCanvasProps) {
  const pageWrapRef = useRef<HTMLDivElement | null>(null);
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const textLayerRef = useRef<HTMLDivElement | null>(null);
  const dragStartRef = useRef<{ x: number; y: number } | null>(null);
  const dragBoxRef = useRef<DragBox | null>(null);

  const { readerShowPageNumbers } = usePreferences().knowledgeWorkspaceSettings;
  const [dims, setDims] = useState<{ width: number; height: number } | null>(
    null
  );
  const [dragBox, setDragBox] = useState<DragBox | null>(null);
  const [textLayerEpoch, setTextLayerEpoch] = useState(0);
  const [legacyRectsMap, setLegacyRectsMap] = useState<
    Map<string, NormalizedRect[]>
  >(() => new Map());
  const [passageFlashRects, setPassageFlashRects] = useState<NormalizedRect[]>(
    []
  );
  const [searchMatchRects, setSearchMatchRects] = useState<SearchMatchRect[]>(
    []
  );

  useEffect(() => {
    let cancelled = false;
    let page: PdfPageLike | null = null;
    let renderTask: PdfRenderTaskLike | null = null;
    let textLayer: PdfTextLayerLike | null = null;

    async function render() {
      try {
        const pdfjs = await loadPdfjs();
        page = await pdfDoc.getPage(pageNumber);
        if (cancelled) {
          try {
            page?.cleanup?.();
          } catch {
            // ignore
          }
          return;
        }

        const dpr = Math.min(window.devicePixelRatio || 1, 1.5);
        const viewport = page.getViewport({ scale });
        setDims({ width: viewport.width, height: viewport.height });
        onMeasureHeight?.(pageNumber, Math.round(viewport.height));

        const canvas = canvasRef.current;
        if (canvas) {
          const ctx = canvas.getContext("2d");
          if (ctx) {
            canvas.width = Math.floor(viewport.width * dpr);
            canvas.height = Math.floor(viewport.height * dpr);
            canvas.style.width = `${viewport.width}px`;
            canvas.style.height = `${viewport.height}px`;
            ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
            renderTask = page.render({ canvasContext: ctx, canvas, viewport });
            await renderTask.promise;
          }
        }

        if (cancelled) return;
        const textContainer = textLayerRef.current;
        if (textContainer) {
          textContainer.innerHTML = "";
          textContainer.style.setProperty("--scale-factor", String(scale));
          textContainer.style.setProperty("--total-scale-factor", String(scale));
          textContainer.style.setProperty("--scale-round-x", "1px");
          textContainer.style.setProperty("--scale-round-y", "1px");
          const textContent = await page.getTextContent();
          if (cancelled) return;
          textLayer = new pdfjs.TextLayer({
            textContentSource: textContent,
            container: textContainer,
            viewport,
          });
          await textLayer.render();
          if (!cancelled) {
            setTextLayerEpoch((v) => v + 1);
          }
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
      try {
        textLayer?.cancel();
      } catch {
        // ignore
      }
      try {
        page?.cleanup?.();
      } catch {
        // ignore
      }
    };
  }, [pdfDoc, pageNumber, scale, onMeasureHeight]);

  // Re-anchor legacy highlights lacking stored rects via text quote search once textLayer is ready
  useEffect(() => {
    const textEl = textLayerRef.current;
    const pageEl = pageWrapRef.current;
    if (!textEl || !pageEl || textLayerEpoch === 0) return;

    const nextLegacy = new Map<string, NormalizedRect[]>();
    for (const hl of pageHighlights) {
      const parsed = parseHighlightLocator(hl.locatorJson);
      if (parsed?.rects && parsed.rects.length > 0) continue;
      const needle = parsed?.quote?.exact || hl.selectedText;
      if (!needle || needle.length < 3) continue;
      const ranges = findTextRangesInContainer(textEl, needle, 1);
      if (ranges.length > 0) {
        const rects = rangesToNormalizedRects(ranges, pageEl);
        if (rects.length > 0) {
          nextLegacy.set(hl.id, rects);
        }
      }
    }
    setLegacyRectsMap(nextLegacy);
  }, [pageHighlights, textLayerEpoch]);

  // Compute citation passage flash overlay and scroll directly to matched passage
  useEffect(() => {
    if (!passageSnippet) {
      setPassageFlashRects([]);
      return;
    }
    const textEl = textLayerRef.current;
    const pageEl = pageWrapRef.current;
    if (!textEl || !pageEl || textLayerEpoch === 0) return;

    const ranges = findTextRangesInContainer(textEl, passageSnippet, 2);
    if (ranges.length === 0) {
      setPassageFlashRects([]);
      return;
    }

    const rects = rangesToNormalizedRects(ranges, pageEl);
    setPassageFlashRects(rects);

    requestAnimationFrame(() => {
      const flashNode = pageEl.querySelector('[data-citation-flash="true"]');
      flashNode?.scrollIntoView({ behavior: "smooth", block: "center" });
    });

    const timer = window.setTimeout(() => {
      setPassageFlashRects([]);
    }, 3200);
    return () => window.clearTimeout(timer);
  }, [passageSnippet, passageNonce, textLayerEpoch]);

  // Compute in-PDF search match rects on this page and scroll directly to active match
  useEffect(() => {
    const q = (searchQuery || "").trim();
    if (q.length < 2) {
      setSearchMatchRects([]);
      return;
    }
    const textEl = textLayerRef.current;
    const pageEl = pageWrapRef.current;
    if (!textEl || !pageEl || textLayerEpoch === 0) return;

    const ranges = findTextRangesInContainer(textEl, q, 60);
    const tagged: SearchMatchRect[] = [];
    ranges.forEach((range, matchIndex) => {
      const rects = rangesToNormalizedRects([range], pageEl);
      for (const r of rects) {
        tagged.push({ ...r, matchIndex });
      }
    });
    setSearchMatchRects(tagged);

    if (activeSearchIndex >= 0 && ranges.length > 0) {
      requestAnimationFrame(() => {
        const activeNode = pageEl.querySelector('[data-search-active="true"]');
        activeNode?.scrollIntoView({ behavior: "smooth", block: "center" });
      });
    }
  }, [searchQuery, activeSearchIndex, textLayerEpoch]);

  const resolvedHighlights: ResolvedPdfHighlight[] = useMemo(() => {
    const list: ResolvedPdfHighlight[] = [];
    for (const item of pageHighlights) {
      const parsed = parseHighlightLocator(item.locatorJson);
      if (parsed?.rects && parsed.rects.length > 0) {
        list.push({ item, kind: parsed.kind, rects: parsed.rects });
      } else {
        const fallbackRects = legacyRectsMap.get(item.id);
        if (fallbackRects && fallbackRects.length > 0) {
          list.push({ item, kind: "text", rects: fallbackRects });
        }
      }
    }
    return list;
  }, [pageHighlights, legacyRectsMap]);

  const handleDragPointerDown = (e: React.PointerEvent<HTMLDivElement>) => {
    if (dragMode === "none") return;
    e.preventDefault();
    e.stopPropagation();
    const rect = e.currentTarget.getBoundingClientRect();
    const x = Math.max(0, Math.min(rect.width, e.clientX - rect.left));
    const y = Math.max(0, Math.min(rect.height, e.clientY - rect.top));
    dragStartRef.current = { x, y };
    const initialBox = { x, y, w: 0, h: 0 };
    dragBoxRef.current = initialBox;
    setDragBox(initialBox);
    e.currentTarget.setPointerCapture(e.pointerId);
  };

  const handleDragPointerMove = (e: React.PointerEvent<HTMLDivElement>) => {
    if (dragMode === "none" || !dragStartRef.current) return;
    const rect = e.currentTarget.getBoundingClientRect();
    const curX = Math.max(0, Math.min(rect.width, e.clientX - rect.left));
    const curY = Math.max(0, Math.min(rect.height, e.clientY - rect.top));
    const start = dragStartRef.current;
    const nextBox = {
      x: Math.min(start.x, curX),
      y: Math.min(start.y, curY),
      w: Math.abs(curX - start.x),
      h: Math.abs(curY - start.y),
    };
    dragBoxRef.current = nextBox;
    setDragBox(nextBox);
  };

  const handleDragPointerUp = (e: React.PointerEvent<HTMLDivElement>) => {
    if (dragMode === "none" || !dragStartRef.current) return;
    const box = dragBoxRef.current;
    dragStartRef.current = null;
    dragBoxRef.current = null;
    setDragBox(null);
    if (e.currentTarget.hasPointerCapture(e.pointerId)) {
      e.currentTarget.releasePointerCapture(e.pointerId);
    }

    const canvas = canvasRef.current;
    if (!canvas || !box || box.w < 16 || box.h < 16) return;
    const cssRect = canvas.getBoundingClientRect();
    if (cssRect.width <= 0 || cssRect.height <= 0) return;

    const unitLabel =
      locale === "vi" ? `Trang ${pageNumber}` : `Page ${pageNumber}`;

    if (dragMode === "area_highlight" && onAreaHighlightCapture) {
      const normalizedRect: NormalizedRect = {
        x: Math.max(0, Math.min(1, box.x / cssRect.width)),
        y: Math.max(0, Math.min(1, box.y / cssRect.height)),
        w: Math.max(0.01, Math.min(1, box.w / cssRect.width)),
        h: Math.max(0.01, Math.min(1, box.h / cssRect.height)),
      };

      // Extract any intersecting text spans inside the dragged region for searchability
      let extracted = "";
      const textEl = textLayerRef.current;
      if (textEl) {
        const boxLeft = cssRect.left + box.x;
        const boxRight = boxLeft + box.w;
        const boxTop = cssRect.top + box.y;
        const boxBottom = boxTop + box.h;
        const parts: string[] = [];
        textEl.querySelectorAll("span").forEach((span) => {
          const r = span.getBoundingClientRect();
          if (r.width === 0 || r.height === 0) return;
          const overlaps =
            r.right >= boxLeft &&
            r.left <= boxRight &&
            r.bottom >= boxTop &&
            r.top <= boxBottom;
          if (overlaps && span.textContent?.trim()) {
            parts.push(span.textContent.trim());
          }
        });
        extracted = parts.join(" ").replace(/\s+/g, " ").trim().slice(0, 600);
      }

      onAreaHighlightCapture({
        unitIndex: pageNumber,
        unitLabel,
        selectedText:
          extracted ||
          (locale === "vi"
            ? `[Vùng chọn · Trang ${pageNumber}]`
            : `[Area Highlight · Page ${pageNumber}]`),
        normalizedRect,
      });
      return;
    }

    if (dragMode === "vision" && onSnipCapture) {
      const scaleX = canvas.width / cssRect.width;
      const scaleY = canvas.height / cssRect.height;
      const sx = Math.max(0, Math.floor(box.x * scaleX));
      const sy = Math.max(0, Math.floor(box.y * scaleY));
      const sw = Math.min(canvas.width - sx, Math.ceil(box.w * scaleX));
      const sh = Math.min(canvas.height - sy, Math.ceil(box.h * scaleY));
      if (sw < 12 || sh < 12) return;

      const maxEdge = 1600;
      const downscale = Math.min(1, maxEdge / Math.max(sw, sh));
      const outCanvas = document.createElement("canvas");
      outCanvas.width = Math.max(1, Math.round(sw * downscale));
      outCanvas.height = Math.max(1, Math.round(sh * downscale));
      const ctx = outCanvas.getContext("2d");
      if (!ctx) return;
      ctx.fillStyle = "#ffffff";
      ctx.fillRect(0, 0, outCanvas.width, outCanvas.height);
      ctx.drawImage(
        canvas,
        sx,
        sy,
        sw,
        sh,
        0,
        0,
        outCanvas.width,
        outCanvas.height
      );

      const imageDataUrl = outCanvas.toDataURL("image/jpeg", 0.88);
      onSnipCapture({
        imageDataUrl,
        unitIndex: pageNumber,
        unitLabel,
      });
    }
  };

  const handleDragPointerCancel = (e: React.PointerEvent<HTMLDivElement>) => {
    dragStartRef.current = null;
    dragBoxRef.current = null;
    setDragBox(null);
    if (e.currentTarget.hasPointerCapture(e.pointerId)) {
      e.currentTarget.releasePointerCapture(e.pointerId);
    }
  };

  const isDraggingOverlay = dragMode !== "none";

  return (
    <div
      ref={pageWrapRef}
      data-unit-index={pageNumber}
      data-unit-label={
        locale === "vi" ? `Trang ${pageNumber}` : `Page ${pageNumber}`
      }
      className="relative mx-auto shadow-md rounded-md overflow-hidden border transition-shadow"
      style={{
        width: dims ? `${dims.width}px` : "auto",
        minHeight: dims ? `${dims.height}px` : `${estimatedHeight}px`,
        backgroundColor: "#ffffff",
        borderColor: isHighlightedPage
          ? "var(--accent)"
          : "var(--border-subtle)",
        boxShadow: isHighlightedPage ? "0 0 0 2px var(--accent)" : undefined,
      }}
    >
      <canvas ref={canvasRef} className="block" />
      <PdfHighlightLayer
        highlights={resolvedHighlights}
        activeHighlightId={activeHighlightId}
        passageFlashRects={passageFlashRects}
        passageFlashNonce={passageNonce}
        searchMatchRects={searchMatchRects}
        activeSearchMatchIndex={activeSearchIndex}
        onInspectHighlight={onInspectHighlight}
      />
      <div
        ref={textLayerRef}
        className="pdf-text-layer"
        style={{ pointerEvents: isDraggingOverlay ? "none" : "auto" }}
      />

      {isDraggingOverlay && (
        <div
          onPointerDown={handleDragPointerDown}
          onPointerMove={handleDragPointerMove}
          onPointerUp={handleDragPointerUp}
          onPointerCancel={handleDragPointerCancel}
          className="absolute inset-0 z-20 cursor-crosshair select-none touch-none"
          style={{ backgroundColor: "rgba(15, 23, 42, 0.06)" }}
        >
          {dragBox && dragBox.w > 2 && dragBox.h > 2 && (
            <div
              className="absolute border-2 rounded-xs pointer-events-none"
              style={{
                left: `${dragBox.x}px`,
                top: `${dragBox.y}px`,
                width: `${dragBox.w}px`,
                height: `${dragBox.h}px`,
                borderColor:
                  dragMode === "area_highlight"
                    ? "rgba(202, 138, 4, 0.95)"
                    : "var(--accent)",
                backgroundColor:
                  dragMode === "area_highlight"
                    ? "rgba(250, 204, 21, 0.24)"
                    : "rgba(37, 99, 235, 0.16)",
              }}
            />
          )}
        </div>
      )}

      <div className="absolute bottom-2 right-2 z-20 flex items-center gap-1.5 select-none">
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
            <span>{locale === "vi" ? "+ Ghi chú" : "+ Note"}</span>
          </button>
        )}
        <div hidden={!readerShowPageNumbers}
          className="rounded-md px-2 py-0.5 text-[11px] font-medium pointer-events-none"
          style={{
            backgroundColor: "rgba(0,0,0,0.62)",
            color: "#ffffff",
          }}
        >
          {locale === "vi" ? `Trang ${pageNumber}` : `Page ${pageNumber}`}
          {noteCount > 0 ? ` · ${noteCount} note` : ""}
          {pageHighlights.length > 0 ? ` · ${pageHighlights.length} hl` : ""}
        </div>
      </div>
    </div>
  );
});
