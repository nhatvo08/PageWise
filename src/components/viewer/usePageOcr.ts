"use client";

import React, { useCallback } from "react";
import { runPdfPageOcrApi } from "@/features/vision";
import type { PdfDocumentLike } from "./pdf-types";
import { renderPdfPageToJpegDataUrl, type AreaHighlightCapture, type PdfDragMode } from "./PdfPageCanvas";
import type { HighlightColor, TextSelectionInfo } from "./types";

interface UsePageOcrArgs {
  setDragMode: React.Dispatch<React.SetStateAction<PdfDragMode>>;
  onCreateHighlight: ((selection: TextSelectionInfo, color: HighlightColor, openNote: boolean) => void) | undefined;
  pdfDoc: PdfDocumentLike | null;
  ocrRunning: boolean;
  documentId: string;
  isMountedRef: React.RefObject<boolean>;
  documentIdRef: React.RefObject<string>;
  ocrCancelRef: React.RefObject<boolean>;
  setOcrRunning: React.Dispatch<React.SetStateAction<boolean>>;
  setOcrStatusMsg: React.Dispatch<React.SetStateAction<{ ok: boolean; text: string; } | null>>;
  setOcrProgress: React.Dispatch<React.SetStateAction<{ current: number; total: number; page: number; } | null>>;
  locale: "vi" | "en";
  setScannedPages: React.Dispatch<React.SetStateAction<number[]>>;
}

export function usePageOcr({
  setDragMode, onCreateHighlight, pdfDoc, ocrRunning, documentId, isMountedRef, documentIdRef,
  ocrCancelRef, setOcrRunning, setOcrStatusMsg, setOcrProgress, locale, setScannedPages,
}: UsePageOcrArgs) {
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
    [onCreateHighlight, setDragMode]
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
    [
      pdfDoc, ocrRunning, documentId, ocrCancelRef, setOcrRunning, setOcrStatusMsg, isMountedRef,
      documentIdRef, setOcrProgress, locale, setScannedPages,
    ]
  );

  return { runOcrPages, handleAreaHighlightCapture };
}
