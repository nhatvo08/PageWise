"use client";

import React, { useEffect, useLayoutEffect, useRef, useState, useCallback, useMemo } from "react";
import { useApp } from "@/components/providers/AppProvider";
import { clampPdfScale, loadPdfScale, savePdfScale } from "@/shared/reader-prefs";
import { type VisionCaptureRequest } from "@/features/vision";
import type { PdfDocumentLike } from "./pdf-types";
import { useScrollUnitTracker } from "./useScrollUnitTracker";
import { computePageOffsetTop, computeVirtualPageWindow, DEFAULT_PAGE_GAP_PX } from "./pdf-virtual-layout";
import { renderPdfPageToJpegDataUrl, type PdfDragMode } from "./PdfPageCanvas";
import { PdfOcrBanner } from "./PdfOcrBanner";
import type { ActiveExactMatch } from "./DocumentFindBar";
import type { HighlightAnchorRect } from "./HighlightPopover";
import type { HighlightColor, HighlightItem, NavigationRequest, TextSelectionInfo } from "./types";
import { usePdfLoading } from "./usePdfLoading";
import { usePageOcr } from "./usePageOcr";
import { PdfToolbar } from "./PdfToolbar";
import { PdfPages } from "./PdfPages";

interface PdfViewerProps {
  documentId: string;
  totalUnits: number;
  currentUnit: number;
  highlights: HighlightItem[];
  activeHighlightId?: string | null;
  searchQuery?: string;
  activeSearchTarget?: ActiveExactMatch | null;
  noteCounts?: Map<number, number>;
  scannedPages?: number[];
  navigationRequest: NavigationRequest | null;
  onUnitChange: (unitIndex: number) => void;
  onQuickNoteForUnit?: (unitIndex: number) => void;
  onAnalyzeImage?: (capture: VisionCaptureRequest) => void;
  onCreateHighlight?: (
    selection: TextSelectionInfo,
    color: HighlightColor,
    openNote: boolean
  ) => void;
  onInspectHighlight?: (item: HighlightItem, rect: HighlightAnchorRect) => void;
  onRegisterPageCapture?: (fn: (() => Promise<string | null>) | null) => void;
}

