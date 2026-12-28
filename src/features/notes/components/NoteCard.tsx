"use client";

import { ArrowUpCircle, Loader2, Pin } from "lucide-react";
import { useApp } from "@/components/providers/AppProvider";
import { usePreferences } from "@/features/settings";
import { NoteMarkdown } from "@/components/studio/NoteMarkdown";
import { NOTE_CATEGORY_META } from "@/lib/learning/note-templates";
import type { NoteItem } from "@/contracts";
import { NoteCardHoverActions, NoteCardMetaRow } from "./NoteCardParts";

interface NoteCardProps {
  note: NoteItem;
  copied: boolean;
  onOpen: (note: NoteItem) => void;
  onNavigate: (unitIndex: number) => void;
  onTogglePin: (note: NoteItem) => void;
  onCopy: (note: NoteItem) => void;
  onCreateFlashcard?: (note: NoteItem) => void;
  onDeepenNote?: (note: NoteItem) => void;
  deepening?: boolean;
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

export function NoteCard({
  note,
  copied,
  onOpen,
  onNavigate,
  onTogglePin,
  onCopy,
  onCreateFlashcard,
  onDeepenNote,
  deepening,
  onDelete,
  onSelectTag,
}: NoteCardProps) {
  const { t, locale } = useApp();
  const { selfStudyFocusMode } = usePreferences();
  const canDeepen =
    !selfStudyFocusMode &&
    Boolean(onDeepenNote) &&
    (note.properties?.source_mode === "deterministic" ||
      (note.sourceType === "merged_highlights" &&
        note.properties?.source_mode !== "ai_upgraded"));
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

        <NoteCardHoverActions
          note={note}
          copied={copied}
          vaultHref={vaultHref}
          t={t}
          onTogglePin={onTogglePin}
          onCopy={onCopy}
          onCreateFlashcard={onCreateFlashcard}
          onDelete={onDelete}
        />
      </div>

      {/* Concise Metadata Row (max 2-3 clean signals + relative time) */}
      <NoteCardMetaRow
        note={note}
        catMeta={catMeta}
        unitFallback={unitFallback}
        hasMermaid={hasMermaid}
        locale={locale}
        t={t}
        onNavigate={onNavigate}
      />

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

      {/* Tags & AI Deepen footer */}
      {(note.tags.length > 0 || canDeepen) && (
        <div className="flex flex-wrap items-center justify-between gap-1 pt-0.5">
          <div className="flex flex-wrap items-center gap-1">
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

          {canDeepen && onDeepenNote && (
            <button
              type="button"
              disabled={deepening}
              onClick={(e) => {
                e.stopPropagation();
                onDeepenNote(note);
              }}
              className="inline-flex items-center gap-1 rounded-md border px-2 py-0.5 text-[10.5px] font-semibold cursor-pointer disabled:opacity-50 hover:opacity-90"
              style={{
                backgroundColor: "var(--accent-soft)",
                borderColor: "var(--accent)",
                color: "var(--accent)",
              }}
              title={t("noteAiDeepenHint")}
            >
              {deepening ? (
                <Loader2 className="h-3 w-3 animate-spin" />
              ) : (
                <ArrowUpCircle className="h-3 w-3" />
              )}
              <span>{t("noteAiDeepenBtn")}</span>
            </button>
          )}
        </div>
      )}
    </div>
  );
}
