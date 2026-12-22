"use client";

import { useMemo } from "react";
import type { UnitOption } from "@/lib/learning/units";
import { mergeHighlightsToMarkdown } from "@/lib/learning/note-templates";
import type { HighlightColor, HighlightItem, NoteItem } from "@/contracts";
import { createNoteApi, runNoteAiApi } from "../api";

interface UseHighlightActionsArgs {
  setActionError: React.Dispatch<React.SetStateAction<string | null>>;
  locale: "vi" | "en";
  documentId: string;
  onLocalNotesChange: React.Dispatch<React.SetStateAction<NoteItem[]>>;
  setNoteNavStack: React.Dispatch<React.SetStateAction<NoteItem[]>>;
  setEditingNote: React.Dispatch<React.SetStateAction<NoteItem | null>>;
  setEditorSessionId: React.Dispatch<React.SetStateAction<number>>;
  setEditorActive: React.Dispatch<React.SetStateAction<boolean>>;
  unitFilterMode: number | 'all' | 'current';
  currentUnit: number;
  notes: NoteItem[];
  highlights: HighlightItem[];
  colorFilter: string;
  merging: boolean;
  setMerging: React.Dispatch<React.SetStateAction<boolean>>;
  units: UnitOption[];
  currentUnitLabel: string;
  synthesizing: boolean;
  setSynthesizing: React.Dispatch<React.SetStateAction<boolean>>;
}

export function useHighlightActions({
  setActionError, locale, documentId, onLocalNotesChange, setNoteNavStack, setEditingNote,
  setEditorSessionId, setEditorActive, unitFilterMode, currentUnit, notes, highlights,
  colorFilter, merging, setMerging, units, currentUnitLabel, synthesizing, setSynthesizing,
}: UseHighlightActionsArgs) {
  const handleConvertHighlightToNote = async (hl: HighlightItem) => {
    setActionError(null);
    const md = mergeHighlightsToMarkdown([hl], locale);
    const title =
      locale === "vi"
        ? `Ghi chú từ ${hl.unitLabel || `Mục ${hl.unitIndex}`}`
        : `Note from ${hl.unitLabel || `Section ${hl.unitIndex}`}`;
    try {
      const { note } = await createNoteApi({
        documentId,
        title,
        content: md,
        category: "key_idea",
        unitIndex: hl.unitIndex,
        unitLabel: hl.unitLabel,
        sourceType: "merged_highlights",
      });
      onLocalNotesChange((prev) => [note, ...prev]);
      setNoteNavStack([]);
      setEditingNote(note);
      setEditorSessionId((s) => s + 1);
      setEditorActive(true);
    } catch (err) {
      setActionError(
        err instanceof Error
          ? err.message
          : locale === "vi"
            ? "Không thể chuyển highlight thành ghi chú."
            : "Failed to convert highlight to note."
      );
    }
  };

  const activeFilterUnit =
    unitFilterMode === "current"
      ? currentUnit
      : typeof unitFilterMode === "number"
        ? unitFilterMode
        : null;

  const noteCountsByUnit = useMemo(() => {
    const map = new Map<number, number>();
    for (const n of notes) {
      if (n.unitIndex !== null) {
        map.set(n.unitIndex, (map.get(n.unitIndex) || 0) + 1);
      }
    }
    return map;
  }, [notes]);

  const highlightCountsByUnit = useMemo(() => {
    const map = new Map<number, number>();
    for (const h of highlights) {
      map.set(h.unitIndex, (map.get(h.unitIndex) || 0) + 1);
    }
    return map;
  }, [highlights]);

  const handleMergeHighlights = async () => {
    const targets = highlights.filter((h) => {
      if (activeFilterUnit !== null && h.unitIndex !== activeFilterUnit) {
        return false;
      }
      if (colorFilter !== "all" && h.color !== colorFilter) return false;
      return true;
    });
    if (targets.length === 0 || merging) return;

    setMerging(true);
    setActionError(null);
    try {
      const md = mergeHighlightsToMarkdown(targets, locale);
      const filterUnitObj =
        activeFilterUnit !== null
          ? units.find((u) => u.unitIndex === activeFilterUnit)
          : null;
      const filterLabel = filterUnitObj?.displayLabel || currentUnitLabel;
      const title =
        activeFilterUnit !== null
          ? locale === "vi"
            ? `Tổng hợp Highlight — ${filterLabel}`
            : `Merged Highlights — ${filterLabel}`
          : locale === "vi"
            ? `Tổng hợp Highlight (${targets.length} đoạn)`
            : `Merged Highlights (${targets.length} passages)`;

      const { note } = await createNoteApi({
        documentId,
        title,
        content: md,
        category: "key_idea",
        tags: ["highlights"],
        unitIndex: activeFilterUnit,
        unitLabel: activeFilterUnit !== null ? filterLabel : "",
        sourceType: "merged_highlights",
      });
      onLocalNotesChange((prev) => [note, ...prev]);
      setNoteNavStack([]);
      setEditingNote(note);
      setEditorSessionId((s) => s + 1);
      setEditorActive(true);
    } catch (err) {
      setActionError(
        err instanceof Error
          ? err.message
          : locale === "vi"
            ? "Không thể gộp highlight."
            : "Failed to merge highlights."
      );
    } finally {
      setMerging(false);
    }
  };

  const handleAiSynthesizeHighlights = async () => {
    const targets = highlights.filter((h) => {
      if (activeFilterUnit !== null && h.unitIndex !== activeFilterUnit)
        return false;
      if (colorFilter !== "all" && h.color !== colorFilter) return false;
      return true;
    });
    if (targets.length === 0 || synthesizing) return;

    setSynthesizing(true);
    setActionError(null);
    try {
      const filterUnitObj =
        activeFilterUnit !== null
          ? units.find((u) => u.unitIndex === activeFilterUnit)
          : null;
      const filterLabel = filterUnitObj?.displayLabel || currentUnitLabel;

      const data = await runNoteAiApi({
        action: "synthesize_highlights",
        documentId,
        unitIndex: activeFilterUnit,
        unitLabel: activeFilterUnit !== null ? filterLabel : "",
        highlightColor:
          colorFilter !== "all"
            ? (colorFilter as HighlightColor)
            : "all",
        locale,
      });

      const title =
        data.title ||
        (locale === "vi"
          ? `Tổng hợp AI (${targets.length} highlight)`
          : `AI Highlight Synthesis (${targets.length})`);

      const { note } = await createNoteApi({
        documentId,
        title,
        content: data.markdown || "",
        category: "key_idea",
        tags: ["highlights", "ai-synthesis"],
        unitIndex: activeFilterUnit,
        unitLabel: activeFilterUnit !== null ? filterLabel : "",
        sourceType: "merged_highlights",
      });
      onLocalNotesChange((prev) => [note, ...prev]);
      setNoteNavStack([]);
      setEditingNote(note);
      setEditorSessionId((s) => s + 1);
      setEditorActive(true);
    } catch (err) {
      setActionError(
        err instanceof Error ? err.message : "AI synthesis failed"
      );
    } finally {
      setSynthesizing(false);
    }
  };

  return {
    activeFilterUnit, noteCountsByUnit, highlightCountsByUnit, handleAiSynthesizeHighlights,
    handleMergeHighlights, handleConvertHighlightToNote,
  };
}
