"use client";

import React, { useEffect } from "react";
import type { PdfDocumentLike, PdfLoadingTaskLike } from "./pdf-types";
import { loadPdfjs } from "./PdfPageCanvas";

interface UsePdfLoadingArgs {
  setLoading: React.Dispatch<React.SetStateAction<boolean>>;
  setError: React.Dispatch<React.SetStateAction<string | null>>;
  documentId: string;
  scaleRef: React.RefObject<number>;
  basePageHeightRef: React.RefObject<number>;
  defaultPageHeightRef: React.RefObject<number>;
  setDefaultPageHeight: React.Dispatch<React.SetStateAction<number>>;
  setNumPages: React.Dispatch<React.SetStateAction<number>>;
  setPdfDoc: React.Dispatch<React.SetStateAction<PdfDocumentLike | null>>;
  containerRef: React.RefObject<HTMLDivElement | null>;
  setScrollTop: React.Dispatch<React.SetStateAction<number>>;
  setViewportHeight: React.Dispatch<React.SetStateAction<number>>;
  pdfDoc: PdfDocumentLike | null;
}

export function usePdfLoading({
  setLoading, setError, documentId, scaleRef, basePageHeightRef, defaultPageHeightRef,
  setDefaultPageHeight, setNumPages, setPdfDoc, containerRef, setScrollTop, setViewportHeight,
  pdfDoc,
}: UsePdfLoadingArgs) {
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
  }, [
    basePageHeightRef, defaultPageHeightRef, documentId, scaleRef, setDefaultPageHeight,
    setError, setLoading, setNumPages, setPdfDoc,
  ]);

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
  }, [containerRef, pdfDoc, setScrollTop, setViewportHeight]);
}
