"use client";

import {
  BookOpen,
  Download,
  FileCode2,
  FileImage,
  FileSpreadsheet,
  FileText,
  Film,
  Music,
  Presentation,
  X,
} from "lucide-react";
import type { NoteAttachmentItem, NoteAttachmentKind } from "@/contracts";
import { NoteAttachmentPreviewBody } from "./NoteAttachmentPreviewBody";

export const ATTACHMENT_KIND_STYLE: Record<
  NoteAttachmentKind,
  { label: string; color: string; bg: string; icon: typeof FileText }
> = {
  pdf: { label: "PDF", color: "#dc2626", bg: "rgba(220,38,38,0.10)", icon: FileText },
  docx: { label: "DOCX", color: "#2563eb", bg: "rgba(37,99,235,0.10)", icon: FileText },
  pptx: { label: "PPTX", color: "#ea580c", bg: "rgba(234,88,12,0.10)", icon: Presentation },
  spreadsheet: { label: "SHEET", color: "#059669", bg: "rgba(5,150,105,0.10)", icon: FileSpreadsheet },
  markdown: { label: "MD", color: "#4f46e5", bg: "rgba(79,70,229,0.10)", icon: FileText },
  code: { label: "CODE", color: "#7c3aed", bg: "rgba(124,58,237,0.10)", icon: FileCode2 },
  text: { label: "TXT", color: "#475569", bg: "rgba(71,85,105,0.10)", icon: FileText },
  html: { label: "HTML", color: "#0284c7", bg: "rgba(2,132,199,0.10)", icon: FileCode2 },
  epub: { label: "EPUB", color: "#0d9488", bg: "rgba(13,148,136,0.10)", icon: BookOpen },
  image: { label: "IMAGE", color: "#0891b2", bg: "rgba(8,145,178,0.10)", icon: FileImage },
  audio: { label: "AUDIO", color: "#d97706", bg: "rgba(217,119,6,0.10)", icon: Music },
  video: { label: "VIDEO", color: "#e11d48", bg: "rgba(225,29,72,0.10)", icon: Film },
  file: { label: "FILE", color: "#64748b", bg: "rgba(100,116,139,0.10)", icon: FileText },
};

export function formatAttachmentSize(bytes: number): string {
  if (bytes >= 1024 * 1024) return `${(bytes / (1024 * 1024)).toFixed(1)} MB`;
  if (bytes >= 1024) return `${Math.max(1, Math.round(bytes / 1024))} KB`;
  return `${bytes} B`;
}

export function buildAttachmentMetaSummary(
  att: NoteAttachmentItem,
  isVi: boolean
): string[] {
  const parts: string[] = [formatAttachmentSize(att.fileSize)];
  const m = att.metadata || {};
  if (m.pageCount) parts.push(`${m.pageCount} ${isVi ? "trang" : "pages"}`);
  if (m.slideCount) parts.push(`${m.slideCount} slides`);
  if (m.sheetNames?.length) parts.push(`${m.sheetNames.length} ${isVi ? "sheet" : "sheets"}`);
  if (m.lineCount) parts.push(`${m.lineCount} ${isVi ? "dòng" : "lines"}`);
  else if (m.wordCount) parts.push(`${m.wordCount} ${isVi ? "từ" : "words"}`);
  if (m.language) parts.push(m.language);
  return parts;
}

export function AttachmentFullscreenModal({
  attachment,
  locale,
  onClose,
}: {
  attachment: NoteAttachmentItem;
  locale: "vi" | "en";
  onClose: () => void;
}) {
  const isVi = locale === "vi";
  const style = ATTACHMENT_KIND_STYLE[attachment.fileKind] || ATTACHMENT_KIND_STYLE.file;

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center p-4"
      style={{ backgroundColor: "rgba(0,0,0,0.65)" }}
      onClick={onClose}
    >
      <div
        className="flex w-full max-w-5xl max-h-[90vh] flex-col overflow-hidden rounded-2xl border shadow-2xl"
        style={{
          backgroundColor: "var(--bg-elevated)",
          borderColor: "var(--border-strong)",
        }}
        onClick={(e) => e.stopPropagation()}
      >
        <div
          className="flex items-center justify-between border-b px-4 py-3"
          style={{ borderColor: "var(--border-subtle)" }}
        >
          <div className="flex items-center gap-2 min-w-0">
            <span
              className="rounded px-1.5 py-0.5 text-[10px] font-bold"
              style={{ backgroundColor: style.bg, color: style.color }}
            >
              {style.label}
            </span>
            <span className="truncate text-sm font-semibold">
              {attachment.fileName}
            </span>
          </div>
          <div className="flex items-center gap-2">
            <a
              href={`${attachment.url}?download=1`}
              download={attachment.fileName}
              className="inline-flex items-center gap-1 rounded-lg border px-2.5 py-1 text-xs font-medium hover:bg-[var(--bg-hover)]"
              style={{ borderColor: "var(--border-subtle)" }}
            >
              <Download className="h-3.5 w-3.5" />
              <span>{isVi ? "Tải xuống" : "Download"}</span>
            </a>
            <button
              type="button"
              onClick={onClose}
              className="rounded-lg p-1.5 cursor-pointer hover:bg-[var(--bg-hover)]"
            >
              <X className="h-4 w-4" />
            </button>
          </div>
        </div>
        <div className="flex-1 overflow-auto">
          <NoteAttachmentPreviewBody
            attachment={attachment}
            locale={locale}
            fullscreen
          />
        </div>
      </div>
    </div>
  );
}
