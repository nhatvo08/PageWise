"use client";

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
} from "lucide-react";
import { useApp } from "@/components/providers/AppProvider";
import { NoteMarkdown } from "@/components/studio/NoteMarkdown";
import { NOTE_CATEGORY_META } from "@/lib/learning/note-templates";
import type { NoteItem } from "@/contracts";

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

  return (
    <div
      onClick={() => onOpen(note)}
      className="rounded-xl border p-3 space-y-2 cursor-pointer transition-colors hover:border-[var(--border-strong)]"
      style={{
        backgroundColor: "var(--bg-elevated)",
        borderColor: "var(--border-subtle)",
        borderLeftWidth: "4px",
        borderLeftColor: catMeta.color,
      }}
    >
      <div className="flex items-start justify-between gap-2">
        <div className="flex flex-wrap items-center gap-1.5 min-w-0">
          {note.isPinned && (
            <Pin
              className="h-3 w-3 shrink-0"
              style={{ color: "var(--accent)" }}
            />
          )}
          <span
            className="rounded-md px-1.5 py-0.5 text-[10px] font-semibold"
            style={{
              backgroundColor: `color-mix(in srgb, ${catMeta.color} 16%, transparent)`,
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
              className="inline-flex items-center gap-1 rounded-md px-1.5 py-0.5 text-[10px] font-semibold cursor-pointer hover:opacity-80"
              style={{
                backgroundColor: "var(--accent-soft)",
                color: "var(--accent)",
              }}
            >
              <MapPin className="h-2.5 w-2.5" />
              <span>{note.unitLabel || `Mục ${note.unitIndex}`}</span>
            </button>
          ) : (
            <span
              className="inline-flex items-center gap-1 rounded-md px-1.5 py-0.5 text-[10px] font-medium"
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
              className="inline-flex items-center gap-0.5 rounded-md px-1.5 py-0.5 text-[10px]"
              style={{
                backgroundColor: "var(--bg-secondary)",
                color: "var(--text-muted)",
              }}
            >
              <Sparkles className="h-2.5 w-2.5" />
              <span>AI</span>
            </span>
          )}
          {note.sourceType === "summary" && (
            <span
              className="inline-flex items-center gap-0.5 rounded-md px-1.5 py-0.5 text-[10px]"
              style={{
                backgroundColor: "var(--bg-secondary)",
                color: "var(--text-muted)",
              }}
            >
              <BookOpen className="h-2.5 w-2.5" />
              <span>Summary</span>
            </span>
          )}
        </div>

        <div
          className="flex items-center gap-0.5 shrink-0"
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
          >
            <Pin className="h-3.5 w-3.5" />
          </button>
          <button
            type="button"
            onClick={() => onCopy(note)}
            className="p-1 cursor-pointer hover:opacity-80"
            style={{ color: "var(--text-secondary)" }}
            title={t("copyMarkdown")}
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
              className="p-1 cursor-pointer hover:opacity-80"
              style={{ color: "var(--text-secondary)" }}
              title={t("actionFlashcard")}
            >
              <Layers className="h-3.5 w-3.5" />
            </button>
          )}
          <button
            type="button"
            onClick={() => onDelete(note)}
            className="p-1 cursor-pointer hover:opacity-80"
            style={{ color: "var(--danger)" }}
            title={t("delete")}
          >
            <Trash2 className="h-3.5 w-3.5" />
          </button>
        </div>
      </div>

      {note.title && (
        <h4 className="text-xs font-bold leading-snug">{note.title}</h4>
      )}

      {note.content && (
        <div
          className="max-h-36 overflow-hidden"
          style={{ color: "var(--text-secondary)" }}
        >
          <NoteMarkdown
            content={note.content}
            onNavigate={onNavigate}
            compact
          />
        </div>
      )}

      {note.tags.length > 0 && (
        <div className="flex flex-wrap items-center gap-1 pt-0.5">
          {note.tags.map((tg) => (
            <button
              key={tg}
              type="button"
              onClick={(e) => {
                e.stopPropagation();
                onSelectTag?.(tg);
              }}
              className="rounded-full px-1.5 py-0.5 text-[10px] font-medium cursor-pointer"
              style={{
                backgroundColor: "var(--bg-secondary)",
                color: "var(--text-muted)",
              }}
            >
              #{tg}
            </button>
          ))}
        </div>
      )}
    </div>
  );
}
