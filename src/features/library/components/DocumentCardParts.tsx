"use client";

import React from "react";
import Link from "next/link";
import {
  ArrowRight,
  Clock,
  FileCode2,
  FileSpreadsheet,
  FileText,
  Film,
  FolderOpen,
  Globe,
  Highlighter,
  Images,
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
import {
  formatPlatformBadge,
  webKindTranslationKey,
} from "@/components/viewer/web/platform-meta";
import { formatRelativeDate } from "@/lib/utils";
import type { LibraryDoc } from "../types";

export const FILE_BADGE: Record<string, { label: string; color: string }> = {
  pdf: { label: "PDF", color: "#c43c35" },
  md: { label: "MD", color: "#2c5f4b" },
  txt: { label: "TXT", color: "#5c5952" },
  docx: { label: "DOCX", color: "#2563eb" },
  epub: { label: "EPUB", color: "#7c3aed" },
  html: { label: "WEB", color: "#d97706" },
  pptx: { label: "PPTX", color: "#ea580c" },
};

const VIDEO_INTERNAL_TAGS = new Set([
  "youtube",
  "youtube-chapters",
  "youtube-panel",
  "gemini-video",
  "speech-to-text",
  "transcript",
  "auto-captions",
]);

const DOC_ICON_MAP = {
  pptx: Presentation,
  md: FileCode2,
  docx: FileSpreadsheet,
  html: Globe,
} as const;

function resolveDocIcon(fileType: string) {
  return DOC_ICON_MAP[fileType as keyof typeof DOC_ICON_MAP] ?? FileText;
}

export function resolveVideoSourceKey(tags: string[]) {
  if (tags.includes("youtube-chapters")) return "videoChapterList";
  if (tags.includes("gemini-video")) return "videoNotes";
  if (tags.includes("speech-to-text")) return "videoSpeechLabel";
  if (tags.includes("auto-captions")) return "videoAutoCaption";
  return "videoTranscript";
}

export function filterVisibleTags(tags: string[], isVideo: boolean): string[] {
  if (!isVideo) return tags;
  return tags.filter(
    (tag) => !VIDEO_INTERNAL_TAGS.has(tag) && !tag.startsWith("cc:")
  );
}

export function stopCardEvent(e: React.MouseEvent) {
  e.preventDefault();
  e.stopPropagation();
}

export function DocumentCardActions({
  doc,
  canRefresh,
  refreshing,
  onRefresh,
  onEdit,
  onDelete,
}: {
  doc: LibraryDoc;
  canRefresh: boolean;
  refreshing: boolean;
  onRefresh?: (id: string) => void;
  onEdit?: (doc: LibraryDoc) => void;
  onDelete: (id: string, e: React.MouseEvent) => void;
}) {
  const { t } = useApp();
  return (
    <div className="relative z-10 flex shrink-0 items-center gap-0.5">
      {canRefresh && (
        <button
          type="button"
          disabled={refreshing}
          onClick={(e) => {
            stopCardEvent(e);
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
            stopCardEvent(e);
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
  );
}

export function DocumentCardListRow({
  doc,
  video,
  web,
  platformBadge,
  badge,
  selected,
  canRefresh,
  refreshing,
  onToggleSelect,
  onRefresh,
  onEdit,
  onDelete,
}: {
  doc: LibraryDoc;
  video: boolean;
  web: LibraryDoc["webMeta"] | null | undefined;
  platformBadge: ReturnType<typeof formatPlatformBadge> | null;
  badge: { label: string; color: string };
  selected: boolean;
  canRefresh: boolean;
  refreshing: boolean;
  onToggleSelect?: (id: string) => void;
  onRefresh?: (id: string) => void;
  onEdit?: (doc: LibraryDoc) => void;
  onDelete: (id: string, e: React.MouseEvent) => void;
}) {
  const { t, locale } = useApp();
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
          onClick={stopCardEvent}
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
        <DocumentCardActions
          doc={doc}
          canRefresh={canRefresh}
          refreshing={refreshing}
          onRefresh={onRefresh}
          onEdit={onEdit}
          onDelete={onDelete}
        />
      </div>
    </article>
  );
}

export function DocumentCardMediaBadge({
  doc,
  video,
  web,
  platformBadge,
  badge,
  videoSourceKey,
}: {
  doc: LibraryDoc;
  video: boolean;
  web: LibraryDoc["webMeta"] | null | undefined;
  platformBadge: ReturnType<typeof formatPlatformBadge> | null;
  badge: { label: string; color: string };
  videoSourceKey: ReturnType<typeof resolveVideoSourceKey>;
}) {
  const { t } = useApp();
  const Icon = resolveDocIcon(doc.fileType);

  if (video) {
    return (
      <div className="flex min-w-0 flex-1 items-center gap-3 rounded-lg bg-accent-soft px-3 py-2">
        <span className="grid size-8 shrink-0 place-items-center rounded-full bg-accent text-accent-foreground">
          <Play size={14} fill="currentColor" />
        </span>
        <div className="shrink-0">
          <p className="text-xs font-semibold">YouTube</p>
          <p className="text-[11px] text-text-secondary">{t(videoSourceKey)}</p>
        </div>
        <VideoWave />
      </div>
    );
  }

  if (web && platformBadge) {
    return (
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
    );
  }

  return (
    <span className="inline-flex items-center gap-1.5 rounded-md border border-border-subtle bg-bg-secondary px-2 py-0.5 text-[10.5px] font-semibold text-text-secondary">
      <span
        className="h-1.5 w-1.5 rounded-full shrink-0"
        style={{ backgroundColor: badge.color }}
      />
      <Icon className="h-3 w-3 opacity-75" />
      {badge.label}
    </span>
  );
}

export function DocumentCardMeta({
  doc,
  video,
  web,
}: {
  doc: LibraryDoc;
  video: boolean;
  web: LibraryDoc["webMeta"] | null | undefined;
}) {
  return (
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
          {web.hasVideo ? (
            <span className="inline-flex items-center gap-0.5 font-medium text-accent">
              <Film className="h-3 w-3" />
              Video
            </span>
          ) : null}
          {web.imageCount && web.imageCount > 1 ? (
            <span className="inline-flex items-center gap-0.5">
              <Images className="h-3 w-3" />
              {web.imageCount}
            </span>
          ) : null}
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
  );
}

export function DocumentCardFooter({
  doc,
  video,
}: {
  doc: LibraryDoc;
  video: boolean;
}) {
  const { t, locale } = useApp();
  const actionKey = video
    ? doc.readingProgress > 0
      ? "videoContinue"
      : "videoStart"
    : "continueReading";

  return (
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
          {t(actionKey)}
          <ArrowRight className="h-3 w-3" />
        </span>
      </div>
    </div>
  );
}
