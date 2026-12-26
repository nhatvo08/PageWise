"use client";

import React, { useCallback } from "react";
import { Loader2, AlertCircle } from "lucide-react";
import { type VisionCaptureRequest } from "@/features/vision";
import type { PdfDocumentLike } from "./pdf-types";
import { DEFAULT_PAGE_GAP_PX } from "./pdf-virtual-layout";
import { PdfPageCanvas, type AreaHighlightCapture, type PdfDragMode } from "./PdfPageCanvas";
import type { ActiveExactMatch } from "./DocumentFindBar";
import type { HighlightAnchorRect } from "./HighlightPopover";
import type { HighlightItem } from "./types";
import type { VirtualPageWindow } from "./pdf-virtual-layout";

const EMPTY_HIGHLIGHTS: HighlightItem[] = [];

interface PdfPagesProps {
  containerRef: React.RefObject<HTMLDivElement | null>;
  loading: boolean;
  error: string | null;
  pdfDoc: PdfDocumentLike | null;
  virtualWindow: VirtualPageWindow;
  visiblePages: number[];
  scale: number;
  measuredHeightsRef: React.RefObject<Map<number, number>>;
  defaultPageHeight: number;
  flashPage: number | null;
  highlightsByPage: Map<number, HighlightItem[]>;
  resolvedActiveHighlightId: string | null;
  passageTarget: { unitIndex: number; snippet: string; nonce: number; } | null;
  searchQuery: string;
  activeSearchTarget: ActiveExactMatch | null;
  noteCounts: Map<number, number> | undefined;
  dragMode: PdfDragMode;
  locale: "vi" | "en";
  handleMeasureHeight: (pageNumber: number, height: number) => void;
  onQuickNoteForUnit: ((unitIndex: number) => void) | undefined;
  setDragMode: React.Dispatch<React.SetStateAction<PdfDragMode>>;
  onAnalyzeImage: ((capture: VisionCaptureRequest) => void) | undefined;
  handleAreaHighlightCapture: (capture: AreaHighlightCapture) => void;
  onInspectHighlight: ((item: HighlightItem, rect: HighlightAnchorRect) => void) | undefined;
}

export const PdfPages = React.memo(function PdfPages({
  containerRef, loading, error, pdfDoc, virtualWindow, visiblePages, scale,
  measuredHeightsRef, defaultPageHeight, flashPage, highlightsByPage,
  resolvedActiveHighlightId, passageTarget, searchQuery, activeSearchTarget, noteCounts,
  dragMode, locale, handleMeasureHeight, onQuickNoteForUnit, setDragMode, onAnalyzeImage,
  handleAreaHighlightCapture, onInspectHighlight,
}: PdfPagesProps) {
  const handleSnipCapture = useCallback(
    (capture: VisionCaptureRequest) => {
      setDragMode("none");
      onAnalyzeImage?.(capture);
    },
    [setDragMode, onAnalyzeImage]
  );

  return (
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
                pageHighlights={highlightsByPage.get(pageNum) ?? EMPTY_HIGHLIGHTS}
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
                onSnipCapture={handleSnipCapture}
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
  );
});
