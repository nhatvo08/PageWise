"use client";

import React from "react";
import { usePreferences } from "@/features/settings";
import { AlertCircle, CheckCircle2, Loader2, ScanText, Square } from "lucide-react";

interface PdfOcrBannerProps {
  scannedPages: number[];
  currentUnit: number;
  running: boolean;
  progress: { current: number; total: number; page: number } | null;
  statusMsg: { ok: boolean; text: string } | null;
  locale: "vi" | "en";
  onOcrCurrentPage: () => void;
  onOcrAllScanned: () => void;
  onStop: () => void;
}

export function PdfOcrBanner({
  scannedPages,
  currentUnit,
  running,
  progress,
  statusMsg,
  locale,
  onOcrCurrentPage,
  onOcrAllScanned,
  onStop,
}: PdfOcrBannerProps) {
  const { ocrAutoFallback } = usePreferences().ragSettings;
  if ((scannedPages.length === 0 || (!ocrAutoFallback && !scannedPages.includes(currentUnit))) && !running && !statusMsg) {
    return null;
  }

  const currentIsScanned = scannedPages.includes(currentUnit);

  return (
    <div
      className="flex flex-wrap items-center justify-between gap-2 border-b px-3 py-1.5 text-[11px] shrink-0"
      style={{
        backgroundColor: "var(--bg-elevated)",
        borderColor: "var(--border-subtle)",
      }}
    >
      <div className="flex items-center gap-2 min-w-0">
        {running ? (
          <Loader2
            className="h-3.5 w-3.5 animate-spin shrink-0"
            style={{ color: "var(--accent)" }}
          />
        ) : statusMsg ? (
          statusMsg.ok ? (
            <CheckCircle2
              className="h-3.5 w-3.5 shrink-0"
              style={{ color: "var(--accent)" }}
            />
          ) : (
            <AlertCircle
              className="h-3.5 w-3.5 shrink-0"
              style={{ color: "var(--danger)" }}
            />
          )
        ) : (
          <ScanText
            className="h-3.5 w-3.5 shrink-0"
            style={{ color: "#d97706" }}
          />
        )}

        <span
          className="truncate font-medium"
          style={{
            color:
              statusMsg && !statusMsg.ok
                ? "var(--danger)"
                : "var(--text-secondary)",
          }}
        >
          {running && progress
            ? locale === "vi"
              ? `Đang OCR bằng AI Vision (${progress.current}/${progress.total} · Trang ${progress.page})...`
              : `Running AI Vision OCR (${progress.current}/${progress.total} · Page ${progress.page})...`
            : statusMsg
              ? statusMsg.text
              : locale === "vi"
                ? `Phát hiện ${scannedPages.length} trang PDF dạng ảnh scan chưa có lớp chữ.`
                : `Detected ${scannedPages.length} scanned PDF page(s) without a text layer.`}
        </span>
      </div>

      <div className="flex items-center gap-1.5 shrink-0">
        {running ? (
          <button
            type="button"
            onClick={onStop}
            className="inline-flex items-center gap-1 rounded-md border px-2 py-0.5 text-[11px] font-semibold cursor-pointer"
            style={{
              borderColor: "var(--danger)",
              color: "var(--danger)",
            }}
          >
            <Square className="h-2.5 w-2.5 fill-current" />
            <span>{locale === "vi" ? "Dừng" : "Stop"}</span>
          </button>
        ) : scannedPages.length > 0 ? (
          <>
            {currentIsScanned && (
              <button
                type="button"
                onClick={onOcrCurrentPage}
                className="rounded-md px-2 py-0.5 text-[11px] font-semibold cursor-pointer"
                style={{
                  backgroundColor: "var(--accent)",
                  color: "var(--accent-foreground)",
                }}
              >
                {locale === "vi"
                  ? `OCR Trang ${currentUnit}`
                  : `OCR Page ${currentUnit}`}
              </button>
            )}
            <button
              type="button"
              onClick={onOcrAllScanned}
              className="rounded-md border px-2 py-0.5 text-[11px] font-medium cursor-pointer"
              style={{
                backgroundColor: "var(--bg-secondary)",
                borderColor: "var(--border-subtle)",
                color: "var(--text-primary)",
              }}
            >
              {locale === "vi"
                ? `OCR tất cả (${scannedPages.length})`
                : `OCR all (${scannedPages.length})`}
            </button>
          </>
        ) : null}
      </div>
    </div>
  );
}
