"use client";

import { useMemo } from "react";
import { countItemsByUnit } from "@/lib/utils";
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
  unitFilterMode: number | "all" | "current";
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

function filterTargetHighlights(
  highlights: HighlightItem[],
  activeFilterUnit: number | null,
  colorFilter: string
): HighlightItem[] {
  return highlights.filter((h) => {
    if (activeFilterUnit !== null && h.unitIndex !== activeFilterUnit) return false;
    if (colorFilter !== "all" && h.color !== colorFilter) return false;
    return true;
  });
}

function resolveUnitFilterLabel(
  units: UnitOption[],
  activeFilterUnit: number | null,
  currentUnitLabel: string
): string {
  const filterUnitObj =
    activeFilterUnit !== null
      ? units.find((u) => u.unitIndex === activeFilterUnit)
      : null;
  return filterUnitObj?.displayLabel || currentUnitLabel;
}

function buildMergedHighlightsTitle(
  locale: "vi" | "en",
  activeFilterUnit: number | null,
  filterLabel: string,
  count: number
): string {
  if (activeFilterUnit !== null) {
    return locale === "vi"
      ? `Tổng hợp Highlight — ${filterLabel}`
      : `Merged Highlights — ${filterLabel}`;
  }
  return locale === "vi"
    ? `Tổng hợp Highlight (${count} đoạn)`
    : `Merged Highlights (${count} passages)`;
}

function formatHighlightError(
  err: unknown,
  locale: "vi" | "en",
  viFallback: string,
  enFallback: string
): string {
  if (err instanceof Error) return err.message;
  return locale === "vi" ? viFallback : enFallback;
}

export function useHighlightActions({
  setActionError, locale, documentId, onLocalNotesChange, setNoteNavStack, setEditingNote,
  setEditorSessionId, setEditorActive, unitFilterMode, currentUnit, notes, highlights,
  colorFilter, merging, setMerging, units, currentUnitLabel, synthesizing, setSynthesizing,
}: UseHighlightActionsArgs) {
  const openCreatedNote = (note: NoteItem) => {
    onLocalNotesChange((prev) => [note, ...prev]);
    setNoteNavStack([]);
    setEditingNote(note);
    setEditorSessionId((s) => s + 1);
    setEditorActive(true);
  };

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
      openCreatedNote(note);
    } catch (err) {
      setActionError(
        formatHighlightError(
          err,
          locale,
          "Không thể chuyển highlight thành ghi chú.",
          "Failed to convert highlight to note."
        )
      );
    }
  };

  const activeFilterUnit =
    unitFilterMode === "current"
      ? currentUnit
      : typeof unitFilterMode === "number"
        ? unitFilterMode
        : null;

  const noteCountsByUnit = useMemo(() => countItemsByUnit(notes), [notes]);
  const highlightCountsByUnit = useMemo(() => countItemsByUnit(highlights), [highlights]);

  const handleMergeHighlights = async () => {
    const targets = filterTargetHighlights(highlights, activeFilterUnit, colorFilter);
    if (targets.length === 0 || merging) return;

    setMerging(true);
    setActionError(null);
    try {
      const md = mergeHighlightsToMarkdown(targets, locale);
      const filterLabel = resolveUnitFilterLabel(units, activeFilterUnit, currentUnitLabel);
      const title = buildMergedHighlightsTitle(locale, activeFilterUnit, filterLabel, targets.length);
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
      openCreatedNote(note);
    } catch (err) {
      setActionError(
        formatHighlightError(err, locale, "Không thể gộp highlight.", "Failed to merge highlights.")
      );
    } finally {
      setMerging(false);
    }
  };

  const handleAiSynthesizeHighlights = async () => {
    const targets = filterTargetHighlights(highlights, activeFilterUnit, colorFilter);
    if (targets.length === 0 || synthesizing) return;

    setSynthesizing(true);
    setActionError(null);
    try {
      const filterLabel = resolveUnitFilterLabel(units, activeFilterUnit, currentUnitLabel);
      const data = await runNoteAiApi({
        action: "synthesize_highlights",
        documentId,
        unitIndex: activeFilterUnit,
        unitLabel: activeFilterUnit !== null ? filterLabel : "",
        highlightColor: colorFilter !== "all" ? (colorFilter as HighlightColor) : "all",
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
      openCreatedNote(note);
    } catch (err) {
      setActionError(err instanceof Error ? err.message : "AI synthesis failed");
    } finally {
      setSynthesizing(false);
    }
  };

  return {
    activeFilterUnit, noteCountsByUnit, highlightCountsByUnit, handleAiSynthesizeHighlights,
    handleMergeHighlights, handleConvertHighlightToNote,
  };
}
