"use client";

import Link from "next/link";
import {
  Pin,
  MapPin,
  Globe,
  Sparkles,
  BookOpen,
  Check,
  Copy,
  Layers,
  Trash2,
  Link2,
  ExternalLink,
  Network,
} from "lucide-react";
import { useApp } from "@/components/providers/AppProvider";
import { NoteMarkdown } from "@/components/studio/NoteMarkdown";
import { NOTE_CATEGORY_META } from "@/lib/learning/note-templates";
import type { NoteItem } from "@/contracts";
import type { Locale } from "@/lib/i18n/translations";

interface NoteCardProps {
  note: NoteItem;
  copied: boolean;
  onOpen: (note: NoteItem) => void;
  onNavigate: (unitIndex: number) => void;
  onTogglePin: (note: NoteItem) => void;
  onCopy: (note: NoteItem) => void;
  onCreateFlashcard?: (note: NoteItem) => void;
  onDelete: (note: NoteItem) => void;
  onSelectTag?: (tag: string) => void;
}

const MERMAID_FENCE_RE = /```mermaid\b[\s\S]*?```/gi;

function extractNoteCardPreview(content: string): {
  hasMermaid: boolean;
  previewText: string;
} {
  const hasMermaid = /```mermaid\b/i.test(content);
  if (!hasMermaid) {
    return { hasMermaid: false, previewText: content };
  }
  const stripped = content
    .replace(
      /(?:^|\n)#{1,3}\s*(?:Sơ đồ tư duy\s*\(Mindmap\)|Mindmap)\s*\n+```mermaid\b[\s\S]*?```/gi,
      "\n"
    )
    .replace(MERMAID_FENCE_RE, "")
    .replace(/(?:^|\n)#{1,3}\s*(?:Tóm tắt|Summary)\s*(?=\n|$)/gi, "\n")
    .trim();
  return { hasMermaid: true, previewText: stripped };
}

function formatRelativeTime(ts: number, locale: Locale): string {
  const diffSec = Math.max(0, Math.floor((Date.now() - ts) / 1000));
  if (diffSec < 60) return locale === "vi" ? "Vừa xong" : "Just now";
  const diffMin = Math.floor(diffSec / 60);
  if (diffMin < 60) return locale === "vi" ? `${diffMin}p trước` : `${diffMin}m ago`;
  const diffHr = Math.floor(diffMin / 60);
  if (diffHr < 24) return locale === "vi" ? `${diffHr}g trước` : `${diffHr}h ago`;
  const diffDay = Math.floor(diffHr / 24);
  if (diffDay < 7) return locale === "vi" ? `${diffDay} ngày trước` : `${diffDay}d ago`;
  return new Date(ts).toLocaleDateString(locale === "vi" ? "vi-VN" : "en-US", {
    day: "2-digit",
    month: "2-digit",
  });
}

export function NoteCard({
  note,
  copied,
  onOpen,
  onNavigate,
  onTogglePin,
  onCopy,
  onCreateFlashcard,
  onDelete,
  onSelectTag,
}: NoteCardProps) {
  const { t, locale } = useApp();
  const catMeta =
    NOTE_CATEGORY_META[note.category] || NOTE_CATEGORY_META.general;
  const { hasMermaid, previewText } = extractNoteCardPreview(note.content);
  const unitFallback =
    note.unitIndex !== null
      ? locale === "vi"
        ? `Mục ${note.unitIndex}`
        : `Section ${note.unitIndex}`
      : "";
  const vaultHref = note.documentId
    ? `/notes?documentId=${encodeURIComponent(note.documentId)}&noteId=${encodeURIComponent(note.id)}`
    : `/notes?noteId=${encodeURIComponent(note.id)}`;

  return (
    <div
      onClick={() => onOpen(note)}
      className="group rounded-xl border p-3 space-y-2 cursor-pointer transition-colors hover:border-[var(--border-strong)]"
      style={{
        backgroundColor: "var(--bg-elevated)",
        borderColor: "var(--border-subtle)",
        borderLeftWidth: "4px",
        borderLeftColor: catMeta.color,
      }}
    >
      {/* Title & Hover Actions Row */}
      <div className="flex items-start justify-between gap-2">
        <div className="flex items-center gap-1.5 min-w-0 flex-1">
          {note.isPinned && (
            <Pin
              className="h-3.5 w-3.5 shrink-0"
              style={{ color: "var(--accent)" }}
            />
          )}
          <h4
            className="text-sm font-semibold leading-snug truncate"
            style={{ color: "var(--text-primary)" }}
          >
            {note.title.trim() || t("untitledNote")}
          </h4>
        </div>

        <div
          className="flex items-center gap-0.5 shrink-0 opacity-75 group-hover:opacity-100 transition-opacity"
          onClick={(e) => e.stopPropagation()}
        >
          <button
            type="button"
            onClick={() => onTogglePin(note)}
            className="p-1 cursor-pointer hover:opacity-80"
            style={{
              color: note.isPinned ? "var(--accent)" : "var(--text-muted)",
            }}
            title={note.isPinned ? t("unpinNote") : t("pinNote")}
            aria-label={note.isPinned ? t("unpinNote") : t("pinNote")}
          >
            <Pin className="h-3.5 w-3.5" />
          </button>
          <button
            type="button"
            onClick={() => onCopy(note)}
            className="p-1 cursor-pointer hover:opacity-80"
            style={{ color: "var(--text-secondary)" }}
            title={copied ? t("copied") : t("copyMarkdown")}
            aria-label={t("copyMarkdown")}
          >
            {copied ? (
              <Check className="h-3.5 w-3.5 text-green-600" />
            ) : (
              <Copy className="h-3.5 w-3.5" />
            )}
          </button>
          {onCreateFlashcard && (
            <button
              type="button"
              onClick={() => onCreateFlashcard(note)}
              className="hidden group-hover:inline-flex p-1 cursor-pointer hover:opacity-80"
              style={{ color: "var(--text-secondary)" }}
              title={t("actionFlashcard")}
              aria-label={t("actionFlashcard")}
            >
              <Layers className="h-3.5 w-3.5" />
            </button>
          )}
          <Link
            href={vaultHref}
            className="hidden group-hover:inline-flex p-1 hover:opacity-80"
            style={{ color: "var(--text-secondary)" }}
            title={t("vaultOpenInVault")}
            aria-label={t("vaultOpenInVault")}
          >
            <ExternalLink className="h-3.5 w-3.5" />
          </Link>
          <button
            type="button"
            onClick={() => onDelete(note)}
            className="hidden group-hover:inline-flex p-1 cursor-pointer hover:opacity-80"
            style={{ color: "var(--danger)" }}
            title={t("delete")}
            aria-label={t("delete")}
          >
            <Trash2 className="h-3.5 w-3.5" />
          </button>
        </div>
      </div>

      {/* Concise Metadata Row (max 2-3 clean signals + relative time) */}
      <div className="flex flex-wrap items-center gap-1.5 text-[10px]">
        <span
          className="inline-flex items-center gap-1 rounded-md px-1.5 py-0.5 font-semibold"
          style={{
            backgroundColor: `color-mix(in srgb, ${catMeta.color} 15%, transparent)`,
            color: catMeta.color,
          }}
        >
          {catMeta.label[locale]}
        </span>

        {note.unitIndex !== null ? (
          <button
            type="button"
            onClick={(e) => {
              e.stopPropagation();
              onNavigate(note.unitIndex!);
            }}
            className="inline-flex items-center gap-1 rounded-md px-1.5 py-0.5 font-semibold cursor-pointer hover:opacity-80 max-w-[160px] truncate"
            style={{
              backgroundColor: "var(--accent-soft)",
              color: "var(--accent)",
            }}
          >
            <MapPin className="h-2.5 w-2.5 shrink-0" />
            <span className="truncate">{note.unitLabel || unitFallback}</span>
          </button>
        ) : (
          <span
            className="inline-flex items-center gap-1 rounded-md px-1.5 py-0.5 font-medium"
            style={{
              backgroundColor: "var(--bg-secondary)",
              color: "var(--text-muted)",
            }}
          >
            <Globe className="h-2.5 w-2.5" />
            <span>{t("noteScopeWholeBook")}</span>
          </span>
        )}

        {note.sourceType === "ai_chat" && (
          <span
            className="inline-flex items-center gap-0.5"
            style={{ color: "var(--text-muted)" }}
            title="AI"
          >
            <Sparkles className="h-2.5 w-2.5" />
          </span>
        )}
        {note.sourceType === "summary" && (
          <span
            className="inline-flex items-center gap-0.5"
            style={{ color: "var(--text-muted)" }}
            title={t("noteSourceSummary")}
          >
            <BookOpen className="h-2.5 w-2.5" />
          </span>
        )}
        {hasMermaid && (
          <span
            className="inline-flex items-center gap-0.5 font-medium"
            style={{ color: "var(--accent)" }}
            title={t("noteSourceMindmap")}
          >
            <Network className="h-2.5 w-2.5" />
          </span>
        )}
        {(note.backlinkCount || 0) > 0 && (
          <span
            className="inline-flex items-center gap-0.5 font-medium"
            style={{ color: "var(--accent)" }}
            title={t("vaultBacklinks")}
          >
            <Link2 className="h-2.5 w-2.5" />
            <span>{note.backlinkCount}</span>
          </span>
        )}

        <span
          className="ml-auto shrink-0"
          style={{ color: "var(--text-muted)" }}
          title={new Date(note.updatedAt).toLocaleString()}
        >
          {formatRelativeTime(note.updatedAt, locale)}
        </span>
      </div>

      {/* Preview Body with Obsidian Rendering & Smooth Bottom Fade */}
      {note.content && (
        <div
          className="relative max-h-32 overflow-hidden"
          style={{ color: "var(--text-secondary)" }}
        >
          {previewText ? (
            <NoteMarkdown
              content={previewText}
              onNavigate={onNavigate}
              onClickTag={onSelectTag}
              enableObsidian
              compact
            />
          ) : (
            <p
              className="text-xs italic"
              style={{ color: "var(--text-muted)" }}
            >
              {t("mindmapPreviewPlaceholder")}
            </p>
          )}
          <div
            className="pointer-events-none absolute inset-x-0 bottom-0 h-6"
            style={{
              background:
                "linear-gradient(to top, var(--bg-elevated), transparent)",
            }}
          />
        </div>
      )}

      {/* Tags */}
      {note.tags.length > 0 && (
        <div className="flex flex-wrap items-center gap-1 pt-0.5">
          {note.tags.slice(0, 6).map((tg) => (
            <button
              key={tg}
              type="button"
              onClick={(e) => {
                e.stopPropagation();
                onSelectTag?.(tg);
              }}
              className="rounded-full px-1.5 py-0.5 text-[10px] font-medium cursor-pointer hover:opacity-80"
              style={{
                backgroundColor: "var(--bg-secondary)",
                color: "var(--text-muted)",
              }}
            >
              #{tg}
            </button>
          ))}
          {note.tags.length > 6 && (
            <span
              className="text-[10px]"
              style={{ color: "var(--text-muted)" }}
            >
              +{note.tags.length - 6}
            </span>
          )}
        </div>
      )}
    </div>
  );
}