export const PdfViewer = React.memo(function PdfViewer({
  documentId,
  totalUnits,
  currentUnit,
  highlights,
  activeHighlightId: externalActiveHighlightId,
  searchQuery = "",
  activeSearchTarget = null,
  noteCounts,
  scannedPages: initialScannedPages = [],
  navigationRequest,
  onUnitChange,
  onQuickNoteForUnit,
  onAnalyzeImage,
  onCreateHighlight,
  onInspectHighlight,
  onRegisterPageCapture,
}: PdfViewerProps) {
  const { locale, t } = useApp();
  const [pdfDoc, setPdfDoc] = useState<PdfDocumentLike | null>(null);
  const [numPages, setNumPages] = useState(totalUnits || 1);
  const [scale, setScale] = useState(() => loadPdfScale(documentId));
  const [pageInput, setPageInput] = useState(String(currentUnit || 1));
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [flashPage, setFlashPage] = useState<number | null>(null);
  const [dragMode, setDragMode] = useState<PdfDragMode>("none");
  const [passageTarget, setPassageTarget] = useState<{
    unitIndex: number;
    snippet: string;
    nonce: number;
  } | null>(null);
  const [flashHighlightId, setFlashHighlightId] = useState<string | null>(null);

  // Virtualized scroll metrics
  const containerRef = useRef<HTMLDivElement | null>(null);
  const navLockUntilRef = useRef<number>(0);
  const measuredHeightsRef = useRef<Map<number, number>>(new Map());
  const basePageHeightRef = useRef<number>(780);
  const scaleRef = useRef<number>(scale);
  scaleRef.current = scale;
  const prevScaleRef = useRef<number>(scale);
  const pendingZoomScrollRef = useRef<number | null>(null);
  const documentIdRef = useRef<string>(documentId);
  documentIdRef.current = documentId;
  const lastScaleDocIdRef = useRef<string>(documentId);
  const isMountedRef = useRef<boolean>(true);
  const [defaultPageHeight, setDefaultPageHeight] = useState(860);
  const defaultPageHeightRef = useRef(defaultPageHeight);
  defaultPageHeightRef.current = defaultPageHeight;
  const numPagesRef = useRef(numPages);
  numPagesRef.current = numPages;
  const scrollTopRef = useRef(0);
  const viewportHeightRef = useRef(760);
  const [layoutTick, setLayoutTick] = useState(0);
  const [virtualWindow, setVirtualWindow] = useState(() =>
    computeVirtualPageWindow({
      numPages: totalUnits || 1,
      scrollTop: 0,
      viewportHeight: 760,
      measuredHeights: measuredHeightsRef.current,
      defaultHeight: 860,
      overscanPages: 2,
    })
  );

  const syncVirtualWindow = useCallback(
    (nextScrollTop?: number, nextViewportHeight?: number) => {
      if (nextScrollTop !== undefined) scrollTopRef.current = nextScrollTop;
      if (nextViewportHeight !== undefined) viewportHeightRef.current = nextViewportHeight;
      const next = computeVirtualPageWindow({
        numPages: numPagesRef.current,
        scrollTop: scrollTopRef.current,
        viewportHeight: viewportHeightRef.current,
        measuredHeights: measuredHeightsRef.current,
        defaultHeight: defaultPageHeightRef.current,
        overscanPages: 2,
      });
      setVirtualWindow((prev) =>
        prev.startPage === next.startPage &&
        prev.endPage === next.endPage &&
        prev.topSpacerPx === next.topSpacerPx &&
        prev.bottomSpacerPx === next.bottomSpacerPx &&
        prev.totalHeightPx === next.totalHeightPx
          ? prev
          : next
      );
    },
    []
  );

  // On-demand Vision OCR state
  const [scannedPages, setScannedPages] =
    useState<number[]>(initialScannedPages);
  const [ocrRunning, setOcrRunning] = useState(false);
  const [ocrProgress, setOcrProgress] = useState<{
    current: number;
    total: number;
    page: number;
  } | null>(null);
  const [ocrStatusMsg, setOcrStatusMsg] = useState<{
    ok: boolean;
    text: string;
  } | null>(null);
  const ocrCancelRef = useRef(false);

  useEffect(() => {
    isMountedRef.current = true;
    return () => {
      isMountedRef.current = false;
    };
  }, []);

  useEffect(() => {
    setOcrStatusMsg(null);
    setOcrProgress(null);
    setOcrRunning(false);
    if (lastScaleDocIdRef.current !== documentId) {
      lastScaleDocIdRef.current = documentId;
      setScale(loadPdfScale(documentId));
    }
    return () => {
      ocrCancelRef.current = true;
    };
  }, [documentId]);

  const handleAdjustScale = useCallback((delta: number) => {
    setScale((prev) => {
      const next = clampPdfScale(prev + delta);
      savePdfScale(documentIdRef.current, next);
      return next;
    });
  }, []);

  useEffect(() => {
    setScannedPages(initialScannedPages);
  }, [initialScannedPages]);

  // Clear measured heights when zoom scale changes & preserve approximate vertical scroll ratio
  useLayoutEffect(() => {
    if (prevScaleRef.current === scale) return;
    prevScaleRef.current = scale;

    const el = containerRef.current;
    let scrollRatio = 0;
    if (el && numPages > 0) {
      const oldTotal = Math.max(
        1,
        computePageOffsetTop(
          numPages + 1,
          measuredHeightsRef.current,
          defaultPageHeightRef.current
        ) - DEFAULT_PAGE_GAP_PX
      );
      scrollRatio = Math.max(0, Math.min(1, el.scrollTop / oldTotal));
    }

    measuredHeightsRef.current.clear();
    const nextDefaultHeight = Math.max(
      200,
      Math.round(basePageHeightRef.current * scale)
    );
    defaultPageHeightRef.current = nextDefaultHeight;
    setDefaultPageHeight(nextDefaultHeight);
    setLayoutTick((v) => v + 1);

    if (el && numPages > 0) {
      const newTotal =
        numPages * nextDefaultHeight +
        Math.max(0, numPages - 1) * DEFAULT_PAGE_GAP_PX;
      const nextScrollTop = Math.max(0, Math.round(scrollRatio * newTotal));
      navLockUntilRef.current = Date.now() + 450;
      pendingZoomScrollRef.current = nextScrollTop;
      syncVirtualWindow(nextScrollTop);
    }
  }, [scale, numPages, syncVirtualWindow]);

  // Keyboard shortcut: Esc to cancel dragMode
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape" && dragMode !== "none") {
        setDragMode("none");
      }
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [dragMode]);

  // Register live current-page JPEG snapshot provider for Chat Visual Page Awareness
  useEffect(() => {
    if (!onRegisterPageCapture) return;
    if (!pdfDoc) {
      onRegisterPageCapture(null);
      return;
    }
    onRegisterPageCapture(async () => {
      try {
        const pageNum = Math.max(1, Math.min(numPages, currentUnit || 1));
        return await renderPdfPageToJpegDataUrl(pdfDoc, pageNum, 1400);
      } catch {
        return null;
      }
    });
    return () => onRegisterPageCapture(null);
  }, [pdfDoc, numPages, currentUnit, onRegisterPageCapture]);

  // Load PDF binary via pdfjs-dist
  usePdfLoading({
    setLoading, setError, documentId, scaleRef, basePageHeightRef, defaultPageHeightRef,
    setDefaultPageHeight, setNumPages, setPdfDoc, containerRef,
    onScrollMetrics: syncVirtualWindow, pdfDoc,
  });

  const handleMeasureHeight = useCallback(
    (pageNumber: number, height: number) => {
      const prev = measuredHeightsRef.current.get(pageNumber);
      if (prev === undefined || Math.abs(prev - height) >= 4) {
        measuredHeightsRef.current.set(pageNumber, height);
        setLayoutTick((v) => v + 1);
      }
    },
    []
  );

  const jumpToPage = useCallback(
    (page: number, opts?: { snippet?: string; highlightId?: string }) => {
      const clamped = Math.max(1, Math.min(numPages, page));
      navLockUntilRef.current = Date.now() + 150;
      setPageInput(String(clamped));
      onUnitChange(clamped);
      setFlashPage(clamped);
      window.setTimeout(() => setFlashPage(null), 1500);

      if (opts?.snippet?.trim()) {
        setPassageTarget({
          unitIndex: clamped,
          snippet: opts.snippet.trim(),
          nonce: Date.now(),
        });
      }
      if (opts?.highlightId) {
        setFlashHighlightId(opts.highlightId);
        window.setTimeout(() => setFlashHighlightId(null), 2600);
      }

      const el = containerRef.current;
      if (el) {
        const targetTop = computePageOffsetTop(
          clamped,
          measuredHeightsRef.current,
          defaultPageHeightRef.current
        );
        // The virtual window and the real scroller must advance in the same frame.
        el.scrollTo({ top: targetTop, behavior: "instant" });
        syncVirtualWindow(el.scrollTop);
      }
    },
    [numPages, onUnitChange, syncVirtualWindow]
  );

  // Sync initial scroll position once when PDF finishes loading on a non-1 page
  const didInitialJumpRef = useRef(false);
  const lastNavigationNonceRef = useRef<number | null>(null);
  useEffect(() => {
    didInitialJumpRef.current = false;
    lastNavigationNonceRef.current = null;
  }, [documentId]);
  useEffect(() => {
    if (!pdfDoc || didInitialJumpRef.current) return;
    didInitialJumpRef.current = true;
    if (currentUnit > 1 && containerRef.current) {
      const targetTop = computePageOffsetTop(
        currentUnit,
        measuredHeightsRef.current,
        defaultPageHeight
      );
      containerRef.current.scrollTop = targetTop;
      syncVirtualWindow(targetTop);
    }
  }, [pdfDoc, currentUnit, defaultPageHeight, syncVirtualWindow]);

  useLayoutEffect(() => {
    if (!navigationRequest || !pdfDoc) return;
    if (lastNavigationNonceRef.current === navigationRequest.nonce) return;
    lastNavigationNonceRef.current = navigationRequest.nonce;
    jumpToPage(navigationRequest.unitIndex, {
      snippet:
        navigationRequest.matchOccurrenceIndex !== undefined
          ? undefined
          : navigationRequest.snippet,
      highlightId: navigationRequest.highlightId,
    });
  }, [navigationRequest, pdfDoc, jumpToPage]);

  useEffect(() => {
    setPageInput(String(currentUnit));
  }, [currentUnit]);

  useLayoutEffect(() => {
    void layoutTick;
    syncVirtualWindow();
  }, [numPages, defaultPageHeight, layoutTick, syncVirtualWindow]);

  // Apply scaled scrollTop synchronously once virtual spacer heights commit after zoom
  useLayoutEffect(() => {
    if (pendingZoomScrollRef.current === null) return;
    const el = containerRef.current;
    if (!el) return;
    const target = pendingZoomScrollRef.current;
    pendingZoomScrollRef.current = null;
    el.scrollTop = target;
  }, [virtualWindow.totalHeightPx, scale, layoutTick]);

  useScrollUnitTracker({
    containerRef,
    onUnitChange,
    currentUnit,
    lockUntilRef: navLockUntilRef,
    enabled: Boolean(pdfDoc),
    depsKey: `${virtualWindow.startPage}-${virtualWindow.endPage}`,
  });

  const highlightsByPage = useMemo(() => {
    const map = new Map<number, HighlightItem[]>();
    for (const h of highlights) {
      const list = map.get(h.unitIndex);
      if (list) list.push(h);
      else map.set(h.unitIndex, [h]);
    }
    return map;
  }, [highlights]);

  const visiblePages = useMemo(() => {
    const pages: number[] = [];
    for (let p = virtualWindow.startPage; p <= virtualWindow.endPage; p++) {
      pages.push(p);
    }
    return pages;
  }, [virtualWindow.startPage, virtualWindow.endPage]);

  const { runOcrPages, handleAreaHighlightCapture } = usePageOcr({
    setDragMode, onCreateHighlight, pdfDoc, ocrRunning, documentId, isMountedRef,
    documentIdRef, ocrCancelRef, setOcrRunning, setOcrStatusMsg, setOcrProgress, locale,
    setScannedPages,
  });
  const resolvedActiveHighlightId =
    externalActiveHighlightId || flashHighlightId;

  return (
    <div className="flex h-full flex-col">
      <PdfToolbar {...{
        currentUnit, jumpToPage, pageInput, setPageInput, numPages, onCreateHighlight,
        setDragMode, dragMode, t, onAnalyzeImage, handleAdjustScale, scale,
      }} />

      <PdfOcrBanner
        scannedPages={scannedPages}
        currentUnit={currentUnit}
        running={ocrRunning}
        progress={ocrProgress}
        statusMsg={ocrStatusMsg}
        locale={locale}
        onOcrCurrentPage={() => void runOcrPages([currentUnit])}
        onOcrAllScanned={() => void runOcrPages(scannedPages)}
        onStop={() => {
          ocrCancelRef.current = true;
        }}
      />

      <PdfPages {...{
        containerRef, loading, error, pdfDoc, virtualWindow, visiblePages, scale,
        measuredHeightsRef, defaultPageHeight, flashPage, highlightsByPage,
        resolvedActiveHighlightId, passageTarget, searchQuery, activeSearchTarget, noteCounts,
        dragMode, locale, handleMeasureHeight, onQuickNoteForUnit, setDragMode,
        onAnalyzeImage, handleAreaHighlightCapture, onInspectHighlight,
      }} />
    </div>
  );
});
