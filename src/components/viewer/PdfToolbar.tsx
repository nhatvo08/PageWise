"use client";

import React from "react";
import { ZoomIn, ZoomOut, ChevronLeft, ChevronRight, Scissors, Highlighter, X } from "lucide-react";
import { useApp } from "@/components/providers/AppProvider";
import { type VisionCaptureRequest } from "@/features/vision";
import { type PdfDragMode } from "./PdfPageCanvas";
import type { HighlightColor, TextSelectionInfo } from "./types";

interface PdfToolbarProps {
  currentUnit: number;
  jumpToPage: (page: number, opts?: { snippet?: string; highlightId?: string; }) => void;
  pageInput: string;
  setPageInput: React.Dispatch<React.SetStateAction<string>>;
  numPages: number;
  onCreateHighlight: ((selection: TextSelectionInfo, color: HighlightColor, openNote: boolean) => void) | undefined;
  setDragMode: React.Dispatch<React.SetStateAction<PdfDragMode>>;
  dragMode: PdfDragMode;
  t: ReturnType<typeof useApp>["t"];
  onAnalyzeImage: ((capture: VisionCaptureRequest) => void) | undefined;
  handleAdjustScale: (delta: number) => void;
  scale: number;
}

export function PdfToolbar({
  currentUnit, jumpToPage, pageInput, setPageInput, numPages, onCreateHighlight, setDragMode,
  dragMode, t, onAnalyzeImage, handleAdjustScale, scale,
}: PdfToolbarProps) {
  return (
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
  );
}
