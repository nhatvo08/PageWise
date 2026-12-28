"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { Plus, StickyNote, X } from "lucide-react";
import type { useApp } from "@/components/providers/AppProvider";
import type { HighlightColor, HighlightItem, NoteItem } from "@/contracts";
import { HighlightCard } from "./HighlightCard";
import { NoteCard } from "./NoteCard";
import type { NotesSortMode } from "./NotesFilterBar";

type Translator = ReturnType<typeof useApp>["t"];

export function useNotesPanelFilterState() {
  const [searchQuery, setSearchQuery] = useState("");
  const [typeFilter, setTypeFilter] = useState<"all" | "notes" | "highlights">(
    "all"
  );
  const [unitFilterMode, setUnitFilterMode] = useState<
    "all" | "current" | number
  >("all");
  const [pinnedOnly, setPinnedOnly] = useState(false);
  const [categoryFilter, setCategoryFilter] = useState<string>("all");
  const [colorFilter, setColorFilter] = useState<string>("all");
  const [tagFilter, setTagFilter] = useState<string>("");
  const [sortMode, setSortMode] = useState<NotesSortMode>("updated");

  const clearAllFilters = useCallback(() => {
    setTypeFilter("all");
    setUnitFilterMode("all");
    setPinnedOnly(false);
    setCategoryFilter("all");
    setColorFilter("all");
    setTagFilter("");
    setSearchQuery("");
  }, []);

  return {
    searchQuery,
    setSearchQuery,
    typeFilter,
    setTypeFilter,
    unitFilterMode,
    setUnitFilterMode,
    pinnedOnly,
    setPinnedOnly,
    categoryFilter,
    setCategoryFilter,
    colorFilter,
    setColorFilter,
    tagFilter,
    setTagFilter,
    sortMode,
    setSortMode,
    clearAllFilters,
  };
}

export function useNotesPanelSyncEffects({
  editingHighlightId,
  highlights,
  onClearEditing,
  clearAllFilters,
  quickCaptureNonce,
  quickCaptureUnit,
  currentUnit,
  openNoteId,
  notes,
  onClearOpenNote,
  setEditorActive,
  setNoteNavStack,
  setActiveEditHlId,
  setDraftHlNote,
  setEditingNote,
  setEditorSessionId,
  setEditorDefaultUnit,
}: {
  editingHighlightId: string | null;
  highlights: HighlightItem[];
  onClearEditing: () => void;
  clearAllFilters: () => void;
  quickCaptureNonce: number;
  quickCaptureUnit: number | null;
  currentUnit: number;
  openNoteId: string | null;
  notes: NoteItem[];
  onClearOpenNote?: () => void;
  setEditorActive: React.Dispatch<React.SetStateAction<boolean>>;
  setNoteNavStack: React.Dispatch<React.SetStateAction<NoteItem[]>>;
  setActiveEditHlId: React.Dispatch<React.SetStateAction<string | null>>;
  setDraftHlNote: React.Dispatch<React.SetStateAction<string>>;
  setEditingNote: React.Dispatch<React.SetStateAction<NoteItem | null>>;
  setEditorSessionId: React.Dispatch<React.SetStateAction<number>>;
  setEditorDefaultUnit: React.Dispatch<React.SetStateAction<number | null>>;
}) {
  useEffect(() => {
    if (!editingHighlightId) return;
    const target = highlights.find((h) => h.id === editingHighlightId);
    if (target) {
      clearAllFilters();
      setEditorActive(false);
      setNoteNavStack([]);
      setActiveEditHlId(target.id);
      setDraftHlNote(target.note || "");
      requestAnimationFrame(() => {
        const el = document.getElementById(`pw-hl-${target.id}`);
        el?.scrollIntoView({ behavior: "smooth", block: "center" });
      });
    }
    onClearEditing();
  }, [
    editingHighlightId,
    highlights,
    onClearEditing,
    clearAllFilters,
    setEditorActive,
    setNoteNavStack,
    setActiveEditHlId,
    setDraftHlNote,
  ]);

  const lastCaptureRef = useRef(0);
  useEffect(() => {
    if (quickCaptureNonce > 0 && quickCaptureNonce !== lastCaptureRef.current) {
      lastCaptureRef.current = quickCaptureNonce;
      setNoteNavStack([]);
      setEditingNote(null);
      setEditorSessionId((s) => s + 1);
      setEditorDefaultUnit(quickCaptureUnit ?? currentUnit);
      setEditorActive(true);
    }
  }, [
    quickCaptureNonce,
    quickCaptureUnit,
    currentUnit,
    setNoteNavStack,
    setEditingNote,
    setEditorSessionId,
    setEditorDefaultUnit,
    setEditorActive,
  ]);

  useEffect(() => {
    if (!openNoteId) return;
    const target = notes.find((n) => n.id === openNoteId);
    if (target) {
      setNoteNavStack([]);
      setEditingNote(target);
      setEditorSessionId((s) => s + 1);
      setEditorActive(true);
      onClearOpenNote?.();
    }
  }, [
    openNoteId,
    notes,
    onClearOpenNote,
    setNoteNavStack,
    setEditingNote,
    setEditorSessionId,
    setEditorActive,
  ]);
}

