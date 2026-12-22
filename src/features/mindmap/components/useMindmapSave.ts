"use client";

import { useApp } from "@/components/providers/AppProvider";
import type { NoteItem } from "@/contracts";
import {
  buildAppendedNoteContent, buildSummaryNoteMarkdown, buildSummaryNoteProperties,
  buildSummaryNoteTags, buildUniqueSummaryNoteTitle, parseSummaryUnitIndex,
  type MindmapSaveMode,
} from "../note-export";
import type { SummaryRecord } from "./MindmapPanel";

interface UseMindmapSaveArgs {
  active: SummaryRecord | null;
  onSaveToNote: ((payload: { title: string; content: string; unitIndex: number | null; sourceType: 'summary'; tags?: string[]; properties?: Record<string, string>; }) => Promise<NoteItem | null>) | undefined;
  savingNote: boolean;
  locale: "vi" | "en";
  setSavingNote: React.Dispatch<React.SetStateAction<boolean>>;
  setErrorMsg: React.Dispatch<React.SetStateAction<string | null>>;
  documentNotes: NoteItem[];
  setConfirmRegenerate: React.Dispatch<React.SetStateAction<boolean>>;
  flashSavedToast: (summary: SummaryRecord, noteId: string, label: string) => void;
  t: ReturnType<typeof useApp>["t"];
  onAppendToNote: ((payload: { noteId: string; content: string; tags?: string[]; properties?: Record<string, string>; }) => Promise<NoteItem | null>) | undefined;
}

export function useMindmapSave({
  active, onSaveToNote, savingNote, locale, setSavingNote, setErrorMsg, documentNotes,
  setConfirmRegenerate, flashSavedToast, t, onAppendToNote,
}: UseMindmapSaveArgs) {
  const handleSaveNewNote = async (
    mode: MindmapSaveMode
  ): Promise<NoteItem | null> => {
    if (!active || !onSaveToNote || savingNote) return null;
    const content = buildSummaryNoteMarkdown(active, mode, locale);
    if (!content.trim()) return null;

    setSavingNote(true);
    setErrorMsg(null);
    try {
      const title = buildUniqueSummaryNoteTitle(
        active,
        mode,
        documentNotes.map((n) => n.title)
      );
      const tags = buildSummaryNoteTags(active, mode);
      const properties = buildSummaryNoteProperties(active, mode);
      const created = await onSaveToNote({
        title,
        content,
        unitIndex: parseSummaryUnitIndex(active.scopeKey),
        sourceType: "summary",
        tags,
        properties,
      });
      if (created) {
        setConfirmRegenerate(false);
        flashSavedToast(active, created.id, t("savedToNote"));
      }
      return created;
    } catch (err) {
      setErrorMsg(
        err instanceof Error ? err.message : "Failed to save summary to note"
      );
      return null;
    } finally {
      setSavingNote(false);
    }
  };

  const handleAppendExistingNote = async (
    targetNote: NoteItem,
    mode: MindmapSaveMode
  ) => {
    if (!active || !onAppendToNote || savingNote) return;
    const nextContent = buildAppendedNoteContent(
      targetNote.content,
      active,
      mode,
      locale
    );
    if (nextContent === targetNote.content) return;

    setSavingNote(true);
    setErrorMsg(null);
    try {
      const updated = await onAppendToNote({
        noteId: targetNote.id,
        content: nextContent,
        tags: buildSummaryNoteTags(active, mode),
        properties: buildSummaryNoteProperties(active, mode),
      });
      if (updated) {
        setConfirmRegenerate(false);
        flashSavedToast(active, updated.id, t("appendedToNote"));
      }
    } catch (err) {
      setErrorMsg(
        err instanceof Error ? err.message : "Failed to append summary to note"
      );
    } finally {
      setSavingNote(false);
    }
  };

  return { handleSaveNewNote, handleAppendExistingNote };
}
