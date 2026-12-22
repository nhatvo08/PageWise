"use client";

import { useMemo } from "react";
import type { HighlightItem, NoteItem } from "@/contracts";
import { type NotesSortMode } from "./NotesFilterBar";

interface UseNoteFiltersArgs {
  documentId: string;
  setCopiedId: React.Dispatch<React.SetStateAction<string | null>>;
  notes: NoteItem[];
  searchQuery: string;
  typeFilter: 'highlights' | 'notes' | 'all';
  activeFilterUnit: number | null;
  pinnedOnly: boolean;
  categoryFilter: string;
  tagFilter: string;
  sortMode: NotesSortMode;
  locale: "vi" | "en";
  highlights: HighlightItem[];
  colorFilter: string;
}

export function useNoteFilters({
  documentId, setCopiedId, notes, searchQuery, typeFilter, activeFilterUnit, pinnedOnly,
  categoryFilter, tagFilter, sortMode, locale, highlights, colorFilter,
}: UseNoteFiltersArgs) {
  const handleCopyAllMarkdown = async () => {
    try {
      const res = await fetch(
        `/api/export?documentId=${documentId}&format=markdown&include=all`
      );
      if (res.ok && navigator.clipboard?.writeText) {
        await navigator.clipboard.writeText(await res.text());
        setCopiedId("__all__");
        setTimeout(() => setCopiedId(null), 1800);
      }
    } catch {
      // ignore clipboard errors on non-HTTPS origins
    }
  };

  const handleCopySingleNote = (note: NoteItem) => {
    const lines: string[] = [];
    if (note.title) lines.push(`# ${note.title}`, "");
    if (note.unitLabel) lines.push(`*${note.unitLabel}*`);
    if (note.tags.length > 0) lines.push(note.tags.map((x) => `#${x}`).join(" "));
    if (lines.length > 0) lines.push("");
    lines.push(note.content);
    if (!navigator.clipboard?.writeText) return;
    navigator.clipboard
      .writeText(lines.join("\n").trim())
      .then(() => {
        setCopiedId(note.id);
        setTimeout(() => setCopiedId(null), 1800);
      })
      .catch(() => {});
  };

  const allTags = useMemo(() => {
    const set = new Set<string>();
    for (const n of notes) for (const tg of n.tags) set.add(tg);
    return Array.from(set).sort();
  }, [notes]);

  const q = searchQuery.trim().toLowerCase();

  const filteredNotes = useMemo(() => {
    if (typeFilter === "highlights") return [];
    return notes
      .filter((n) => {
        if (activeFilterUnit !== null && n.unitIndex !== activeFilterUnit)
          return false;
        if (pinnedOnly && !n.isPinned) return false;
        if (categoryFilter !== "all" && n.category !== categoryFilter)
          return false;
        if (tagFilter && !n.tags.includes(tagFilter)) return false;
        if (q) {
          const hay =
            `${n.title} ${n.content} ${n.tags.join(" ")} ${n.unitLabel}`.toLowerCase();
          if (!hay.includes(q)) return false;
        }
        return true;
      })
      .sort((a, b) => {
        if (Number(b.isPinned) !== Number(a.isPinned)) {
          return Number(b.isPinned) - Number(a.isPinned);
        }
        if (sortMode === "created") return b.createdAt - a.createdAt;
        if (sortMode === "unit") {
          const au = a.unitIndex ?? Number.MAX_SAFE_INTEGER;
          const bu = b.unitIndex ?? Number.MAX_SAFE_INTEGER;
          return au - bu || b.updatedAt - a.updatedAt;
        }
        if (sortMode === "alpha") {
          return (a.title || "").localeCompare(b.title || "", locale);
        }
        return b.updatedAt - a.updatedAt;
      });
  }, [
    notes,
    typeFilter,
    activeFilterUnit,
    pinnedOnly,
    categoryFilter,
    tagFilter,
    q,
    sortMode,
    locale,
  ]);

  const filteredHighlights = useMemo(() => {
    if (
      typeFilter === "notes" ||
      pinnedOnly ||
      tagFilter ||
      categoryFilter !== "all"
    ) {
      return [];
    }
    return highlights
      .filter((h) => {
        if (activeFilterUnit !== null && h.unitIndex !== activeFilterUnit)
          return false;
        if (colorFilter !== "all" && h.color !== colorFilter) return false;
        if (q) {
          const hay = `${h.selectedText} ${h.note} ${h.unitLabel}`.toLowerCase();
          if (!hay.includes(q)) return false;
        }
        return true;
      })
      .sort((a, b) => {
        if (sortMode === "unit") {
          return a.unitIndex - b.unitIndex || a.createdAt - b.createdAt;
        }
        if (sortMode === "alpha") {
          return a.selectedText.localeCompare(b.selectedText, locale);
        }
        return b.createdAt - a.createdAt;
      });
  }, [
    highlights,
    typeFilter,
    pinnedOnly,
    tagFilter,
    categoryFilter,
    activeFilterUnit,
    colorFilter,
    q,
    sortMode,
    locale,
  ]);

  return {
    filteredNotes, filteredHighlights, allTags, handleCopyAllMarkdown, handleCopySingleNote,
  };
}
