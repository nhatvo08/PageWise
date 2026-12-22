import { useCallback } from "react";
import { getUnitOption, type UnitOption } from "@/lib/learning/units";
import type { NoteItem, NoteSourceType } from "@/contracts";
import type { SupportedFileType } from "@/lib/adapters/types";

interface UseStudyNotesArgs {
  units: UnitOption[];
  docFileType: SupportedFileType;
  locale: "vi" | "en";
  docId: string;
  setNotes: React.Dispatch<React.SetStateAction<NoteItem[]>>;
  notes: NoteItem[];
}

export function useStudyNotes({ units, docFileType, locale, docId, setNotes, notes }: UseStudyNotesArgs) {
  const handleSaveToNote = useCallback(
    async (payload: {
      title: string;
      content: string;
      unitIndex: number | null;
      sourceType: NoteSourceType;
      tags?: string[];
      properties?: Record<string, string>;
    }): Promise<NoteItem | null> => {
      const targetUnit = payload.unitIndex;
      const unitLabel =
        targetUnit !== null
          ? getUnitOption(units, targetUnit, docFileType, locale).displayLabel
          : "";

      const res = await fetch("/api/notes", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          documentId: docId,
          title: payload.title,
          content: payload.content,
          category: payload.sourceType === "summary" ? "key_idea" : "general",
          tags: payload.tags,
          properties: payload.properties,
          unitIndex: targetUnit,
          unitLabel,
          sourceType: payload.sourceType,
        }),
      });
      if (!res.ok) return null;
      const data = await res.json();
      if (data.note) {
        setNotes((prev) => [data.note, ...prev]);
        return data.note as NoteItem;
      }
      return null;
    },
    [units, docFileType, locale, docId, setNotes]
  );

  const handleAppendToNote = useCallback(
    async (payload: {
      noteId: string;
      content: string;
      tags?: string[];
      properties?: Record<string, string>;
    }): Promise<NoteItem | null> => {
      const target = notes.find((n) => n.id === payload.noteId);
      const mergedTags = (() => {
        const base = target?.tags || [];
        const extras = payload.tags || [];
        const seen = new Set(base.map((tg) => tg.toLowerCase()));
        const out = [...base];
        for (const tg of extras) {
          const clean = tg.trim().replace(/^#/, "");
          if (clean && !seen.has(clean.toLowerCase())) {
            seen.add(clean.toLowerCase());
            out.push(clean);
          }
        }
        return out;
      })();

      const mergedProperties = {
        ...(target?.properties || {}),
        ...(payload.properties || {}),
      };

      const res = await fetch(`/api/notes/${payload.noteId}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          content: payload.content,
          tags: mergedTags,
          properties: mergedProperties,
        }),
      });
      if (!res.ok) return null;
      const data = await res.json();
      if (data.note) {
        const updated = data.note as NoteItem;
        setNotes((prev) =>
          prev.map((n) => (n.id === updated.id ? updated : n))
        );
        return updated;
      }
      return null;
    },
    [notes, setNotes]
  );

  return { handleSaveToNote, handleAppendToNote };
}
