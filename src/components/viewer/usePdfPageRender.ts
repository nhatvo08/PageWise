"use client";

import React, { useEffect } from "react";
import type { PdfDocumentLike, PdfPageLike, PdfRenderTaskLike, PdfTextLayerLike } from "./pdf-types";
import { loadPdfjs } from "./pdf-page-render";

interface UsePdfPageRenderArgs {
  pdfDoc: PdfDocumentLike;
  pageNumber: number;
  scale: number;
  setDims: React.Dispatch<React.SetStateAction<{ width: number; height: number; } | null>>;
  onMeasureHeight: ((pageNumber: number, height: number) => void) | undefined;
  canvasRef: React.RefObject<HTMLCanvasElement | null>;
  textLayerRef: React.RefObject<HTMLDivElement | null>;
  setTextLayerEpoch: React.Dispatch<React.SetStateAction<number>>;
}

export function usePdfPageRender({
  pdfDoc, pageNumber, scale, setDims, onMeasureHeight, canvasRef, textLayerRef,
  setTextLayerEpoch,
}: UsePdfPageRenderArgs) {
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
  }, [
    pdfDoc, pageNumber, scale, onMeasureHeight, setDims, canvasRef, textLayerRef,
    setTextLayerEpoch,
  ]);
}
