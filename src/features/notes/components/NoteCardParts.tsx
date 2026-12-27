"use client";

import Link from "next/link";
import {
  BookOpen,
  Check,
  Copy,
  ExternalLink,
  Globe,
  Layers,
  Link2,
  MapPin,
  Network,
  Pin,
  Sparkles,
  Trash2,
} from "lucide-react";
import type { useApp } from "@/components/providers/AppProvider";
import type { NOTE_CATEGORY_META } from "@/lib/learning/note-templates";
import type { NoteItem } from "@/contracts";
import type { Locale } from "@/lib/i18n/translations";

type Translator = ReturnType<typeof useApp>["t"];

function formatNoteRelativeTime(ts: number, locale: Locale): string {
  const diffSec = Math.max(0, Math.floor((Date.now() - ts) / 1000));
  if (diffSec < 60) return locale === "vi" ? "Vừa xong" : "Just now";
  const diffMin = Math.floor(diffSec / 60);
  if (diffMin < 60)
    return locale === "vi" ? `${diffMin}p trước` : `${diffMin}m ago`;
  const diffHr = Math.floor(diffMin / 60);
  if (diffHr < 24)
    return locale === "vi" ? `${diffHr}g trước` : `${diffHr}h ago`;
  const diffDay = Math.floor(diffHr / 24);
  if (diffDay < 7)
    return locale === "vi" ? `${diffDay} ngày trước` : `${diffDay}d ago`;
  return new Date(ts).toLocaleDateString(locale === "vi" ? "vi-VN" : "en-US", {
    day: "2-digit",
    month: "2-digit",
  });
}

export function NoteCardHoverActions({
  note,
  copied,
  vaultHref,
  t,
  onTogglePin,
  onCopy,
  onCreateFlashcard,
  onDelete,
}: {
  note: NoteItem;
  copied: boolean;
  vaultHref: string;
  t: Translator;
  onTogglePin: (note: NoteItem) => void;
  onCopy: (note: NoteItem) => void;
  onCreateFlashcard?: (note: NoteItem) => void;
  onDelete: (note: NoteItem) => void;
}) {
  return (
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
  );
}

export function NoteCardMetaRow({
  note,
  catMeta,
  unitFallback,
  hasMermaid,
  locale,
  t,
  onNavigate,
}: {
  note: NoteItem;
  catMeta: (typeof NOTE_CATEGORY_META)[keyof typeof NOTE_CATEGORY_META];
  unitFallback: string;
  hasMermaid: boolean;
  locale: Locale;
  t: Translator;
  onNavigate: (unitIndex: number) => void;
}) {
  return (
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
        {formatNoteRelativeTime(note.updatedAt, locale)}
      </span>
    </div>
  );
}
