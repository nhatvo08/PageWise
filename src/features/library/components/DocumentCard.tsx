"use client";

import React from "react";
import Link from "next/link";
import {
  ArrowRight,
  Play,
  FileCode2,
  FileSpreadsheet,
  FileText,
  FolderOpen,
  Highlighter,
  Layers,
  Presentation,
  Trash2,
} from "lucide-react";
import { useApp } from "@/components/providers/AppProvider";
import { VideoWave } from "@/components/shared/VideoWave";
import { libraryType } from "../search";
import { formatRelativeDate } from "@/lib/utils";
import type { LibraryDoc } from "../types";

const FILE_BADGE: Record<string, { label: string; color: string }> = {
  pdf: { label: "PDF", color: "#c43c35" },
  md: { label: "MD", color: "#2c5f4b" },
  txt: { label: "TXT", color: "#5c5952" },
  docx: { label: "DOCX", color: "#2563eb" },
  epub: { label: "EPUB", color: "#7c3aed" },
  html: { label: "WEB", color: "#d97706" },
  pptx: { label: "PPTX", color: "#ea580c" },
};

interface DocumentCardProps {
  doc: LibraryDoc;
  onDelete: (id: string, e: React.MouseEvent) => void;
}

export const DocumentCard = React.memo(function DocumentCard({ doc, onDelete }: DocumentCardProps) {
  const { t, locale } = useApp();
  const video = libraryType(doc) === "video";
  const source = doc.tags.includes("youtube-chapters") ? "videoChapterList"
    : doc.tags.includes("gemini-video") ? "videoNotes"
    : doc.tags.includes("speech-to-text") ? "videoSpeechLabel"
    : doc.tags.includes("auto-captions") ? "videoAutoCaption" : "videoTranscript";
  const tags = video ? doc.tags.filter(tag => ![
    "youtube", "youtube-chapters", "youtube-panel", "gemini-video", "speech-to-text", "transcript", "auto-captions",
  ].includes(tag) && !tag.startsWith("cc:")) : doc.tags;
  const badge = FILE_BADGE[doc.fileType] || {
    label: doc.fileType.toUpperCase(),
    color: "#5c5952",
  };
  const Icon =
    doc.fileType === "pptx"
      ? Presentation
      : doc.fileType === "md"
        ? FileCode2
        : doc.fileType === "docx"
          ? FileSpreadsheet
          : FileText;

  return (
    <article
      className="group relative flex min-w-0 flex-col justify-between gap-4 rounded-xl border border-border-subtle bg-bg-elevated p-4 transition-colors hover:border-border-strong hover:bg-bg-hover/30 focus-within:border-accent"
    >
      <div className="space-y-2.5">
        <div className="flex items-start justify-between gap-2">
          <div className="flex min-w-0 flex-1 items-center gap-2">
            {video ? <div className="flex min-w-0 flex-1 items-center gap-3 rounded-lg bg-accent-soft px-3 py-2">
              <span className="grid size-8 shrink-0 place-items-center rounded-full bg-accent text-accent-foreground">
                <Play size={14} fill="currentColor" />
              </span>
              <div className="shrink-0">
                <p className="text-xs font-semibold">YouTube</p>
                <p className="text-[11px] text-text-secondary">{t(source)}</p>
              </div>
              <VideoWave />
            </div> :
            <span className="inline-flex items-center gap-1.5 rounded-md border border-border-subtle bg-bg-secondary px-2 py-0.5 text-[10.5px] font-semibold text-text-secondary">
              <span
                className="h-1.5 w-1.5 rounded-full shrink-0"
                style={{ backgroundColor: badge.color }}
              />
              <Icon className="h-3 w-3 opacity-75" />
              {badge.label}
            </span>}
            {!video && doc.folder && (
              <span
                className="inline-flex items-center gap-1 rounded-md px-2 py-0.5 text-[11px]"
                style={{
                  backgroundColor: "var(--bg-secondary)",
                  color: "var(--text-secondary)",
                }}
              >
                <FolderOpen className="h-3 w-3" />
                <span className="truncate">{doc.folder}</span>
              </span>
            )}
          </div>
          <button
            type="button"
            onClick={(e) => onDelete(doc.id, e)}
            className="relative z-10 cursor-pointer rounded-lg p-2 text-text-secondary hover:bg-danger-soft hover:text-danger"
            title={t("deleteDoc")}
          >
            <Trash2 className="h-4 w-4" />
          </button>
        </div>

        <div>
          <h3 className="text-[15px] leading-snug font-semibold group-hover:text-accent">
            <Link href={`/reader/${doc.id}`} className="after:absolute after:inset-0 after:rounded-xl">
              <span className="line-clamp-2 break-words">{doc.title}</span>
            </Link>
          </h3>
          {video && doc.folder && <p className="mt-1 flex items-center gap-1 text-xs text-text-secondary">
            <FolderOpen size={13} /><span className="truncate">{doc.folder}</span>
          </p>}
          {doc.author && (
            <p
              className="mt-0.5 text-xs truncate"
              style={{ color: "var(--text-secondary)" }}
            >
              {doc.author}
            </p>
          )}
        </div>

        {tags.length > 0 && (
          <div className="flex flex-wrap gap-1">
            {tags.slice(0, 4).map((tag) => (
              <span
                key={tag}
                className="max-w-full truncate rounded-full px-2 py-0.5 text-[10px] font-medium"
                style={{
                  backgroundColor: "var(--accent-soft)",
                  color: "var(--accent)",
                }}
              >
                #{tag}
              </span>
            ))}
          </div>
        )}
      </div>

      <div
        className="space-y-2 pt-2 border-t"
        style={{ borderColor: "var(--border-subtle)" }}
      >
        <div
          className="flex items-center justify-between text-xs"
          style={{ color: "var(--text-secondary)" }}
        >
          <span>
            {video && t("videoSection") + " "}{doc.currentUnit}/{doc.totalUnits} (
            {Math.round(doc.readingProgress)}%)
          </span>
          <div className="flex items-center gap-2.5">
            <span className="inline-flex items-center gap-1">
              <Highlighter className="h-3 w-3" />
              {doc.highlightCount}
            </span>
            <span className="inline-flex items-center gap-1">
              <Layers className="h-3 w-3" />
              {doc.flashcardCount}
            </span>
          </div>
        </div>

        <div
          className="h-1.5 w-full rounded-full overflow-hidden"
          style={{ backgroundColor: "var(--bg-secondary)" }}
        >
          <div
            className="h-full rounded-full"
            style={{
              width: `${Math.max(0, Math.min(100, doc.readingProgress))}%`,
              backgroundColor: "var(--accent)",
            }}
          />
        </div>

        <div
          className="flex items-center justify-between text-[11px]"
          style={{ color: "var(--text-muted)" }}
        >
          <span>{formatRelativeDate(doc.lastOpenedAt, locale)}</span>
          <span
            className="inline-flex items-center gap-1 font-medium"
            style={{ color: "var(--accent)" }}
          >
            {t(video ? doc.readingProgress > 0 ? "videoContinue" : "videoStart" : "continueReading")}
            <ArrowRight className="h-3 w-3" />
          </span>
        </div>
      </div>
    </article>
  );
});
