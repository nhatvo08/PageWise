"use client";

import React, { useEffect, useMemo, useRef, useState } from "react";
import {
  findTextRangesInContainer,
  parseHighlightLocator,
  rangesToNormalizedRects,
} from "./highlight-locator";
import type { ResolvedPdfHighlight, SearchMatchRect } from "./PdfHighlightLayer";
import type { HighlightItem, NormalizedRect } from "./types";
import type { AreaHighlightCapture, DragBox, PdfDragMode } from "./pdf-page-render";

export function usePdfPageOverlays(params: {
  pageHighlights: HighlightItem[];
  passageSnippet?: string | null;
  passageNonce?: number | null;
  searchQuery?: string;
  activeSearchIndex: number;
  textLayerEpoch: number;
  textLayerRef: React.RefObject<HTMLDivElement | null>;
  pageWrapRef: React.RefObject<HTMLDivElement | null>;
}) {
  const {
    pageHighlights,
    passageSnippet,
    passageNonce,
    searchQuery,
    activeSearchIndex,
    textLayerEpoch,
    textLayerRef,
    pageWrapRef,
  } = params;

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
    const textEl = textLayerRef.current;
    const pageEl = pageWrapRef.current;
    if (!textEl || !pageEl || textLayerEpoch === 0) return;

    if (pageHighlights.length === 0) {
      setLegacyRectsMap((prev) => (prev.size === 0 ? prev : new Map()));
      return;
    }

    const nextLegacy = new Map<string, NormalizedRect[]>();
    for (const hl of pageHighlights) {
      const parsed = parseHighlightLocator(hl.locatorJson);
      if (parsed?.rects && parsed.rects.length > 0) continue;
      const needle = parsed?.quote?.exact || hl.selectedText;
      if (!needle || needle.length < 3) continue;
      const ranges = findTextRangesInContainer(textEl, needle, 1);
      if (ranges.length > 0) {
        const rects = rangesToNormalizedRects(ranges, pageEl);
        if (rects.length > 0) nextLegacy.set(hl.id, rects);
      }
    }
    setLegacyRectsMap((prev) =>
      prev.size === 0 && nextLegacy.size === 0 ? prev : nextLegacy
    );
  }, [pageHighlights, textLayerEpoch, textLayerRef, pageWrapRef]);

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

    setPassageFlashRects(rangesToNormalizedRects(ranges, pageEl));
    requestAnimationFrame(() => {
      const flashNode = pageEl.querySelector('[data-citation-flash="true"]');
      flashNode?.scrollIntoView({ behavior: "smooth", block: "center" });
    });

    const timer = window.setTimeout(() => setPassageFlashRects([]), 3200);
    return () => window.clearTimeout(timer);
  }, [passageSnippet, passageNonce, textLayerEpoch, textLayerRef, pageWrapRef]);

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
      for (const r of rects) tagged.push({ ...r, matchIndex });
    });
    setSearchMatchRects(tagged);

    if (activeSearchIndex >= 0 && ranges.length > 0) {
      requestAnimationFrame(() => {
        const activeNode = pageEl.querySelector('[data-search-active="true"]');
        activeNode?.scrollIntoView({ behavior: "smooth", block: "center" });
      });
    }
  }, [searchQuery, activeSearchIndex, textLayerEpoch, textLayerRef, pageWrapRef]);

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

  return { resolvedHighlights, passageFlashRects, searchMatchRects };
}

function buildAreaHighlightCapture(params: {
  box: DragBox;
  cssRect: DOMRect;
  textEl: HTMLDivElement | null;
  pageNumber: number;
  unitLabel: string;
  locale: "vi" | "en";
}): AreaHighlightCapture {
  const { box, cssRect, textEl, pageNumber, unitLabel, locale } = params;
  const normalizedRect: NormalizedRect = {
    x: Math.max(0, Math.min(1, box.x / cssRect.width)),
    y: Math.max(0, Math.min(1, box.y / cssRect.height)),
    w: Math.max(0.01, Math.min(1, box.w / cssRect.width)),
    h: Math.max(0.01, Math.min(1, box.h / cssRect.height)),
  };

  let extracted = "";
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

  return {
    unitIndex: pageNumber,
    unitLabel,
    selectedText:
      extracted ||
      (locale === "vi"
        ? `[Vùng chọn · Trang ${pageNumber}]`
        : `[Area Highlight · Page ${pageNumber}]`),
    normalizedRect,
  };
}

function captureSnipImageDataUrl(
  canvas: HTMLCanvasElement,
  box: DragBox,
  cssRect: DOMRect
): string | null {
  const scaleX = canvas.width / cssRect.width;
  const scaleY = canvas.height / cssRect.height;
  const sx = Math.max(0, Math.floor(box.x * scaleX));
  const sy = Math.max(0, Math.floor(box.y * scaleY));
  const sw = Math.min(canvas.width - sx, Math.ceil(box.w * scaleX));
  const sh = Math.min(canvas.height - sy, Math.ceil(box.h * scaleY));
  if (sw < 12 || sh < 12) return null;

  const downscale = Math.min(1, 1600 / Math.max(sw, sh));
  const outCanvas = document.createElement("canvas");
  outCanvas.width = Math.max(1, Math.round(sw * downscale));
  outCanvas.height = Math.max(1, Math.round(sh * downscale));
  const ctx = outCanvas.getContext("2d");
  if (!ctx) return null;
  ctx.fillStyle = "#ffffff";
  ctx.fillRect(0, 0, outCanvas.width, outCanvas.height);
  ctx.drawImage(canvas, sx, sy, sw, sh, 0, 0, outCanvas.width, outCanvas.height);
  return outCanvas.toDataURL("image/jpeg", 0.88);
}

export function usePdfDragSelection(params: {
  dragMode: PdfDragMode;
  pageNumber: number;
  locale: "vi" | "en";
  canvasRef: React.RefObject<HTMLCanvasElement | null>;
  textLayerRef: React.RefObject<HTMLDivElement | null>;
  onSnipCapture?: (payload: {
    imageDataUrl: string;
    unitIndex: number;
    unitLabel: string;
  }) => void;
  onAreaHighlightCapture?: (payload: AreaHighlightCapture) => void;
}) {
  const {
    dragMode,
    pageNumber,
    locale,
    canvasRef,
    textLayerRef,
    onSnipCapture,
    onAreaHighlightCapture,
  } = params;
  const dragStartRef = useRef<{ x: number; y: number } | null>(null);
  const dragBoxRef = useRef<DragBox | null>(null);
  const [dragBox, setDragBox] = useState<DragBox | null>(null);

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

    const unitLabel = locale === "vi" ? `Trang ${pageNumber}` : `Page ${pageNumber}`;

    if (dragMode === "area_highlight" && onAreaHighlightCapture) {
      onAreaHighlightCapture(
        buildAreaHighlightCapture({
          box,
          cssRect,
          textEl: textLayerRef.current,
          pageNumber,
          unitLabel,
          locale,
        })
      );
      return;
    }

    if (dragMode === "vision" && onSnipCapture) {
      const imageDataUrl = captureSnipImageDataUrl(canvas, box, cssRect);
      if (imageDataUrl) onSnipCapture({ imageDataUrl, unitIndex: pageNumber, unitLabel });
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

  return {
    dragBox,
    handleDragPointerDown,
    handleDragPointerMove,
    handleDragPointerUp,
    handleDragPointerCancel,
  };
}
