"use client";

import React from "react";
import Link from "next/link";
import {
  ArrowRight,
  Clock,
  FileCode2,
  FileSpreadsheet,
  FileText,
  FolderOpen,
  Globe,
  Highlighter,
  Layers,
  MessageSquare,
  Pencil,
  Play,
  Presentation,
  RefreshCw,
  Trash2,
} from "lucide-react";
import { useApp } from "@/components/providers/AppProvider";
import { VideoWave } from "@/components/shared/VideoWave";
import { formatPlatformBadge, webKindTranslationKey } from "@/components/viewer/web/platform-meta";
import { formatRelativeDate } from "@/lib/utils";
import { libraryType } from "../search";
import type { LibraryDoc } from "../types";
import type { LibraryViewMode } from "./LibraryFilterBar";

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
  viewMode?: LibraryViewMode;
  selected?: boolean;
  refreshing?: boolean;
  onToggleSelect?: (id: string) => void;
  onEdit?: (doc: LibraryDoc) => void;
  onRefresh?: (id: string) => void;
  onDelete: (id: string, e: React.MouseEvent) => void;
}

export const DocumentCard = React.memo(function DocumentCard({
  doc,
  viewMode = "grid",
  selected = false,
  refreshing = false,
  onToggleSelect,
  onEdit,
  onRefresh,
  onDelete,
}: DocumentCardProps) {
  const { t, locale } = useApp();
  const video = libraryType(doc) === "video";
  const web = !video ? doc.webMeta : null;
  const platformBadge = web ? formatPlatformBadge(web.platform, web.domain) : null;
  const canRefresh = Boolean(
    onRefresh &&
      doc.sourceUrl &&
      doc.fileType === "html" &&
      web?.captureSource !== "clipper" &&
      web?.captureSource !== "mhtml"
  );

  const source = doc.tags.includes("youtube-chapters")
    ? "videoChapterList"
    : doc.tags.includes("gemini-video")
      ? "videoNotes"
      : doc.tags.includes("speech-to-text")
        ? "videoSpeechLabel"
        : doc.tags.includes("auto-captions")
          ? "videoAutoCaption"
          : "videoTranscript";

  const tags = video
    ? doc.tags.filter(
        (tag) =>
          ![
            "youtube",
            "youtube-chapters",
            "youtube-panel",
            "gemini-video",
            "speech-to-text",
            "transcript",
            "auto-captions",
          ].includes(tag) && !tag.startsWith("cc:")
      )
    : doc.tags;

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
          : doc.fileType === "html"
            ? Globe
            : FileText;

  const stop = (e: React.MouseEvent) => {
    e.preventDefault();
    e.stopPropagation();
  };

  if (viewMode === "list") {
    return (
      <article
        className={`group relative flex items-center gap-3 rounded-xl border bg-bg-elevated px-3.5 py-3 transition-colors hover:border-border-strong ${
          selected ? "border-accent bg-accent-soft/20" : "border-border-subtle"
        }`}
      >
        {onToggleSelect && (
          <input
            type="checkbox"
            aria-label={`Select ${doc.title}`}
            checked={selected}
            onClick={stop}
            onChange={() => onToggleSelect(doc.id)}
            className="relative z-10 h-4 w-4 shrink-0 cursor-pointer accent-accent"
          />
        )}
        <span
          className="inline-flex shrink-0 items-center gap-1 rounded-md px-2 py-0.5 text-[10.5px] font-semibold text-white"
          style={{ backgroundColor: platformBadge?.color || badge.color }}
        >
          {platformBadge?.label || (video ? "YouTube" : badge.label)}
        </span>
        <div className="min-w-0 flex-1">
          <h3 className="truncate text-sm font-semibold group-hover:text-accent">
            <Link href={`/reader/${doc.id}`} className="after:absolute after:inset-0 after:rounded-xl">
              {doc.title}
            </Link>
          </h3>
          <div className="mt-0.5 flex flex-wrap items-center gap-x-3 gap-y-0.5 text-[11px] text-text-secondary">
            {web && <span>{t(webKindTranslationKey(web.kind))}</span>}
            {web?.domain && <span className="truncate max-w-[160px]">{web.domain}</span>}
            {doc.folder && (
              <span className="inline-flex items-center gap-1">
                <FolderOpen className="h-3 w-3" />
                {doc.folder}
              </span>
            )}
            {web?.stats?.comments ? (
              <span className="inline-flex items-center gap-0.5">
                <MessageSquare className="h-3 w-3" />
                {web.stats.comments}
              </span>
            ) : null}
            <span>{Math.round(doc.readingProgress)}%</span>
            <span>{formatRelativeDate(doc.lastOpenedAt, locale)}</span>
          </div>
        </div>
        <div className="relative z-10 flex shrink-0 items-center gap-1">
          {canRefresh && (
            <button
              type="button"
              disabled={refreshing}
              onClick={(e) => {
                stop(e);
                onRefresh?.(doc.id);
              }}
              title={t("webRefreshBtn")}
              className="cursor-pointer rounded-lg p-1.5 text-text-secondary hover:bg-bg-secondary hover:text-accent"
            >
              <RefreshCw className={`h-3.5 w-3.5 ${refreshing ? "animate-spin" : ""}`} />
            </button>
          )}
          {onEdit && (
            <button
              type="button"
              onClick={(e) => {
                stop(e);
                onEdit(doc);
              }}
              title={t("webEditMetadata")}
              className="cursor-pointer rounded-lg p-1.5 text-text-secondary hover:bg-bg-secondary hover:text-accent"
            >
              <Pencil className="h-3.5 w-3.5" />
            </button>
          )}
          <button
            type="button"
            onClick={(e) => onDelete(doc.id, e)}
            title={t("deleteDoc")}
            className="cursor-pointer rounded-lg p-1.5 text-text-secondary hover:bg-danger-soft hover:text-danger"
          >
            <Trash2 className="h-3.5 w-3.5" />
          </button>
        </div>
      </article>
    );
  }

  return (
    <article
      className={`group relative flex min-w-0 flex-col justify-between gap-3.5 rounded-xl border bg-bg-elevated p-4 transition-colors hover:border-border-strong hover:bg-bg-hover/30 focus-within:border-accent ${
        selected ? "border-accent ring-1 ring-accent" : "border-border-subtle"
      }`}
    >
      <div className="space-y-2.5">
        <div className="flex items-start justify-between gap-2">
          <div className="flex min-w-0 flex-1 flex-wrap items-center gap-1.5">
            {onToggleSelect && (
              <input
                type="checkbox"
                aria-label={`Select ${doc.title}`}
                checked={selected}
                onClick={stop}
                onChange={() => onToggleSelect(doc.id)}
                className="relative z-10 h-3.5 w-3.5 shrink-0 cursor-pointer accent-accent"
              />
            )}
            {video ? (
              <div className="flex min-w-0 flex-1 items-center gap-3 rounded-lg bg-accent-soft px-3 py-2">
                <span className="grid size-8 shrink-0 place-items-center rounded-full bg-accent text-accent-foreground">
                  <Play size={14} fill="currentColor" />
                </span>
                <div className="shrink-0">
                  <p className="text-xs font-semibold">YouTube</p>
                  <p className="text-[11px] text-text-secondary">{t(source)}</p>
                </div>
                <VideoWave />
              </div>
            ) : web && platformBadge ? (
              <>
                <span
                  className="inline-flex items-center gap-1 rounded-md px-2 py-0.5 text-[10.5px] font-semibold text-white"
                  style={{ backgroundColor: platformBadge.color }}
                >
                  {platformBadge.label}
                </span>
                <span className="inline-flex items-center rounded-md border border-border-subtle bg-bg-secondary px-1.5 py-0.5 text-[10px] font-medium text-text-secondary">
                  {t(webKindTranslationKey(web.kind))}
                </span>
              </>
            ) : (
              <span className="inline-flex items-center gap-1.5 rounded-md border border-border-subtle bg-bg-secondary px-2 py-0.5 text-[10.5px] font-semibold text-text-secondary">
                <span
                  className="h-1.5 w-1.5 rounded-full shrink-0"
                  style={{ backgroundColor: badge.color }}
                />
                <Icon className="h-3 w-3 opacity-75" />
                {badge.label}
              </span>
            )}
            {!video && doc.folder && (
              <span
                className="inline-flex items-center gap-1 rounded-md px-2 py-0.5 text-[11px]"
                style={{ backgroundColor: "var(--bg-secondary)", color: "var(--text-secondary)" }}
              >
                <FolderOpen className="h-3 w-3" />
                <span className="truncate max-w-[110px]">{doc.folder}</span>
              </span>
            )}
          </div>

          <div className="relative z-10 flex shrink-0 items-center gap-0.5">
            {canRefresh && (
              <button
                type="button"
                disabled={refreshing}
                onClick={(e) => {
                  stop(e);
                  onRefresh?.(doc.id);
                }}
                className="cursor-pointer rounded-lg p-1.5 text-text-secondary hover:bg-bg-secondary hover:text-accent"
                title={t("webRefreshBtn")}
              >
                <RefreshCw className={`h-3.5 w-3.5 ${refreshing ? "animate-spin" : ""}`} />
              </button>
            )}
            {onEdit && (
              <button
                type="button"
                onClick={(e) => {
                  stop(e);
                  onEdit(doc);
                }}
                className="cursor-pointer rounded-lg p-1.5 text-text-secondary hover:bg-bg-secondary hover:text-accent"
                title={t("webEditMetadata")}
              >
                <Pencil className="h-3.5 w-3.5" />
              </button>
            )}
            <button
              type="button"
              onClick={(e) => onDelete(doc.id, e)}
              className="cursor-pointer rounded-lg p-1.5 text-text-secondary hover:bg-danger-soft hover:text-danger"
              title={t("deleteDoc")}
            >
              <Trash2 className="h-3.5 w-3.5" />
            </button>
          </div>
        </div>

        {web?.coverImage && (
          <div className="overflow-hidden rounded-lg border border-border-subtle bg-bg-secondary">
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img
              src={web.coverImage}
              alt=""
              loading="lazy"
              className="h-28 w-full object-cover"
              onError={(e) => {
                (e.currentTarget.parentElement as HTMLElement).style.display = "none";
              }}
            />
          </div>
        )}

        <div>
          <h3 className="text-[15px] leading-snug font-semibold group-hover:text-accent">
            <Link href={`/reader/${doc.id}`} className="after:absolute after:inset-0 after:rounded-xl">
              <span className="line-clamp-2 break-words">{doc.title}</span>
            </Link>
          </h3>
          {video && doc.folder && (
            <p className="mt-1 flex items-center gap-1 text-xs text-text-secondary">
              <FolderOpen size={13} />
              <span className="truncate">{doc.folder}</span>
            </p>
          )}
          {web ? (
            <p className="mt-1 flex flex-wrap items-center gap-x-2.5 gap-y-0.5 text-[11.5px] text-text-secondary">
              <span className="truncate max-w-[170px]">{web.groupName || web.domain}</span>
              {web.stats?.comments ? (
                <span className="inline-flex items-center gap-0.5">
                  <MessageSquare className="h-3 w-3" />
                  {web.stats.comments}
                </span>
              ) : null}
              {web.readingTimeMinutes ? (
                <span className="inline-flex items-center gap-0.5">
                  <Clock className="h-3 w-3" />
                  {web.readingTimeMinutes}m
                </span>
              ) : null}
            </p>
          ) : (
            doc.author && (
              <p className="mt-0.5 text-xs truncate" style={{ color: "var(--text-secondary)" }}>
                {doc.author}
              </p>
            )
          )}
        </div>

        {tags.length > 0 && (
          <div className="flex flex-wrap gap-1">
            {tags.slice(0, 4).map((tag) => (
              <span
                key={tag}
                className="max-w-full truncate rounded-full px-2 py-0.5 text-[10px] font-medium"
                style={{ backgroundColor: "var(--accent-soft)", color: "var(--accent)" }}
              >
                #{tag}
              </span>
            ))}
          </div>
        )}
      </div>

      <div className="space-y-2 pt-2 border-t" style={{ borderColor: "var(--border-subtle)" }}>
        <div
          className="flex items-center justify-between text-xs"
          style={{ color: "var(--text-secondary)" }}
        >
          <span>
            {video && t("videoSection") + " "}
            {doc.currentUnit}/{doc.totalUnits} ({Math.round(doc.readingProgress)}%)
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
            {t(
              video
                ? doc.readingProgress > 0
                  ? "videoContinue"
                  : "videoStart"
                : "continueReading"
            )}
            <ArrowRight className="h-3 w-3" />
          </span>
        </div>
      </div>
    </article>
  );
});
