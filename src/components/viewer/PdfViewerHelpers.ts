import type React from "react";
import { useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState } from "react";
import { clampPdfScale, loadPdfScale, savePdfScale } from "@/shared/reader-prefs";
import type { PdfDocumentLike } from "./pdf-types";
import {
  computePageOffsetTop,
  computeVirtualPageWindow,
  DEFAULT_PAGE_GAP_PX,
} from "./pdf-virtual-layout";
import type { NavigationRequest } from "./types";

function usePdfScaleSync(params: {
  documentId: string;
  numPages: number;
  containerRef: React.RefObject<HTMLDivElement | null>;
  measuredHeightsRef: React.MutableRefObject<Map<number, number>>;
  basePageHeightRef: React.MutableRefObject<number>;
  defaultPageHeightRef: React.MutableRefObject<number>;
  navLockUntilRef: React.MutableRefObject<number>;
  setDefaultPageHeight: React.Dispatch<React.SetStateAction<number>>;
  setLayoutTick: React.Dispatch<React.SetStateAction<number>>;
  syncVirtualWindow: (nextScrollTop?: number, nextViewportHeight?: number) => void;
  totalHeightPx: number;
  layoutTick: number;
}) {
  const {
    documentId,
    numPages,
    containerRef,
    measuredHeightsRef,
    basePageHeightRef,
    defaultPageHeightRef,
    navLockUntilRef,
    setDefaultPageHeight,
    setLayoutTick,
    syncVirtualWindow,
    totalHeightPx,
    layoutTick,
  } = params;

  const [scale, setScale] = useState(() => loadPdfScale(documentId));
  const scaleRef = useRef<number>(scale);
  scaleRef.current = scale;
  const prevScaleRef = useRef<number>(scale);
  const pendingZoomScrollRef = useRef<number | null>(null);
  const documentIdRef = useRef<string>(documentId);
  documentIdRef.current = documentId;
  const lastScaleDocIdRef = useRef<string>(documentId);

  useEffect(() => {
    if (lastScaleDocIdRef.current !== documentId) {
      lastScaleDocIdRef.current = documentId;
      setScale(loadPdfScale(documentId));
    }
  }, [documentId]);

  const handleAdjustScale = useCallback((delta: number) => {
    setScale((prev) => {
      const next = clampPdfScale(prev + delta);
      savePdfScale(documentIdRef.current, next);
      return next;
    });
  }, []);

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
    const nextDefaultHeight = Math.max(200, Math.round(basePageHeightRef.current * scale));
    defaultPageHeightRef.current = nextDefaultHeight;
    setDefaultPageHeight(nextDefaultHeight);
    setLayoutTick((v) => v + 1);

    if (el && numPages > 0) {
      const newTotal =
        numPages * nextDefaultHeight + Math.max(0, numPages - 1) * DEFAULT_PAGE_GAP_PX;
      const nextScrollTop = Math.max(0, Math.round(scrollRatio * newTotal));
      navLockUntilRef.current = Date.now() + 450;
      pendingZoomScrollRef.current = nextScrollTop;
      syncVirtualWindow(nextScrollTop);
    }
  }, [
    scale,
    numPages,
    containerRef,
    measuredHeightsRef,
    basePageHeightRef,
    defaultPageHeightRef,
    navLockUntilRef,
    setDefaultPageHeight,
    setLayoutTick,
    syncVirtualWindow,
  ]);

  useLayoutEffect(() => {
    if (pendingZoomScrollRef.current === null) return;
    const el = containerRef.current;
    if (!el) return;
    const target = pendingZoomScrollRef.current;
    pendingZoomScrollRef.current = null;
    el.scrollTop = target;
  }, [totalHeightPx, scale, layoutTick, containerRef]);

  return { scale, scaleRef, documentIdRef, handleAdjustScale };
}

