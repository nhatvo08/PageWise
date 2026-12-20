"use client";

import { useEffect, useState } from "react";
import { ArrowUpRight, Loader2, StickyNote } from "lucide-react";
import { createNoteApi, notifyVaultChange } from "@/features/notes";
import { translations, type Locale } from "@/lib/i18n/translations";
import type { NoteItem } from "@/contracts";

interface Props {
  title: string;
  content: string;
  locale: Locale;
  documentId?: string | null;
  unitIndex?: number;
  messageId?: string;
  savedNoteId?: string;
  label?: string;
  savedLabel?: string;
  onOpenNote?: (noteId: string) => void;
  onSave?: (payload: {
    title: string; content: string; unitIndex: number | null; sourceType: "ai_chat";
  }) => Promise<NoteItem | null>;
}

export function SaveReplyButton({
  title,
  content,
  locale,
  documentId,
  unitIndex,
  messageId,
  savedNoteId,
  label,
  savedLabel,
  onOpenNote,
  onSave,
}: Props) {
  const [noteId, setNoteId] = useState(savedNoteId ?? "");
  const [saving, setSaving] = useState(false);
  const [failed, setFailed] = useState(false);
  const t = translations[locale];
  useEffect(() => {
    if (savedNoteId) setNoteId(savedNoteId);
  }, [savedNoteId]);

  async function save() {
    if (saving) return;
    setSaving(true);
    setFailed(false);
    try {
      const input = { title, content, unitIndex: unitIndex ?? null, sourceType: "ai_chat" as const };
      const note = onSave ? await onSave(input)
        : (
            await createNoteApi({
              ...input,
              documentId: documentId ?? null,
              category: "key_idea",
              tags: ["ai-chat"],
            })
          ).note;
      if (!note) throw new Error(t.noteReviewError);
      if (messageId) {
        try {
          await fetch("/api/chat/saved-note", {
            method: "POST",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify({ messageId, noteId: note.id }),
          });
        } catch {
          // The note exists; the next reload may still show the save action.
        }
      }
      setNoteId(note.id);
      notifyVaultChange();
    } catch {
      setFailed(true);
    } finally {
      setSaving(false);
    }
  }
  if (noteId) {
    if (onOpenNote) {
      return (
        <button
          type="button"
          onClick={() => onOpenNote(noteId)}
          className="inline-flex cursor-pointer items-center gap-1 text-[var(--accent)] hover:underline"
        >
          {savedLabel || t.noteReviewSaved} · {t.noteReviewOpen}
          <ArrowUpRight className="size-3" />
        </button>
      );
    }
    return (
      <a className="inline-flex items-center gap-1 text-[var(--accent)] hover:underline"
        target="_blank" rel="noopener noreferrer" href={`/notes?noteId=${encodeURIComponent(noteId)}`}>
        {savedLabel || t.noteReviewSaved} · {t.noteReviewOpen}<ArrowUpRight className="size-3" />
      </a>
    );
  }
  return (
    <>
      <button type="button" onClick={() => void save()} disabled={saving}
        className="inline-flex cursor-pointer items-center gap-1 rounded-lg px-2 py-1 hover:bg-[var(--bg-elevated)]">
        {saving ? <Loader2 className="size-3 animate-spin" /> : <StickyNote className="size-3.5" />}
        {label || t.noteReviewSave}
      </button>
      {failed && <span role="alert" className="text-[var(--danger)]">{t.noteReviewError}</span>}
    </>
  );
}
