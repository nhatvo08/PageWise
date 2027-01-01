"use client";

import { useState, useRef, useCallback } from "react";
import { useApp } from "@/components/providers/AppProvider";
import type { UnitOption } from "@/lib/learning/units";
import type { HighlightItem, NoteItem } from "@/contracts";
import { useUndoDelete } from "../hooks/useUndoDelete";
import { NoteEditor } from "./NoteEditor";
import { NotesFilterBar } from "./NotesFilterBar";
import { UndoDeleteToast } from "./UndoDeleteToast";
import { useNoteNavigation } from "./useNoteNavigation";
import { useHighlightActions } from "./useHighlightActions";
import { useNoteFilters } from "./useNoteFilters";
import {
  NotesListView,
  useNotesPanelFilterState,
  useNotesPanelSyncEffects,
} from "./NotesPanelParts";

export interface NotesPanelProps {
  documentId: string;
  documentTitle?: string;
  units: UnitOption[];
  currentUnit: number;
  currentUnitLabel: string;
  notes: NoteItem[];
  highlights: HighlightItem[];
  editingHighlightId: string | null;
  quickCaptureNonce?: number;
  quickCaptureUnit?: number | null;
  openNoteId?: string | null;
  isActiveTab?: boolean;
  onClearOpenNote?: () => void;
  onClearEditing: () => void;
  onRefreshHighlights: () => void;
  onRefreshNotes: () => void;
  onLocalHighlightsChange: React.Dispatch<React.SetStateAction<HighlightItem[]>>;
  onLocalNotesChange: React.Dispatch<React.SetStateAction<NoteItem[]>>;
  onNavigate: (unitIndex: number, snippet?: string) => void;
  onCreateFlashcardFromHighlight: (hl: HighlightItem) => void;
  onCreateFlashcardFromNote: (note: NoteItem) => void;
  onCreateFlashcardFromText?: (
    front: string,
    back: string,
    unitIndex: number
  ) => void;
  onFlashcardsGenerated?: () => void;
  onFeynmanCompleted?: () => void;
  onAskTutor?: (
    prompt: string,
    unitIndex: number,
    overrideScope?: "unit" | "book"
  ) => void;
}

function useNotesPanelDeepenAndDelete(params: {
  locale: "vi" | "en";
  noteDeleteFailedMsg: string;
  onLocalNotesChange: React.Dispatch<React.SetStateAction<NoteItem[]>>;
  onLocalHighlightsChange: React.Dispatch<React.SetStateAction<HighlightItem[]>>;
  setActionError: React.Dispatch<React.SetStateAction<string | null>>;
  setEditingNote: React.Dispatch<React.SetStateAction<NoteItem | null>>;
  setEditorSessionId: React.Dispatch<React.SetStateAction<number>>;
  setEditorActive: React.Dispatch<React.SetStateAction<boolean>>;
}) {
  const {
    locale,
    noteDeleteFailedMsg,
    onLocalNotesChange,
    onLocalHighlightsChange,
    setActionError,
    setEditingNote,
    setEditorSessionId,
    setEditorActive,
  } = params;
  const [deepeningNoteId, setDeepeningNoteId] = useState<string | null>(null);

  const restoreNote = useCallback(
    (restored: NoteItem) =>
      onLocalNotesChange((prev) => [restored, ...prev.filter((n) => n.id !== restored.id)]),
    [onLocalNotesChange]
  );

  const restoreHighlight = useCallback(
    (restored: HighlightItem) =>
      onLocalHighlightsChange((prev) => [
        restored,
        ...prev.filter((h) => h.id !== restored.id),
      ]),
    [onLocalHighlightsChange]
  );

  const { pendingDelete, scheduleDelete, undoDelete } = useUndoDelete({
    onRestoreNote: restoreNote,
    onRestoreHighlight: restoreHighlight,
    onDeleteFailed: () => setActionError(noteDeleteFailedMsg),
  });

  const handleScheduleDelete = (
    kind: "note" | "highlight",
    item: NoteItem | HighlightItem
  ) => {
    if (kind === "note") {
      onLocalNotesChange((prev) => prev.filter((n) => n.id !== item.id));
    } else {
      onLocalHighlightsChange((prev) => prev.filter((h) => h.id !== item.id));
    }
    scheduleDelete(kind, item);
  };

  const handleDeepenCompiledNote = useCallback(
    async (note: NoteItem) => {
      if (deepeningNoteId) return;
      setDeepeningNoteId(note.id);
      setActionError(null);
      try {
        const res = await fetch("/api/notes", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ action: "deepen_compiled_note", noteId: note.id, locale }),
        });
        const data = await res.json().catch(() => ({}));
        if (!res.ok) throw new Error(data.error || "Failed to deepen note");
        if (data.note) {
          onLocalNotesChange((prev) =>
            prev.map((n) => (n.id === data.note.id ? data.note : n))
          );
          setEditingNote(data.note);
          setEditorSessionId((s) => s + 1);
          setEditorActive(true);
        }
      } catch (err) {
        setActionError(err instanceof Error ? err.message : "Deepen failed");
      } finally {
        setDeepeningNoteId(null);
      }
    },
    [deepeningNoteId, locale, onLocalNotesChange, setActionError, setEditingNote, setEditorActive, setEditorSessionId]
  );

  return {
    pendingDelete,
    undoDelete,
    handleScheduleDelete,
    deepeningNoteId,
    handleDeepenCompiledNote,
  };
}