export function usePdfVirtualViewport(params: {
  documentId: string;
  totalUnits: number;
  numPages: number;
  containerRef: React.RefObject<HTMLDivElement | null>;
}) {
  const { documentId, totalUnits, numPages, containerRef } = params;
  const navLockUntilRef = useRef<number>(0);
  const measuredHeightsRef = useRef<Map<number, number>>(new Map());
  const basePageHeightRef = useRef<number>(780);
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

  const scaleState = usePdfScaleSync({
    documentId,
    numPages,
    containerRef,
    measuredHeightsRef,
    basePageHeightRef,
    defaultPageHeightRef,
    navLockUntilRef,
    setDefaultPageHeight,
    setLayoutTick,
    syncVirtualWindow,
    totalHeightPx: virtualWindow.totalHeightPx,
    layoutTick,
  });

  const handleMeasureHeight = useCallback((pageNumber: number, height: number) => {
    const prev = measuredHeightsRef.current.get(pageNumber);
    if (prev === undefined || Math.abs(prev - height) >= 4) {
      measuredHeightsRef.current.set(pageNumber, height);
      setLayoutTick((v) => v + 1);
    }
  }, []);

  useLayoutEffect(() => {
    void layoutTick;
    syncVirtualWindow();
  }, [numPages, defaultPageHeight, layoutTick, syncVirtualWindow]);

  const visiblePages = useMemo(() => {
    const pages: number[] = [];
    for (let p = virtualWindow.startPage; p <= virtualWindow.endPage; p++) {
      pages.push(p);
    }
    return pages;
  }, [virtualWindow.startPage, virtualWindow.endPage]);

  return {
    ...scaleState,
    navLockUntilRef,
    measuredHeightsRef,
    basePageHeightRef,
    defaultPageHeight,
    defaultPageHeightRef,
    setDefaultPageHeight,
    virtualWindow,
    visiblePages,
    syncVirtualWindow,
    handleMeasureHeight,
  };
}

export function usePdfNavigation(params: {
  documentId: string;
  pdfDoc: PdfDocumentLike | null;
  numPages: number;
  currentUnit: number;
  navigationRequest: NavigationRequest | null;
  containerRef: React.RefObject<HTMLDivElement | null>;
  measuredHeightsRef: React.MutableRefObject<Map<number, number>>;
  defaultPageHeight: number;
  defaultPageHeightRef: React.MutableRefObject<number>;
  navLockUntilRef: React.MutableRefObject<number>;
  onUnitChange: (unitIndex: number) => void;
  syncVirtualWindow: (nextScrollTop?: number, nextViewportHeight?: number) => void;
}) {
  const {
    documentId,
    pdfDoc,
    numPages,
    currentUnit,
    navigationRequest,
    containerRef,
    measuredHeightsRef,
    defaultPageHeight,
    defaultPageHeightRef,
    navLockUntilRef,
    onUnitChange,
    syncVirtualWindow,
  } = params;

  const [pageInput, setPageInput] = useState(String(currentUnit || 1));
  const [flashPage, setFlashPage] = useState<number | null>(null);
  const [passageTarget, setPassageTarget] = useState<{
    unitIndex: number;
    snippet: string;
    nonce: number;
  } | null>(null);
  const [flashHighlightId, setFlashHighlightId] = useState<string | null>(null);
  const didInitialJumpRef = useRef(false);
  const lastNavigationNonceRef = useRef<number | null>(null);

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
        el.scrollTo({ top: targetTop, behavior: "instant" });
        syncVirtualWindow(el.scrollTop);
      }
    },
    [
      numPages,
      onUnitChange,
      syncVirtualWindow,
      containerRef,
      measuredHeightsRef,
      defaultPageHeightRef,
      navLockUntilRef,
    ]
  );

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
  }, [
    pdfDoc,
    currentUnit,
    defaultPageHeight,
    syncVirtualWindow,
    containerRef,
    measuredHeightsRef,
  ]);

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

  return {
    pageInput,
    setPageInput,
    flashPage,
    passageTarget,
    flashHighlightId,
    jumpToPage,
  };
}
