"use client";

import type { VisionCaptureRequest } from "@/features/vision";
import type { PdfDocumentLike } from "./pdf-types";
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

export interface PdfPageCanvasProps {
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

export interface DragBox {
  x: number;
  y: number;
  w: number;
  h: number;
}
