"use client";

import { useState, useEffect, useMemo, useRef, useCallback } from "react";
import { Plus, StickyNote, X } from "lucide-react";
import { useApp } from "@/components/providers/AppProvider";
import type { UnitOption } from "@/lib/learning/units";
import { mergeHighlightsToMarkdown } from "@/lib/learning/note-templates";
import type { HighlightColor, HighlightItem, NoteItem } from "@/contracts";
import { createNoteApi, runNoteAiApi, updateNoteApi } from "../api";
import { useUndoDelete } from "../hooks/useUndoDelete";
import { NoteEditor } from "./NoteEditor";
import { NoteCard } from "./NoteCard";
import { HighlightCard } from "./HighlightCard";
import { NotesFilterBar, type NotesSortMode } from "./NotesFilterBar";
import { UndoDeleteToast } from "./UndoDeleteToast";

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
    [documentId, onLocalNotesChange]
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
    [editingNote]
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
    [noteNavStack, onRefreshNotes, pendingDeletedNoteId]
  );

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