export function NotesPanel({
  documentId,
  documentTitle,
  units,
  currentUnit,
  currentUnitLabel,
  notes,
  highlights,
  editingHighlightId,
  quickCaptureNonce = 0,
  quickCaptureUnit = null,
  openNoteId = null,
  isActiveTab = true,
  onClearOpenNote,
  onClearEditing,
  onRefreshHighlights,
  onRefreshNotes,
  onLocalHighlightsChange,
  onLocalNotesChange,
  onNavigate,
  onCreateFlashcardFromHighlight,
  onCreateFlashcardFromNote,
  onCreateFlashcardFromText,
  onFlashcardsGenerated,
  onFeynmanCompleted,
  onAskTutor,
}: NotesPanelProps) {
  const { t, locale } = useApp();

  const filters = useNotesPanelFilterState();

  const [activeEditHlId, setActiveEditHlId] = useState<string | null>(null);
  const [draftHlNote, setDraftHlNote] = useState("");

  const [editorActive, setEditorActive] = useState(false);
  const editorActiveRef = useRef(editorActive);
  editorActiveRef.current = editorActive;
  const [editingNote, setEditingNote] = useState<NoteItem | null>(null);
  const [noteNavStack, setNoteNavStack] = useState<NoteItem[]>([]);
  const [editorSessionId, setEditorSessionId] = useState(0);
  const [editorDefaultUnit, setEditorDefaultUnit] = useState<number | null>(
    null
  );

  const [copiedId, setCopiedId] = useState<string | null>(null);
  const [merging, setMerging] = useState(false);
  const [synthesizing, setSynthesizing] = useState(false);
  const [actionError, setActionError] = useState<string | null>(null);

  const {
    pendingDelete,
    undoDelete,
    handleScheduleDelete,
    deepeningNoteId,
    handleDeepenCompiledNote,
  } = useNotesPanelDeepenAndDelete({
    locale,
    noteDeleteFailedMsg: t("noteDeleteFailed"),
    onLocalNotesChange,
    onLocalHighlightsChange,
    setActionError,
    setEditingNote,
    setEditorSessionId,
    setEditorActive,
  });

  const pendingDeletedNoteId =
    pendingDelete?.kind === "note" ? pendingDelete.item.id : null;

  useNotesPanelSyncEffects({
    editingHighlightId,
    highlights,
    onClearEditing,
    clearAllFilters: filters.clearAllFilters,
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
  });

  const {
    handleEditorBack, handleNoteSaved, handleOpenInPlaceNote, handleTogglePin,
    handleSaveHlNote, handleChangeHlColor,
  } = useNoteNavigation({
    draftHlNote, highlights, setActiveEditHlId, onLocalHighlightsChange, onRefreshHighlights,
    onLocalNotesChange, setActionError, locale, documentId, editorActiveRef, setEditingNote,
    editingNote, setNoteNavStack, setEditorSessionId, setEditorActive, noteNavStack,
    setEditorDefaultUnit, pendingDeletedNoteId, onRefreshNotes,
  });

  const {
    activeFilterUnit, noteCountsByUnit, highlightCountsByUnit, handleAiSynthesizeHighlights,
    handleMergeHighlights, handleConvertHighlightToNote,
  } = useHighlightActions({
    setActionError, locale, documentId, onLocalNotesChange, setNoteNavStack, setEditingNote,
    setEditorSessionId, setEditorActive, unitFilterMode: filters.unitFilterMode, currentUnit,
    notes, highlights, colorFilter: filters.colorFilter, merging, setMerging, units,
    currentUnitLabel, synthesizing, setSynthesizing,
  });

  const {
    filteredNotes, filteredHighlights, allTags, handleCopyAllMarkdown, handleCopySingleNote,
  } = useNoteFilters({
    documentId, setCopiedId, notes, searchQuery: filters.searchQuery, typeFilter: filters.typeFilter,
    activeFilterUnit, pinnedOnly: filters.pinnedOnly, categoryFilter: filters.categoryFilter,
    tagFilter: filters.tagFilter, sortMode: filters.sortMode, locale, highlights,
    colorFilter: filters.colorFilter,
  });

  const openNewNote = useCallback(() => {
    setNoteNavStack([]);
    setEditingNote(null);
    setEditorSessionId((s) => s + 1);
    setEditorDefaultUnit(activeFilterUnit ?? currentUnit);
    setEditorActive(true);
  }, [activeFilterUnit, currentUnit]);

  const prevNavNote =
    noteNavStack.length > 0 ? noteNavStack[noteNavStack.length - 1] : null;
  const backLabel = prevNavNote
    ? prevNavNote.title.trim() || t("untitledNote")
    : undefined;

  return (
    <div className="relative flex h-full flex-col overflow-hidden">
      {editorActive ? (
        <div className="flex-1 min-h-0">
          <NoteEditor
            key={`session-${editorSessionId}`}
            documentId={documentId}
            initialNote={editingNote}
            units={units}
            defaultUnitIndex={
              editingNote ? undefined : editorDefaultUnit ?? currentUnit
            }
            currentUnit={currentUnit}
            currentUnitLabel={currentUnitLabel}
            isActiveTab={isActiveTab}
            backLabel={backLabel}
            onBack={handleEditorBack}
            onSaved={handleNoteSaved}
            onDelete={(note) => handleScheduleDelete("note", note)}
            onNavigate={(u) => onNavigate(u)}
            onOpenInPlaceNote={handleOpenInPlaceNote}
            onCreateFlashcardFromNote={onCreateFlashcardFromNote}
            onCreateFlashcardFromText={onCreateFlashcardFromText}
            onFlashcardsGenerated={() => onFlashcardsGenerated?.()}
            onFeynmanCompleted={onFeynmanCompleted}
            onAskTutor={onAskTutor}
          />
        </div>
      ) : (
        <>
          <NotesFilterBar
            documentId={documentId}
            units={units}
            currentUnit={currentUnit}
            currentUnitLabel={currentUnitLabel}
            notesCount={notes.length}
            highlightsCount={highlights.length}
            allTags={allTags}
            noteCountsByUnit={noteCountsByUnit}
            highlightCountsByUnit={highlightCountsByUnit}
            searchQuery={filters.searchQuery}
            typeFilter={filters.typeFilter}
            unitFilterMode={filters.unitFilterMode}
            pinnedOnly={filters.pinnedOnly}
            categoryFilter={filters.categoryFilter}
            colorFilter={filters.colorFilter}
            tagFilter={filters.tagFilter}
            sortMode={filters.sortMode}
            copiedAll={copiedId === "__all__"}
            merging={merging}
            synthesizing={synthesizing}
            onSearchChange={filters.setSearchQuery}
            onTypeFilterChange={filters.setTypeFilter}
            onUnitFilterChange={filters.setUnitFilterMode}
            onPinnedOnlyChange={filters.setPinnedOnly}
            onCategoryFilterChange={filters.setCategoryFilter}
            onColorFilterChange={filters.setColorFilter}
            onTagFilterChange={filters.setTagFilter}
            onSortModeChange={filters.setSortMode}
            onClearAllFilters={filters.clearAllFilters}
            onNewNote={openNewNote}
            onAiSynthesizeHighlights={() => void handleAiSynthesizeHighlights()}
            onMergeHighlights={() => void handleMergeHighlights()}
            onCopyAllMarkdown={() => void handleCopyAllMarkdown()}
          />

          <NotesListView
            actionError={actionError}
            onDismissError={() => setActionError(null)}
            filteredNotes={filteredNotes}
            filteredHighlights={filteredHighlights}
            copiedId={copiedId}
            tagFilter={filters.tagFilter}
            activeEditHlId={activeEditHlId}
            draftHlNote={draftHlNote}
            t={t}
            onOpenNewNote={openNewNote}
            onOpenNote={(n) => {
              setNoteNavStack([]);
              setEditingNote(n);
              setEditorSessionId((s) => s + 1);
              setEditorActive(true);
            }}
            onNavigate={onNavigate}
            onTogglePin={(n) => void handleTogglePin(n)}
            onCopySingleNote={handleCopySingleNote}
            onCreateFlashcardFromNote={onCreateFlashcardFromNote}
            onDeepenNote={(n) => void handleDeepenCompiledNote(n)}
            deepeningNoteId={deepeningNoteId}
            onDeleteNote={(n) => handleScheduleDelete("note", n)}
            onSelectTag={filters.setTagFilter}
            onDraftHlNoteChange={setDraftHlNote}
            onStartEditHl={(hl) => {
              setActiveEditHlId(hl.id);
              setDraftHlNote(hl.note || "");
            }}
            onCancelEditHl={() => setActiveEditHlId(null)}
            onSaveHlNote={(hlId) => void handleSaveHlNote(hlId)}
            onChangeHlColor={(hlId, c) => void handleChangeHlColor(hlId, c)}
            onConvertHighlightToNote={(hl) =>
              void handleConvertHighlightToNote(hl)
            }
            onCreateFlashcardFromHighlight={onCreateFlashcardFromHighlight}
            onDeleteHighlight={(hl) => handleScheduleDelete("highlight", hl)}
          />
        </>
      )}

      <UndoDeleteToast pendingDelete={pendingDelete} onUndo={undoDelete} />
      <span className="sr-only">{documentTitle}</span>
    </div>
  );
}
