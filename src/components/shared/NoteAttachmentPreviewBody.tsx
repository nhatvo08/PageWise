"use client";

import { useState } from "react";
import { ChevronLeft, ChevronRight, FileText, Table2 } from "lucide-react";
import type { NoteAttachmentItem } from "@/contracts";
import { CodeBlock } from "@/components/viewer/CodeBlock";

interface NoteAttachmentPreviewBodyProps {
  attachment: NoteAttachmentItem;
  locale: "vi" | "en";
  fullscreen?: boolean;
}

function SpreadsheetAttachmentPreview({
  tables,
  sheetIdx,
  maxH,
  isVi,
  onSelectSheet,
}: {
  tables: NonNullable<NonNullable<NoteAttachmentItem["metadata"]>["previewTables"]>;
  sheetIdx: number;
  maxH: string;
  isVi: boolean;
  onSelectSheet: (idx: number) => void;
}) {
  const active = tables[Math.min(sheetIdx, tables.length - 1)] || tables[0];
  return (
    <div style={{ backgroundColor: "var(--bg-primary)" }}>
      {tables.length > 1 && (
        <div
          className="flex items-center gap-1 overflow-x-auto border-b px-2.5 py-1.5"
          style={{ borderColor: "var(--border-subtle)" }}
        >
          {tables.map((tb, idx) => (
            <button
              key={`${tb.name}-${idx}`}
              type="button"
              onClick={() => onSelectSheet(idx)}
              className="inline-flex items-center gap-1 rounded-md px-2 py-0.5 text-[11px] font-medium shrink-0 cursor-pointer"
              style={{
                backgroundColor: idx === sheetIdx ? "var(--accent-soft)" : "transparent",
                color: idx === sheetIdx ? "var(--accent)" : "var(--text-secondary)",
              }}
            >
              <Table2 className="h-3 w-3" />
              <span>{tb.name}</span>
            </button>
          ))}
        </div>
      )}
      <div className="overflow-auto" style={{ maxHeight: maxH }}>
        <table className="w-full border-collapse text-[11.5px]">
          <thead>
            <tr style={{ backgroundColor: "var(--bg-secondary)" }}>
              {active.headers.map((h, i) => (
                <th
                  key={i}
                  className="sticky top-0 border-b border-r px-2.5 py-1.5 text-left font-semibold whitespace-nowrap"
                  style={{
                    borderColor: "var(--border-subtle)",
                    backgroundColor: "var(--bg-secondary)",
                    color: "var(--text-primary)",
                  }}
                >
                  {h || `Col ${i + 1}`}
                </th>
              ))}
            </tr>
          </thead>
          <tbody>
            {active.rows.map((row, rIdx) => (
              <tr key={rIdx} className="hover:bg-[var(--bg-hover)]">
                {active.headers.map((_, cIdx) => (
                  <td
                    key={cIdx}
                    className="border-b border-r px-2.5 py-1 whitespace-nowrap max-w-[240px] truncate"
                    style={{
                      borderColor: "var(--border-subtle)",
                      color: "var(--text-secondary)",
                    }}
                    title={row[cIdx] || ""}
                  >
                    {row[cIdx] ?? ""}
                  </td>
                ))}
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      {active.totalRows > active.rows.length && (
        <div
          className="border-t px-3 py-1 text-[10.5px]"
          style={{ borderColor: "var(--border-subtle)", color: "var(--text-muted)" }}
        >
          {isVi
            ? `Đang hiển thị ${active.rows.length}/${active.totalRows} dòng đầu tiên.`
            : `Showing first ${active.rows.length} of ${active.totalRows} rows.`}
        </div>
      )}
    </div>
  );
}

function PptxAttachmentPreview({
  slides,
  slideIdx,
  fullscreen,
  isVi,
  onPrev,
  onNext,
}: {
  slides: NonNullable<NonNullable<NoteAttachmentItem["metadata"]>["previewSlides"]>;
  slideIdx: number;
  fullscreen: boolean;
  isVi: boolean;
  onPrev: () => void;
  onNext: () => void;
}) {
  const safeIdx = Math.min(slideIdx, slides.length - 1);
  const current = slides[safeIdx];
  return (
    <div className="p-3.5 space-y-2.5" style={{ backgroundColor: "var(--bg-primary)" }}>
      <div className="flex items-center justify-between gap-2">
        <span className="text-[11px] font-semibold" style={{ color: "var(--accent)" }}>
          Slide {current.index} / {slides.length} — {current.title}
        </span>
        <div className="flex items-center gap-1">
          <button
            type="button"
            disabled={safeIdx <= 0}
            onClick={onPrev}
            className="rounded-md border p-1 cursor-pointer disabled:opacity-35 hover:bg-[var(--bg-hover)]"
            style={{ borderColor: "var(--border-subtle)" }}
          >
            <ChevronLeft className="h-3.5 w-3.5" />
          </button>
          <button
            type="button"
            disabled={safeIdx >= slides.length - 1}
            onClick={onNext}
            className="rounded-md border p-1 cursor-pointer disabled:opacity-35 hover:bg-[var(--bg-hover)]"
            style={{ borderColor: "var(--border-subtle)" }}
          >
            <ChevronRight className="h-3.5 w-3.5" />
          </button>
        </div>
      </div>
      <div
        className="rounded-xl border p-4 text-xs leading-relaxed whitespace-pre-wrap overflow-y-auto"
        style={{
          maxHeight: fullscreen ? "60vh" : "240px",
          backgroundColor: "var(--bg-elevated)",
          borderColor: "var(--border-subtle)",
          color: "var(--text-primary)",
        }}
      >
        {current.body ||
          (isVi ? "(Slide không có nội dung văn bản)" : "(No text content on this slide)")}
      </div>
    </div>
  );
}

export function NoteAttachmentPreviewBody({
  attachment,
  locale,
  fullscreen = false,
}: NoteAttachmentPreviewBodyProps) {
  const isVi = locale === "vi";
  const [pdfTab, setPdfTab] = useState<"viewer" | "text">("viewer");
  const [sheetIdx, setSheetIdx] = useState(0);
  const [slideIdx, setSlideIdx] = useState(0);

  const maxH = fullscreen ? "72vh" : "340px";
  const meta = attachment.metadata || {};

  if (attachment.fileKind === "image") {
    return (
      <div className="flex items-center justify-center p-3" style={{ backgroundColor: "var(--bg-primary)" }}>
        <img
          src={attachment.url}
          alt={attachment.fileName}
          className="max-w-full rounded-lg object-contain"
          style={{ maxHeight: maxH }}
          loading="lazy"
        />
      </div>
    );
  }

  if (attachment.fileKind === "audio") {
    return (
      <div className="p-3" style={{ backgroundColor: "var(--bg-primary)" }}>
        <audio controls preload="metadata" src={attachment.url} className="w-full" />
      </div>
    );
  }

  if (attachment.fileKind === "video") {
    return (
      <div className="p-2 flex justify-center" style={{ backgroundColor: "var(--bg-primary)" }}>
        <video
          controls
          preload="metadata"
          src={attachment.url}
          className="w-full rounded-lg bg-black"
          style={{ maxHeight: maxH }}
        />
      </div>
    );
  }

  if (attachment.fileKind === "pdf") {
    const hasText = Boolean(meta.previewText && meta.previewText.trim());
    return (
      <div style={{ backgroundColor: "var(--bg-primary)" }}>
        {hasText && (
          <div
            className="flex items-center gap-1 border-b px-3 py-1.5 text-[11px]"
            style={{ borderColor: "var(--border-subtle)" }}
          >
            <button
              type="button"
              onClick={() => setPdfTab("viewer")}
              className="rounded-md px-2 py-0.5 font-medium cursor-pointer"
              style={{
                backgroundColor: pdfTab === "viewer" ? "var(--accent-soft)" : "transparent",
                color: pdfTab === "viewer" ? "var(--accent)" : "var(--text-secondary)",
              }}
            >
              {isVi ? "Xem PDF trực tiếp" : "Live PDF"}
            </button>
            <button
              type="button"
              onClick={() => setPdfTab("text")}
              className="rounded-md px-2 py-0.5 font-medium cursor-pointer"
              style={{
                backgroundColor: pdfTab === "text" ? "var(--accent-soft)" : "transparent",
                color: pdfTab === "text" ? "var(--accent)" : "var(--text-secondary)",
              }}
            >
              {isVi ? "Văn bản trích xuất" : "Extracted Text"}
            </button>
          </div>
        )}
        {pdfTab === "viewer" ? (
          <iframe
            src={attachment.url}
            title={attachment.fileName}
            className="w-full border-0"
            style={{ height: fullscreen ? "70vh" : "380px" }}
          />
        ) : (
          <div
            className="overflow-y-auto p-3.5 text-xs leading-relaxed whitespace-pre-wrap font-sans"
            style={{ maxHeight: maxH, color: "var(--text-primary)" }}
          >
            {meta.previewText}
          </div>
        )}
      </div>
    );
  }

  if (attachment.fileKind === "spreadsheet" && meta.previewTables && meta.previewTables.length > 0) {
    return (
      <SpreadsheetAttachmentPreview
        tables={meta.previewTables}
        sheetIdx={sheetIdx}
        maxH={maxH}
        isVi={isVi}
        onSelectSheet={setSheetIdx}
      />
    );
  }

  if (attachment.fileKind === "pptx" && meta.previewSlides && meta.previewSlides.length > 0) {
    return (
      <PptxAttachmentPreview
        slides={meta.previewSlides}
        slideIdx={slideIdx}
        fullscreen={fullscreen}
        isVi={isVi}
        onPrev={() => setSlideIdx((i) => Math.max(0, i - 1))}
        onNext={() =>
          setSlideIdx((i) => Math.min((meta.previewSlides?.length ?? 1) - 1, i + 1))
        }
      />
    );
  }

  if (attachment.fileKind === "code" && meta.previewText) {
    return (
      <div className="overflow-auto p-2" style={{ maxHeight: maxH, backgroundColor: "var(--bg-primary)" }}>
        <CodeBlock code={meta.previewText} language={meta.language || "text"} />
      </div>
    );
  }

  if (meta.previewText) {
    return (
      <div
        className="overflow-y-auto p-3.5 text-xs leading-relaxed whitespace-pre-wrap"
        style={{
          maxHeight: maxH,
          backgroundColor: "var(--bg-primary)",
          color: "var(--text-primary)",
        }}
      >
        {meta.previewText}
      </div>
    );
  }

  return (
    <div
      className="flex flex-col items-center justify-center gap-2 p-6 text-center text-xs"
      style={{ backgroundColor: "var(--bg-primary)", color: "var(--text-muted)" }}
    >
      <FileText className="h-7 w-7 opacity-45" />
      <p>
        {isVi
          ? "Chưa có bản xem trước trực tiếp cho định dạng tệp này. Bạn có thể tải xuống hoặc đưa vào Thư viện."
          : "Inline preview is not available for this format. You can download it or import to Library."}
      </p>
    </div>
  );
}
