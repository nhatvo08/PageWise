"use client";

import React, { useEffect, useMemo, useRef, useState } from "react";
import { useApp } from "@/components/providers/AppProvider";
import { type VisionCaptureRequest } from "@/features/vision";
import type { PdfDocumentLike } from "./pdf-types";
import { useScrollUnitTracker } from "./useScrollUnitTracker";
import { renderPdfPageToJpegDataUrl, type PdfDragMode } from "./PdfPageCanvas";
import { PdfOcrBanner } from "./PdfOcrBanner";
import type { ActiveExactMatch } from "./DocumentFindBar";
import type { HighlightAnchorRect } from "./HighlightPopover";
import type { HighlightColor, HighlightItem, NavigationRequest, TextSelectionInfo } from "./types";
import { usePdfLoading } from "./usePdfLoading";
import { usePageOcr } from "./usePageOcr";
import { PdfToolbar } from "./PdfToolbar";
import { PdfPages } from "./PdfPages";
import { usePdfNavigation, usePdfVirtualViewport } from "./PdfViewerHelpers";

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
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [dragMode, setDragMode] = useState<PdfDragMode>("none");
  const containerRef = useRef<HTMLDivElement | null>(null);
  const isMountedRef = useRef<boolean>(true);

  const {
    scale,
    scaleRef,
    documentIdRef,
    handleAdjustScale,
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
  } = usePdfVirtualViewport({
    documentId,
    totalUnits,
    numPages,
    containerRef,
  });

  const [scannedPages, setScannedPages] = useState<number[]>(initialScannedPages);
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
    return () => {
      ocrCancelRef.current = true;
    };
  }, [documentId]);

  useEffect(() => {
    setScannedPages(initialScannedPages);
  }, [initialScannedPages]);

  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape" && dragMode !== "none") {
        setDragMode("none");
      }
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [dragMode]);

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

  usePdfLoading({
    setLoading, setError, documentId, scaleRef, basePageHeightRef, defaultPageHeightRef,
    setDefaultPageHeight, setNumPages, setPdfDoc, containerRef,
    onScrollMetrics: syncVirtualWindow, pdfDoc,
  });

  const {
    pageInput,
    setPageInput,
    flashPage,
    passageTarget,
    flashHighlightId,
    jumpToPage,
  } = usePdfNavigation({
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
  });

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

  const { runOcrPages, handleAreaHighlightCapture } = usePageOcr({
    setDragMode, onCreateHighlight, pdfDoc, ocrRunning, documentId, isMountedRef,
    documentIdRef, ocrCancelRef, setOcrRunning, setOcrStatusMsg, setOcrProgress, locale,
    setScannedPages,
  });
  const resolvedActiveHighlightId = externalActiveHighlightId || flashHighlightId;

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
