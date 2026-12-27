"use client";

import { usePreferences } from "@/features/settings";
import React, { useRef, useState } from "react";
import { StickyNote } from "lucide-react";
import { PdfHighlightLayer } from "./PdfHighlightLayer";
import type { PdfPageCanvasProps } from "./pdf-page-render";
import { usePdfPageRender } from "./usePdfPageRender";
import { usePdfDragSelection, usePdfPageOverlays } from "./PdfPageCanvasParts";
export {
  loadPdfjs, renderPdfPageToJpegDataUrl, type PdfDragMode, type AreaHighlightCapture,
} from "./pdf-page-render";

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

  const { readerShowPageNumbers } = usePreferences().knowledgeWorkspaceSettings;
  const [dims, setDims] = useState<{ width: number; height: number } | null>(null);
  const [textLayerEpoch, setTextLayerEpoch] = useState(0);

  usePdfPageRender({
    pdfDoc, pageNumber, scale, setDims, onMeasureHeight, canvasRef, textLayerRef,
    setTextLayerEpoch,
  });

  const { resolvedHighlights, passageFlashRects, searchMatchRects } =
    usePdfPageOverlays({
      pageHighlights,
      passageSnippet,
      passageNonce,
      searchQuery,
      activeSearchIndex,
      textLayerEpoch,
      textLayerRef,
      pageWrapRef,
    });

  const {
    dragBox,
    handleDragPointerDown,
    handleDragPointerMove,
    handleDragPointerUp,
    handleDragPointerCancel,
  } = usePdfDragSelection({
    dragMode,
    pageNumber,
    locale,
    canvasRef,
    textLayerRef,
    onSnipCapture,
    onAreaHighlightCapture,
  });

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
