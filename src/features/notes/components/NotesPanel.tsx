"use client";

import { useState, useEffect, useRef, useCallback } from "react";
import { Plus, StickyNote, X } from "lucide-react";
import { useApp } from "@/components/providers/AppProvider";
import type { UnitOption } from "@/lib/learning/units";
import type { HighlightItem, NoteItem } from "@/contracts";
import { useUndoDelete } from "../hooks/useUndoDelete";
import { NoteEditor } from "./NoteEditor";
import { NoteCard } from "./NoteCard";
import { HighlightCard } from "./HighlightCard";
import { NotesFilterBar, type NotesSortMode } from "./NotesFilterBar";
import { UndoDeleteToast } from "./UndoDeleteToast";
import { useNoteNavigation } from "./useNoteNavigation";
import { useHighlightActions } from "./useHighlightActions";
import { useNoteFilters } from "./useNoteFilters";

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

  const restoreNote = useCallback(
    (restored: NoteItem) =>
      onLocalNotesChange((prev) => [
        restored,
        ...prev.filter((n) => n.id !== restored.id),
      ]),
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
    onDeleteFailed: () => setActionError(t("noteDeleteFailed")),
  });

  const pendingDeletedNoteId =
    pendingDelete?.kind === "note" ? pendingDelete.item.id : null;

  const clearAllFilters = useCallback(() => {
    setTypeFilter("all");
    setUnitFilterMode("all");
    setPinnedOnly(false);
    setCategoryFilter("all");
    setColorFilter("all");
    setTagFilter("");
    setSearchQuery("");
  }, []);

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

  // Highlight-to-note click flow: clear conflicting filters & scroll card into view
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
  }, [editingHighlightId, highlights, onClearEditing, clearAllFilters]);

  // Start at 0 so a quick-capture request issued before this panel mounts
  // (lazy mount-once) is still consumed on its first effect run.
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
  }, [quickCaptureNonce, quickCaptureUnit, currentUnit]);

  // Only consume openNoteId once the note is found (prevents dropping deep links before notes load)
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
  }, [openNoteId, notes, onClearOpenNote]);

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
    setEditorSessionId, setEditorActive, unitFilterMode, currentUnit, notes, highlights,
    colorFilter, merging, setMerging, units, currentUnitLabel, synthesizing, setSynthesizing,
  });

  const {
    filteredNotes, filteredHighlights, allTags, handleCopyAllMarkdown, handleCopySingleNote,
  } = useNoteFilters({
    documentId, setCopiedId, notes, searchQuery, typeFilter, activeFilterUnit, pinnedOnly,
    categoryFilter, tagFilter, sortMode, locale, highlights, colorFilter,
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

  const totalShown = filteredNotes.length + filteredHighlights.length;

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
            searchQuery={searchQuery}
            typeFilter={typeFilter}
            unitFilterMode={unitFilterMode}
            pinnedOnly={pinnedOnly}
            categoryFilter={categoryFilter}
            colorFilter={colorFilter}
            tagFilter={tagFilter}
            sortMode={sortMode}
            copiedAll={copiedId === "__all__"}
            merging={merging}
            synthesizing={synthesizing}
            onSearchChange={setSearchQuery}
            onTypeFilterChange={setTypeFilter}
            onUnitFilterChange={setUnitFilterMode}
            onPinnedOnlyChange={setPinnedOnly}
            onCategoryFilterChange={setCategoryFilter}
            onColorFilterChange={setColorFilter}
            onTagFilterChange={setTagFilter}
            onSortModeChange={setSortMode}
            onClearAllFilters={clearAllFilters}
            onNewNote={openNewNote}
            onAiSynthesizeHighlights={() => void handleAiSynthesizeHighlights()}
            onMergeHighlights={() => void handleMergeHighlights()}
            onCopyAllMarkdown={() => void handleCopyAllMarkdown()}
          />

          {/* Unified List */}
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
                  onClick={() => setActionError(null)}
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
                  onClick={openNewNote}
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
                    onOpen={(n) => {
                      setNoteNavStack([]);
                      setEditingNote(n);
                      setEditorSessionId((s) => s + 1);
                      setEditorActive(true);
                    }}
                    onNavigate={(u) => onNavigate(u)}
                    onTogglePin={(n) => void handleTogglePin(n)}
                    onCopy={handleCopySingleNote}
                    onCreateFlashcard={onCreateFlashcardFromNote}
                    onDelete={(n) => handleScheduleDelete("note", n)}
                    onSelectTag={(tg) => setTagFilter(tagFilter === tg ? "" : tg)}
                  />
                ))}

                {filteredHighlights.map((hl) => (
                  <HighlightCard
                    key={hl.id}
                    highlight={hl}
                    isEditing={activeEditHlId === hl.id}
                    draftNote={draftHlNote}
                    onDraftNoteChange={setDraftHlNote}
                    onStartEdit={() => {
                      setActiveEditHlId(hl.id);
                      setDraftHlNote(hl.note || "");
                    }}
                    onCancelEdit={() => setActiveEditHlId(null)}
                    onSaveNote={() => void handleSaveHlNote(hl.id)}
                    onChangeColor={(c) => void handleChangeHlColor(hl.id, c)}
                    onConvertToNote={() => void handleConvertHighlightToNote(hl)}
                    onCreateFlashcard={() => onCreateFlashcardFromHighlight(hl)}
                    onDelete={() => handleScheduleDelete("highlight", hl)}
                    onNavigate={onNavigate}
                  />
                ))}
              </>
            )}
          </div>
        </>
      )}

      <UndoDeleteToast pendingDelete={pendingDelete} onUndo={undoDelete} />
      <span className="sr-only">{documentTitle}</span>
    </div>
  );
}
