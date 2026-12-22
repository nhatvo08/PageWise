"use client";

import React from "react";
import {
  BookOpen,
  Calendar,
  ChevronRight,
  Download,
  FileArchive,
  FileCode2,
  FileSpreadsheet,
  FileText,
  GitBranch,
  Image as ImageIcon,
  Presentation,
} from "lucide-react";
import type { ChatGeneratedFilePart } from "../types";
import type { CanvasArtifact } from "./ArtifactPreviewCard";

interface GeneratedFileCardProps {
  part: ChatGeneratedFilePart;
  locale: "vi" | "en";
  onOpenArtifact?: (artifact: CanvasArtifact) => void;
  onOpenGeneratedFile?: (part: ChatGeneratedFilePart) => void;
}

function formatSize(bytes: number): string {
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(1)} MB`;
}

function resolveCanvasLanguage(part: ChatGeneratedFilePart): CanvasArtifact["language"] {
  const ext = part.fileName.split(".").pop()?.toLowerCase() || "";
  if (ext === "html" || ext === "htm") return "html";
  if (ext === "svg") return "svg";
  if (ext === "csv" || ext === "tsv") return "csv";
  if (ext === "json") return "json";
  if (ext === "mmd" || ext === "mermaid") return "mermaid";
  return "code";
}

function FileIcon({ fileName }: { fileName: string }) {
  const ext = fileName.split(".").pop()?.toLowerCase() || "";
  const cls = "h-4 w-4 shrink-0";
  if (ext === "xlsx" || ext === "csv" || ext === "tsv") return <FileSpreadsheet className={cls} />;
  if (ext === "pptx") return <Presentation className={cls} />;
  if (ext === "epub") return <BookOpen className={cls} />;
  if (ext === "ics") return <Calendar className={cls} />;
  if (ext === "mmd" || ext === "mermaid") return <GitBranch className={cls} />;
  if (ext === "zip") return <FileArchive className={cls} />;
  if (["png", "jpg", "jpeg", "webp", "gif", "bmp", "avif"].includes(ext)) {
    return <ImageIcon className={cls} />;
  }
  if (
    ["ts", "tsx", "js", "jsx", "py", "json", "yaml", "yml", "xml", "toml", "html", "htm", "svg", "sql", "css", "tex", "sh"].includes(
      ext
    )
  ) {
    return <FileCode2 className={cls} />;
  }
  return <FileText className={cls} />;
}

export const GeneratedFileCard = React.memo(function GeneratedFileCard({
  part,
  locale,
  onOpenArtifact,
  onOpenGeneratedFile,
}: GeneratedFileCardProps) {
  const isVi = locale === "vi";
  const ext = part.fileName.split(".").pop()?.toUpperCase() || "FILE";
  const canOpen = Boolean(onOpenGeneratedFile || onOpenArtifact);

  const handleOpen = () => {
    if (onOpenGeneratedFile) {
      onOpenGeneratedFile(part);
      return;
    }
    if (onOpenArtifact) {
      onOpenArtifact({
        id: `gen:${part.id}`,
        language: resolveCanvasLanguage(part),
        title: part.fileName,
        code: part.previewContent ?? "",
        codeLang: part.language || ext.toLowerCase(),
      });
    }
  };

  return (
    <div
      className={`group my-2 flex items-center justify-between gap-3 rounded-2xl border px-3.5 py-2.5 not-prose transition-all ${
        canOpen ? "cursor-pointer hover:border-[var(--accent)] hover:shadow-xs" : ""
      }`}
      style={{
        backgroundColor: "var(--bg-elevated)",
        borderColor: "var(--border-strong)",
      }}
      onClick={canOpen ? handleOpen : undefined}
      role={canOpen ? "button" : undefined}
      tabIndex={canOpen ? 0 : undefined}
      onKeyDown={
        canOpen
          ? (e) => {
              if (e.key === "Enter" || e.key === " ") {
                e.preventDefault();
                handleOpen();
              }
            }
          : undefined
      }
      title={
        canOpen
          ? isVi
            ? "Bấm để mở trực tiếp trong Artifact Studio"
            : "Click to open in Artifact Studio"
          : undefined
      }
    >
      <div className="flex items-center gap-3 min-w-0 flex-1">
        <span
          className="inline-flex h-9 w-9 items-center justify-center rounded-xl shrink-0 transition-transform group-hover:scale-105"
          style={{
            backgroundColor: "var(--accent-soft)",
            color: "var(--accent)",
          }}
        >
          <FileIcon fileName={part.fileName} />
        </span>
        <div className="min-w-0 flex-1">
          <div
            className="text-xs font-semibold truncate"
            style={{ color: "var(--text-primary)" }}
            title={part.fileName}
          >
            {part.fileName}
          </div>
          <div
            className="text-[11px] flex items-center gap-1.5"
            style={{ color: "var(--text-muted)" }}
          >
            <span className="font-mono">{ext} · {formatSize(part.size)}</span>
            {canOpen && (
              <span
                className="opacity-0 group-hover:opacity-100 transition-opacity font-medium"
                style={{ color: "var(--accent)" }}
              >
                · {isVi ? "Mở Artifact" : "Open Artifact"}
              </span>
            )}
          </div>
        </div>
      </div>

      <div className="flex items-center gap-1.5 shrink-0">
        <a
          href={part.url}
          download={part.fileName}
          onClick={(e) => e.stopPropagation()}
          className="inline-flex items-center gap-1 rounded-xl border px-2.5 py-1.5 text-[11px] font-medium transition-colors hover:bg-[var(--bg-secondary)]"
          style={{
            backgroundColor: "var(--bg-primary)",
            borderColor: "var(--border-subtle)",
            color: "var(--text-secondary)",
          }}
          title={isVi ? "Tải xuống tệp" : "Download file"}
        >
          <Download className="h-3.5 w-3.5" />
          <span className="hidden sm:inline">{isVi ? "Tải về" : "Download"}</span>
        </a>
        {canOpen && (
          <span
            className="inline-flex h-7 w-7 items-center justify-center rounded-lg transition-transform group-hover:translate-x-0.5"
            style={{ color: "var(--accent)" }}
          >
            <ChevronRight className="h-4 w-4" />
          </span>
        )}
      </div>
    </div>
  );
});
