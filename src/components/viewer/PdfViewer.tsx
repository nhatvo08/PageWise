"use client";

import React, {
  useEffect,
  useLayoutEffect,
  useRef,
  useState,
  useCallback,
  useMemo,
} from "react";
import {
  ZoomIn,
  ZoomOut,
  ChevronLeft,
  ChevronRight,
  Loader2,
  AlertCircle,
  Scissors,
  Highlighter,
  X,
} from "lucide-react";
import { useApp } from "@/components/providers/AppProvider";
import {
  clampPdfScale,
  loadPdfScale,
  savePdfScale,
} from "@/shared/reader-prefs";
import {
  runPdfPageOcrApi,
  type VisionCaptureRequest,
} from "@/features/vision";
import type { PdfDocumentLike, PdfLoadingTaskLike } from "./pdf-types";
import { useScrollUnitTracker } from "./useScrollUnitTracker";
import {
  computePageOffsetTop,
  computeVirtualPageWindow,
  DEFAULT_PAGE_GAP_PX,
} from "./pdf-virtual-layout";
import {
  loadPdfjs,
  PdfPageCanvas,
  renderPdfPageToJpegDataUrl,
  type AreaHighlightCapture,
  type PdfDragMode,
} from "./PdfPageCanvas";
import { PdfOcrBanner } from "./PdfOcrBanner";
import type { ActiveExactMatch } from "./DocumentFindBar";
import type { HighlightAnchorRect } from "./HighlightPopover";
import type {
  HighlightColor,
  HighlightItem,
  NavigationRequest,
  TextSelectionInfo,
} from "./types";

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
  const [scrollTop, setScrollTop] = useState(0);
  const [viewportHeight, setViewportHeight] = useState(760);
  const [layoutTick, setLayoutTick] = useState(0);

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
      setScrollTop(nextScrollTop);
    }
  }, [scale, numPages]);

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
  useEffect(() => {
    let cancelled = false;
    let loadingTask: PdfLoadingTaskLike | null = null;
    let loadedDoc: PdfDocumentLike | null = null;

    async function loadPdf() {
      setLoading(true);
      setError(null);
      try {
        const pdfjs = await loadPdfjs();
        if (cancelled) return;
        const task = pdfjs.getDocument({
          url: `/api/documents/${documentId}/file`,
        });
        loadingTask = task;
        const doc: PdfDocumentLike = await task.promise;
        if (cancelled) {
          void doc.destroy?.().catch(() => {});
          return;
        }
        loadedDoc = doc;

        // Estimate baseline page height from Page 1 before publishing pdfDoc
        // so didInitialJumpRef and virtual layout start with accurate dimensions
        if (doc.numPages >= 1) {
          try {
            const p1 = await doc.getPage(1);
            try {
              const curScale = scaleRef.current;
              const vp = p1.getViewport({ scale: curScale });
              if (!cancelled && vp.height > 100) {
                basePageHeightRef.current = vp.height / curScale;
                const measured = Math.round(vp.height);
                defaultPageHeightRef.current = measured;
                setDefaultPageHeight(measured);
              }
            } finally {
              p1.cleanup?.();
            }
          } catch {
            // ignore
          }
        }
        if (cancelled) return;

        setNumPages(doc.numPages);
        setPdfDoc(doc);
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
      setPdfDoc(null);
      void loadingTask?.destroy?.().catch(() => {});
      void loadedDoc?.destroy?.().catch(() => {});
    };
  }, [documentId]);

  // Track container scroll & viewport size for continuous virtualization
  useEffect(() => {
    const el = containerRef.current;
    if (!el) return;
    let rafId = 0;

    const syncMetrics = () => {
      setScrollTop(el.scrollTop);
      setViewportHeight(el.clientHeight || 760);
    };

    const onScroll = () => {
      if (rafId) return;
      rafId = requestAnimationFrame(() => {
        rafId = 0;
        setScrollTop(el.scrollTop);
      });
    };

    syncMetrics();
    el.addEventListener("scroll", onScroll, { passive: true });
    const ro =
      typeof ResizeObserver !== "undefined"
        ? new ResizeObserver(() => syncMetrics())
        : null;
    ro?.observe(el);

    return () => {
      el.removeEventListener("scroll", onScroll);
      ro?.disconnect();
      if (rafId) cancelAnimationFrame(rafId);
    };
  }, [pdfDoc]);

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
        setScrollTop(el.scrollTop);
      }
    },
    [numPages, onUnitChange]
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
      setScrollTop(targetTop);
    }
  }, [pdfDoc, currentUnit, defaultPageHeight]);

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

  const virtualWindow = useMemo(() => {
    void layoutTick;
    return computeVirtualPageWindow({
      numPages,
      scrollTop,
      viewportHeight,
      measuredHeights: measuredHeightsRef.current,
      defaultHeight: defaultPageHeight,
      overscanPages: 2,
    });
  }, [numPages, scrollTop, viewportHeight, defaultPageHeight, layoutTick]);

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

  const visiblePages: number[] = [];
  for (let p = virtualWindow.startPage; p <= virtualWindow.endPage; p++) {
    visiblePages.push(p);
  }

  const handleAreaHighlightCapture = useCallback(
    (capture: AreaHighlightCapture) => {
      setDragMode("none");
      if (!onCreateHighlight) return;
      onCreateHighlight(
        {
          text: capture.selectedText,
          unitIndex: capture.unitIndex,
          unitLabel: capture.unitLabel,
          rect: { top: 0, left: 0, width: 0, height: 0 },
          locator: {
            version: 1,
            kind: "area",
            rects: [capture.normalizedRect],
            quote: { exact: capture.selectedText },
          },
        },
        "yellow",
        true
      );
    },
    [onCreateHighlight]
  );

  const runOcrPages = useCallback(
    async (pagesToProcess: number[]) => {
      if (!pdfDoc || ocrRunning || pagesToProcess.length === 0) return;
      const activeDocId = documentId;
      const isStillActive = () =>
        isMountedRef.current && documentIdRef.current === activeDocId;

      ocrCancelRef.current = false;
      setOcrRunning(true);
      setOcrStatusMsg(null);
      let completed = 0;

      try {
        for (let i = 0; i < pagesToProcess.length; i++) {
          if (ocrCancelRef.current || !isStillActive()) break;
          const pageNum = pagesToProcess[i];
          setOcrProgress({
            current: i + 1,
            total: pagesToProcess.length,
            page: pageNum,
          });
          const imageDataUrl = await renderPdfPageToJpegDataUrl(
            pdfDoc,
            pageNum
          );
          if (ocrCancelRef.current || !isStillActive()) break;
          const res = await runPdfPageOcrApi(activeDocId, {
            unitIndex: pageNum,
            unitLabel:
              locale === "vi" ? `Trang ${pageNum}` : `Page ${pageNum}`,
            imageDataUrl,
            locale,
          });
          if (!isStillActive()) break;
          setScannedPages(res.remainingScannedPages);
          completed += 1;
        }
        if (completed > 0 && isStillActive()) {
          setOcrStatusMsg({
            ok: true,
            text:
              locale === "vi"
                ? `Đã OCR xong ${completed} trang và cập nhật chỉ mục tìm kiếm/AI.`
                : `OCR completed for ${completed} page(s) and search/AI index updated.`,
          });
        }
      } catch (err) {
        if (!ocrCancelRef.current && isStillActive()) {
          setOcrStatusMsg({
            ok: false,
            text:
              err instanceof Error
                ? err.message
                : locale === "vi"
                  ? "OCR thất bại"
                  : "OCR failed",
          });
        }
      } finally {
        if (isStillActive()) {
          setOcrRunning(false);
          setOcrProgress(null);
        }
      }
    },
    [pdfDoc, ocrRunning, documentId, locale]
  );

  const resolvedActiveHighlightId =
    externalActiveHighlightId || flashHighlightId;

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
          {onCreateHighlight && (
            <button
              type="button"
              onClick={() =>
                setDragMode((m) =>
                  m === "area_highlight" ? "none" : "area_highlight"
                )
              }
              className="inline-flex items-center gap-1 rounded-md border px-2 py-1 text-[11px] font-semibold cursor-pointer transition-colors"
              style={{
                backgroundColor:
                  dragMode === "area_highlight"
                    ? "rgba(202, 138, 4, 0.9)"
                    : "var(--bg-elevated)",
                borderColor:
                  dragMode === "area_highlight"
                    ? "rgba(202, 138, 4, 0.9)"
                    : "var(--border-subtle)",
                color:
                  dragMode === "area_highlight"
                    ? "#ffffff"
                    : "var(--text-secondary)",
              }}
              title={t("pdfAreaHighlightTip")}
            >
              {dragMode === "area_highlight" ? (
                <X className="h-3 w-3" />
              ) : (
                <Highlighter className="h-3 w-3" />
              )}
              <span className="hidden md:inline">
                {dragMode === "area_highlight"
                  ? t("pdfCancelDrag")
                  : t("pdfAreaHighlight")}
              </span>
            </button>
          )}

          {onAnalyzeImage && (
            <button
              type="button"
              onClick={() =>
                setDragMode((m) => (m === "vision" ? "none" : "vision"))
              }
              className="inline-flex items-center gap-1 rounded-md border px-2 py-1 text-[11px] font-semibold cursor-pointer transition-colors"
              style={{
                backgroundColor:
                  dragMode === "vision"
                    ? "var(--accent)"
                    : "var(--bg-elevated)",
                borderColor:
                  dragMode === "vision"
                    ? "var(--accent)"
                    : "var(--border-subtle)",
                color:
                  dragMode === "vision"
                    ? "var(--accent-foreground)"
                    : "var(--text-secondary)",
              }}
              title={t("pdfVisionSnipTip")}
            >
              {dragMode === "vision" ? (
                <X className="h-3 w-3" />
              ) : (
                <Scissors className="h-3 w-3" />
              )}
              <span className="hidden md:inline">
                {dragMode === "vision"
                  ? t("pdfCancelDrag")
                  : t("pdfVisionSnip")}
              </span>
            </button>
          )}

          <button
            type="button"
            onClick={() => handleAdjustScale(-0.15)}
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
            onClick={() => handleAdjustScale(0.15)}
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
            {virtualWindow.topSpacerPx > 0 && (
              <div
                style={{ height: `${virtualWindow.topSpacerPx}px` }}
                aria-hidden="true"
              />
            )}

            <div
              className="flex flex-col"
              style={{ gap: `${DEFAULT_PAGE_GAP_PX}px` }}
            >
              {visiblePages.map((pageNum) => (
                <PdfPageCanvas
                  key={pageNum}
                  pdfDoc={pdfDoc}
                  pageNumber={pageNum}
                  scale={scale}
                  estimatedHeight={
                    measuredHeightsRef.current.get(pageNum) ?? defaultPageHeight
                  }
                  isHighlightedPage={flashPage === pageNum}
                  pageHighlights={highlightsByPage.get(pageNum) || []}
                  activeHighlightId={resolvedActiveHighlightId}
                  passageSnippet={
                    passageTarget?.unitIndex === pageNum
                      ? passageTarget.snippet
                      : null
                  }
                  passageNonce={
                    passageTarget?.unitIndex === pageNum
                      ? passageTarget.nonce
                      : null
                  }
                  searchQuery={searchQuery}
                  activeSearchIndex={
                    activeSearchTarget?.unitIndex === pageNum
                      ? activeSearchTarget.occurrenceInUnit
                      : -1
                  }
                  noteCount={noteCounts?.get(pageNum) || 0}
                  dragMode={dragMode}
                  locale={locale}
                  onMeasureHeight={handleMeasureHeight}
                  onQuickNote={onQuickNoteForUnit}
                  onSnipCapture={(capture) => {
                    setDragMode("none");
                    onAnalyzeImage?.(capture);
                  }}
                  onAreaHighlightCapture={handleAreaHighlightCapture}
                  onInspectHighlight={onInspectHighlight}
                />
              ))}
            </div>

            {virtualWindow.bottomSpacerPx > 0 && (
              <div
                style={{ height: `${virtualWindow.bottomSpacerPx}px` }}
                aria-hidden="true"
              />
            )}
          </div>
        ) : null}
      </div>
    </div>
  );
});
