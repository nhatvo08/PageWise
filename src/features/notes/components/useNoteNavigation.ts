"use client";

import { useCallback } from "react";
import type { HighlightColor, HighlightItem, NoteItem } from "@/contracts";
import { updateNoteApi } from "../api";

interface UseNoteNavigationArgs {
  draftHlNote: string;
  highlights: HighlightItem[];
  setActiveEditHlId: React.Dispatch<React.SetStateAction<string | null>>;
  onLocalHighlightsChange: React.Dispatch<React.SetStateAction<HighlightItem[]>>;
  onRefreshHighlights: () => void;
  onLocalNotesChange: React.Dispatch<React.SetStateAction<NoteItem[]>>;
  setActionError: React.Dispatch<React.SetStateAction<string | null>>;
  locale: "vi" | "en";
  documentId: string;
  editorActiveRef: React.RefObject<boolean>;
  setEditingNote: React.Dispatch<React.SetStateAction<NoteItem | null>>;
  editingNote: NoteItem | null;
  setNoteNavStack: React.Dispatch<React.SetStateAction<NoteItem[]>>;
  setEditorSessionId: React.Dispatch<React.SetStateAction<number>>;
  setEditorActive: React.Dispatch<React.SetStateAction<boolean>>;
  noteNavStack: NoteItem[];
  setEditorDefaultUnit: React.Dispatch<React.SetStateAction<number | null>>;
  pendingDeletedNoteId: string | null;
  onRefreshNotes: () => void;
}

export function useNoteNavigation({
  draftHlNote, highlights, setActiveEditHlId, onLocalHighlightsChange, onRefreshHighlights,
  onLocalNotesChange, setActionError, locale, documentId, editorActiveRef, setEditingNote,
  editingNote, setNoteNavStack, setEditorSessionId, setEditorActive, noteNavStack,
  setEditorDefaultUnit, pendingDeletedNoteId, onRefreshNotes,
}: UseNoteNavigationArgs) {
  const handleSaveHlNote = async (id: string) => {
    const noteText = draftHlNote;
    const prevHighlights = highlights;
    setActiveEditHlId(null);
    onLocalHighlightsChange((prev) =>
      prev.map((h) => (h.id === id ? { ...h, note: noteText } : h))
    );
    try {
      const res = await fetch(`/api/highlights/${id}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ note: noteText }),
      });
      if (!res.ok) throw new Error("Failed to update highlight");
      onRefreshHighlights();
    } catch {
      onLocalHighlightsChange(prevHighlights);
    }
  };

  const handleChangeHlColor = async (id: string, color: HighlightColor) => {
    const prevHighlights = highlights;
    onLocalHighlightsChange((prev) =>
      prev.map((h) => (h.id === id ? { ...h, color } : h))
    );
    try {
      const res = await fetch(`/api/highlights/${id}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ color }),
      });
      if (!res.ok) throw new Error("Failed to update color");
    } catch {
      onLocalHighlightsChange(prevHighlights);
    }
  };

  const handleTogglePin = async (note: NoteItem) => {
    const prevPinned = note.isPinned;
    const nextPinned = !prevPinned;
    onLocalNotesChange((prev) =>
      prev.map((n) => (n.id === note.id ? { ...n, isPinned: nextPinned } : n))
    );
    try {
      await updateNoteApi(note.id, { isPinned: nextPinned });
    } catch {
      onLocalNotesChange((prev) =>
        prev.map((n) => (n.id === note.id ? { ...n, isPinned: prevPinned } : n))
      );
      setActionError(
        locale === "vi"
          ? "Không thể cập nhật trạng thái ghim."
          : "Failed to update pin status."
      );
    }
  };

  const handleNoteSaved = useCallback(
    (saved: NoteItem, isNew: boolean) => {
      // Only add to document notes list if the note belongs to this document
      if (saved.documentId === documentId) {
        onLocalNotesChange((prev) =>
          isNew
            ? [saved, ...prev.filter((n) => n.id !== saved.id)]
            : prev.map((n) => (n.id === saved.id ? saved : n))
        );
      }
      if (!editorActiveRef.current) return;
      setEditingNote((prev) => {
        if ((isNew && prev === null) || prev?.id === saved.id) {
          return saved;
        }
        return prev;
      });
    },
    [documentId, editorActiveRef, onLocalNotesChange, setEditingNote]
  );

  const handleOpenInPlaceNote = useCallback(
    (target: NoteItem) => {
      if (editingNote && editingNote.id !== target.id) {
        setNoteNavStack((prev) => [...prev.slice(-9), editingNote]);
      }
      setEditingNote(target);
      setEditorSessionId((s) => s + 1);
      setEditorActive(true);
    },
    [editingNote, setEditingNote, setEditorActive, setEditorSessionId, setNoteNavStack]
  );

  const handleEditorBack = useCallback(
    (skipRefresh?: boolean) => {
      if (noteNavStack.length > 0) {
        const previous = noteNavStack[noteNavStack.length - 1];
        setNoteNavStack((prev) => prev.slice(0, -1));
        setEditingNote(previous);
        setEditorSessionId((s) => s + 1);
        return;
      }
      setEditorActive(false);
      setEditingNote(null);
      setEditorDefaultUnit(null);
      // Avoid refreshing while an undo-delete is pending so deleted items don't flash back
      if (!skipRefresh && !pendingDeletedNoteId) {
        onRefreshNotes();
      }
    },
    [
      noteNavStack, onRefreshNotes, pendingDeletedNoteId, setEditingNote, setEditorActive,
      setEditorDefaultUnit, setEditorSessionId, setNoteNavStack,
    ]
  );

  return {
    handleEditorBack, handleNoteSaved, handleOpenInPlaceNote, handleTogglePin,
    handleSaveHlNote, handleChangeHlColor,
  };
}