export function NotesListView({
  actionError,
  onDismissError,
  filteredNotes,
  filteredHighlights,
  copiedId,
  tagFilter,
  activeEditHlId,
  draftHlNote,
  t,
  onOpenNewNote,
  onOpenNote,
  onNavigate,
  onTogglePin,
  onCopySingleNote,
  onCreateFlashcardFromNote,
  onDeepenNote,
  deepeningNoteId,
  onDeleteNote,
  onSelectTag,
  onDraftHlNoteChange,
  onStartEditHl,
  onCancelEditHl,
  onSaveHlNote,
  onChangeHlColor,
  onConvertHighlightToNote,
  onCreateFlashcardFromHighlight,
  onDeleteHighlight,
}: {
  actionError: string | null;
  onDismissError: () => void;
  filteredNotes: NoteItem[];
  filteredHighlights: HighlightItem[];
  copiedId: string | null;
  tagFilter: string;
  activeEditHlId: string | null;
  draftHlNote: string;
  t: Translator;
  onOpenNewNote: () => void;
  onOpenNote: (note: NoteItem) => void;
  onNavigate: (unitIndex: number, snippet?: string) => void;
  onTogglePin: (note: NoteItem) => void;
  onCopySingleNote: (note: NoteItem) => void;
  onCreateFlashcardFromNote: (note: NoteItem) => void;
  onDeepenNote?: (note: NoteItem) => void;
  deepeningNoteId?: string | null;
  onDeleteNote: (note: NoteItem) => void;
  onSelectTag: (tag: string) => void;
  onDraftHlNoteChange: (val: string) => void;
  onStartEditHl: (hl: HighlightItem) => void;
  onCancelEditHl: () => void;
  onSaveHlNote: (hlId: string) => void;
  onChangeHlColor: (hlId: string, color: HighlightColor) => void;
  onConvertHighlightToNote: (hl: HighlightItem) => void;
  onCreateFlashcardFromHighlight: (hl: HighlightItem) => void;
  onDeleteHighlight: (hl: HighlightItem) => void;
}) {
  const totalShown = filteredNotes.length + filteredHighlights.length;

  return (
    <div className="flex-1 overflow-y-auto p-3 space-y-2.5 pb-16">
      {actionError && (
        <div
          className="flex items-center justify-between gap-2 rounded-xl px-3 py-2 text-xs"
          style={{
            backgroundColor: "var(--danger-soft)",
            color: "var(--danger)",
          }}
        >
          <span>{actionError}</span>
          <button
            type="button"
            onClick={onDismissError}
            className="cursor-pointer shrink-0"
          >
            <X className="h-3.5 w-3.5" />
          </button>
        </div>
      )}

      {totalShown === 0 ? (
        <div className="py-12 text-center space-y-3">
          <StickyNote
            className="mx-auto h-7 w-7"
            style={{ color: "var(--text-muted)" }}
          />
          <p
            className="text-xs max-w-xs mx-auto"
            style={{ color: "var(--text-secondary)" }}
          >
            {t("notesEmpty")}
          </p>
          <button
            type="button"
            onClick={onOpenNewNote}
            className="inline-flex items-center gap-1.5 rounded-lg px-3 py-1.5 text-xs font-semibold cursor-pointer hover:opacity-90"
            style={{
              backgroundColor: "var(--accent)",
              color: "var(--accent-foreground)",
            }}
          >
            <Plus className="h-3.5 w-3.5" />
            <span>{t("newNote")}</span>
          </button>
        </div>
      ) : (
        <>
          {filteredNotes.map((note) => (
            <NoteCard
              key={note.id}
              note={note}
              copied={copiedId === note.id}
              onOpen={onOpenNote}
              onNavigate={(u) => onNavigate(u)}
              onTogglePin={onTogglePin}
              onCopy={onCopySingleNote}
              onCreateFlashcard={onCreateFlashcardFromNote}
              onDeepenNote={onDeepenNote}
              deepening={deepeningNoteId === note.id}
              onDelete={onDeleteNote}
              onSelectTag={(tg) => onSelectTag(tagFilter === tg ? "" : tg)}
            />
          ))}

          {filteredHighlights.map((hl) => (
            <HighlightCard
              key={hl.id}
              highlight={hl}
              isEditing={activeEditHlId === hl.id}
              draftNote={draftHlNote}
              onDraftNoteChange={onDraftHlNoteChange}
              onStartEdit={() => onStartEditHl(hl)}
              onCancelEdit={onCancelEditHl}
              onSaveNote={() => onSaveHlNote(hl.id)}
              onChangeColor={(c) => onChangeHlColor(hl.id, c)}
              onConvertToNote={() => onConvertHighlightToNote(hl)}
              onCreateFlashcard={() => onCreateFlashcardFromHighlight(hl)}
              onDelete={() => onDeleteHighlight(hl)}
              onNavigate={onNavigate}
            />
          ))}
        </>
      )}
    </div>
  );
}
