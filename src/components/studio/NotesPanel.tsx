"use client";

import { useState, useEffect, useMemo, useRef, useCallback } from "react";
import {
  MapPin,
  Trash2,
  Download,
  Layers,
  Highlighter,
  Check,
  Pencil,
  Plus,
  Search,
  Pin,
  Globe,
  StickyNote,
  Copy,
  FilePlus2,
  RotateCcw,
  Sparkles,
  BookOpen,
  Combine,
  X,
} from "lucide-react";
import { useApp } from "@/components/providers/AppProvider";
import { NoteMarkdown } from "@/components/studio/NoteMarkdown";
import { NoteEditor } from "@/components/studio/NoteEditor";
import { UnitPicker } from "@/components/viewer/UnitPicker";
import type { UnitOption } from "@/lib/learning/units";
import {
  NOTE_CATEGORY_META,
  mergeHighlightsToMarkdown,
} from "@/lib/learning/note-templates";
import type {
  HighlightColor,
  HighlightItem,
  NoteCategory,
  NoteItem,
} from "@/components/viewer/types";

const COLOR_SWATCH: Record<HighlightColor, string> = {
  yellow: "#facc15",
  green: "#4ade80",
  blue: "#60a5fa",
  pink: "#f472b6",
  purple: "#a78bfa",
};

interface PendingDelete {
  kind: "note" | "highlight";
  item: NoteItem | HighlightItem;
  timerId: ReturnType<typeof setTimeout>;
}

interface NotesPanelProps {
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
  onClearOpenNote?: () => void;
  onClearEditing: () => void;
  onRefreshHighlights: () => void;
  onRefreshNotes: () => void;
  onLocalHighlightsChange: React.Dispatch<React.SetStateAction<HighlightItem[]>>;
  onLocalNotesChange: React.Dispatch<React.SetStateAction<NoteItem[]>>;
  onNavigate: (unitIndex: number, snippet?: string) => void;
  onCreateFlashcardFromHighlight: (hl: HighlightItem) => void;
  onCreateFlashcardFromNote: (note: NoteItem) => void;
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
  onClearOpenNote,
  onClearEditing,
  onRefreshHighlights,
  onRefreshNotes,
  onLocalHighlightsChange,
  onLocalNotesChange,
  onNavigate,
  onCreateFlashcardFromHighlight,
  onCreateFlashcardFromNote,
}: NotesPanelProps) {
  const { t, locale } = useApp();

  // Filters
  const [searchQuery, setSearchQuery] = useState("");
  const [typeFilter, setTypeFilter] = useState<"all" | "notes" | "highlights">(
    "all"
  );
  // null = all units, "current" = follow active reading unit, number = specific chosen unit
  const [unitFilterMode, setUnitFilterMode] = useState<
    "all" | "current" | number
  >("all");
  const [pinnedOnly, setPinnedOnly] = useState(false);
  const [categoryFilter, setCategoryFilter] = useState<string>("all");
  const [colorFilter, setColorFilter] = useState<string>("all");
  const [tagFilter, setTagFilter] = useState<string>("");

  // Highlight inline note editing
  const [activeEditHlId, setActiveEditHlId] = useState<string | null>(null);
  const [draftHlNote, setDraftHlNote] = useState("");

  // Standalone note Detail View editor
  const [editorActive, setEditorActive] = useState(false);
  const [editingNote, setEditingNote] = useState<NoteItem | null>(null);
  const [editorDefaultUnit, setEditorDefaultUnit] = useState<number | null>(
    null
  );

  // Export dropdown & copy states
  const [showExportMenu, setShowExportMenu] = useState(false);
  const [copiedId, setCopiedId] = useState<string | null>(null);
  const [merging, setMerging] = useState(false);

  // Undo delete toast
  const [pendingDelete, setPendingDelete] = useState<PendingDelete | null>(null);
  const pendingDeleteRef = useRef<PendingDelete | null>(null);
  pendingDeleteRef.current = pendingDelete;

  const commitDeleteNow = useCallback((pd: PendingDelete) => {
    clearTimeout(pd.timerId);
    const url =
      pd.kind === "note"
        ? `/api/notes/${pd.item.id}`
        : `/api/highlights/${pd.item.id}`;
    fetch(url, { method: "DELETE" }).catch(() => {});
  }, []);

  // Flush pending delete on unmount
  useEffect(() => {
    return () => {
      if (pendingDeleteRef.current) {
        commitDeleteNow(pendingDeleteRef.current);
      }
    };
  }, [commitDeleteNow]);

  // Open highlight note editor when triggered from reader popover
  useEffect(() => {
    if (editingHighlightId) {
      const target = highlights.find((h) => h.id === editingHighlightId);
      if (target) {
        setEditorActive(false);
        setActiveEditHlId(target.id);
        setDraftHlNote(target.note || "");
      }
      onClearEditing();
    }
  }, [editingHighlightId, highlights, onClearEditing]);

  // Quick Capture shortcut (Alt+N) or "+ Ghi chú" button on a specific section
  const lastCaptureRef = useRef(quickCaptureNonce);
  useEffect(() => {
    if (quickCaptureNonce > 0 && quickCaptureNonce !== lastCaptureRef.current) {
      lastCaptureRef.current = quickCaptureNonce;
      setEditingNote(null);
      setEditorDefaultUnit(quickCaptureUnit ?? currentUnit);
      setEditorActive(true);
    }
  }, [quickCaptureNonce, quickCaptureUnit, currentUnit]);

  // Open a specific note when requested (e.g. after saving from AI Chat)
  useEffect(() => {
    if (openNoteId) {
      const target = notes.find((n) => n.id === openNoteId);
      if (target) {
        setEditingNote(target);
        setEditorActive(true);
      }
      onClearOpenNote?.();
    }
  }, [openNoteId, notes, onClearOpenNote]);

  const scheduleUndoableDelete = (
    kind: "note" | "highlight",
    item: NoteItem | HighlightItem
  ) => {
    if (pendingDeleteRef.current) {
      commitDeleteNow(pendingDeleteRef.current);
    }

    if (kind === "note") {
      onLocalNotesChange((prev) => prev.filter((n) => n.id !== item.id));
    } else {
      onLocalHighlightsChange((prev) => prev.filter((h) => h.id !== item.id));
    }

    const timerId = setTimeout(() => {
      const url =
        kind === "note" ? `/api/notes/${item.id}` : `/api/highlights/${item.id}`;
      fetch(url, { method: "DELETE" }).catch(() => {});
      setPendingDelete((curr) =>
        curr && curr.item.id === item.id ? null : curr
      );
    }, 5000);

    setPendingDelete({ kind, item, timerId });
  };

  const handleUndoDelete = () => {
    if (!pendingDelete) return;
    clearTimeout(pendingDelete.timerId);
    if (pendingDelete.kind === "note") {
      const restored = pendingDelete.item as NoteItem;
      onLocalNotesChange((prev) => [
        restored,
        ...prev.filter((n) => n.id !== restored.id),
      ]);
    } else {
      const restored = pendingDelete.item as HighlightItem;
      onLocalHighlightsChange((prev) => [
        restored,
        ...prev.filter((h) => h.id !== restored.id),
      ]);
    }
    setPendingDelete(null);
  };

  const handleSaveHlNote = async (id: string) => {
    const noteText = draftHlNote;
    setActiveEditHlId(null);
    onLocalHighlightsChange((prev) =>
      prev.map((h) => (h.id === id ? { ...h, note: noteText } : h))
    );
    await fetch(`/api/highlights/${id}`, {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ note: noteText }),
    });
    onRefreshHighlights();
  };

  const handleChangeHlColor = async (id: string, color: HighlightColor) => {
    onLocalHighlightsChange((prev) =>
      prev.map((h) => (h.id === id ? { ...h, color } : h))
    );
    await fetch(`/api/highlights/${id}`, {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ color }),
    });
  };

  const handleTogglePin = async (note: NoteItem) => {
    const nextPinned = !note.isPinned;
    onLocalNotesChange((prev) =>
      prev.map((n) => (n.id === note.id ? { ...n, isPinned: nextPinned } : n))
    );
    await fetch(`/api/notes/${note.id}`, {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ isPinned: nextPinned }),
    });
  };

  const handleNoteSaved = useCallback(
    (saved: NoteItem, isNew: boolean) => {
      onLocalNotesChange((prev) => {
        if (isNew) {
          return [saved, ...prev.filter((n) => n.id !== saved.id)];
        }
        return prev.map((n) => (n.id === saved.id ? saved : n));
      });
      setEditingNote(saved);
    },
    [onLocalNotesChange]
  );

  const handleConvertHighlightToNote = async (hl: HighlightItem) => {
    const md = mergeHighlightsToMarkdown([hl], locale);
    const title =
      locale === "vi"
        ? `Ghi chú từ ${hl.unitLabel || `Mục ${hl.unitIndex}`}`
        : `Note from ${hl.unitLabel || `Section ${hl.unitIndex}`}`;
    const res = await fetch("/api/notes", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        documentId,
        title,
        content: md,
        category: "key_idea",
        unitIndex: hl.unitIndex,
        unitLabel: hl.unitLabel,
        sourceType: "merged_highlights",
      }),
    });
    if (res.ok) {
      const data = await res.json();
      if (data.note) {
        onLocalNotesChange((prev) => [data.note, ...prev]);
        setEditingNote(data.note);
        setEditorActive(true);
      }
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
    const targets =
      activeFilterUnit !== null
        ? highlights.filter((h) => h.unitIndex === activeFilterUnit)
        : highlights;
    if (targets.length === 0 || merging) return;

    setMerging(true);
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

      const res = await fetch("/api/notes", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          documentId,
          title,
          content: md,
          category: "key_idea",
          tags: ["highlights"],
          unitIndex: activeFilterUnit,
          unitLabel: activeFilterUnit !== null ? filterLabel : "",
          sourceType: "merged_highlights",
        }),
      });
      if (res.ok) {
        const data = await res.json();
        if (data.note) {
          onLocalNotesChange((prev) => [data.note, ...prev]);
          setEditingNote(data.note);
          setEditorActive(true);
        }
      }
    } finally {
      setMerging(false);
    }
  };

  const handleCopyAllMarkdown = async () => {
    setShowExportMenu(false);
    const res = await fetch(
      `/api/export?documentId=${documentId}&format=markdown&include=all`
    );
    if (res.ok) {
      const text = await res.text();
      await navigator.clipboard.writeText(text);
      setCopiedId("__all__");
      setTimeout(() => setCopiedId(null), 1800);
    }
  };

  const handleCopySingleNote = (note: NoteItem) => {
    const lines: string[] = [];
    if (note.title) lines.push(`# ${note.title}`, "");
    if (note.unitLabel) lines.push(`*${note.unitLabel}*`);
    if (note.tags.length > 0) lines.push(note.tags.map((x) => `#${x}`).join(" "));
    if (lines.length > 0) lines.push("");
    lines.push(note.content);
    navigator.clipboard.writeText(lines.join("\n").trim());
    setCopiedId(note.id);
    setTimeout(() => setCopiedId(null), 1800);
  };

  const allTags = useMemo(() => {
    const set = new Set<string>();
    for (const n of notes) {
      for (const tg of n.tags) set.add(tg);
    }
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
          const hay = `${n.title} ${n.content} ${n.tags.join(" ")} ${n.unitLabel}`.toLowerCase();
          if (!hay.includes(q)) return false;
        }
        return true;
      })
      .sort(
        (a, b) =>
          Number(b.isPinned) - Number(a.isPinned) || b.updatedAt - a.updatedAt
      );
  }, [
    notes,
    typeFilter,
    activeFilterUnit,
    pinnedOnly,
    categoryFilter,
    tagFilter,
    q,
  ]);

  const filteredHighlights = useMemo(() => {
    if (typeFilter === "notes" || pinnedOnly || tagFilter || categoryFilter !== "all") {
      return [];
    }
    return highlights.filter((h) => {
      if (activeFilterUnit !== null && h.unitIndex !== activeFilterUnit)
        return false;
      if (colorFilter !== "all" && h.color !== colorFilter) return false;
      if (q) {
        const hay = `${h.selectedText} ${h.note} ${h.unitLabel}`.toLowerCase();
        if (!hay.includes(q)) return false;
      }
      return true;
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
  ]);

  // Detail View Editor
  if (editorActive) {
    return (
      <NoteEditor
        key={editingNote?.id || `new-${quickCaptureNonce}-${editorDefaultUnit ?? "cur"}`}
        documentId={documentId}
        initialNote={editingNote}
        units={units}
        defaultUnitIndex={editingNote ? undefined : editorDefaultUnit ?? currentUnit}
        currentUnit={currentUnit}
        currentUnitLabel={currentUnitLabel}
        onBack={() => {
          setEditorActive(false);
          setEditingNote(null);
          setEditorDefaultUnit(null);
          onRefreshNotes();
        }}
        onSaved={handleNoteSaved}
        onDelete={(note) => scheduleUndoableDelete("note", note)}
        onNavigate={(u) => onNavigate(u)}
        onCreateFlashcardFromNote={onCreateFlashcardFromNote}
      />
    );
  }

  const totalShown = filteredNotes.length + filteredHighlights.length;

  return (
    <div className="relative flex h-full flex-col">
      {/* Top Toolbar: New Note + Search + Actions */}
      <div
        className="border-b px-3 py-2.5 space-y-2 shrink-0"
        style={{
          backgroundColor: "var(--bg-secondary)",
          borderColor: "var(--border-subtle)",
        }}
      >
        <div className="flex items-center gap-1.5">
          <button
            type="button"
            onClick={() => {
              setEditingNote(null);
              setEditorDefaultUnit(
                typeof unitFilterMode === "number" ? unitFilterMode : currentUnit
              );
              setEditorActive(true);
            }}
            className="inline-flex items-center gap-1 rounded-lg px-2.5 py-1.5 text-xs font-semibold cursor-pointer shrink-0 hover:opacity-90"
            style={{
              backgroundColor: "var(--accent)",
              color: "var(--accent-foreground)",
            }}
            title={`${t("newNote")} (Alt+N)`}
          >
            <Plus className="h-3.5 w-3.5" />
            <span>{t("newNote")}</span>
          </button>

          <div
            className="flex flex-1 items-center gap-1.5 rounded-lg border px-2 py-1"
            style={{
              backgroundColor: "var(--bg-primary)",
              borderColor: "var(--border-subtle)",
            }}
          >
            <Search
              className="h-3.5 w-3.5 shrink-0"
              style={{ color: "var(--text-muted)" }}
            />
            <input
              type="text"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder={t("searchNotesPlaceholder")}
              className="w-full bg-transparent text-xs outline-none"
            />
            {searchQuery && (
              <button
                type="button"
                onClick={() => setSearchQuery("")}
                className="cursor-pointer opacity-60 hover:opacity-100"
              >
                <X className="h-3 w-3" />
              </button>
            )}
          </div>

          {highlights.length > 0 && (
            <button
              type="button"
              disabled={merging}
              onClick={handleMergeHighlights}
              className="inline-flex items-center gap-1 rounded-lg border px-2 py-1.5 text-[11px] font-medium cursor-pointer hover:opacity-80 shrink-0 disabled:opacity-50"
              style={{
                backgroundColor: "var(--bg-elevated)",
                borderColor: "var(--border-subtle)",
                color: "var(--text-secondary)",
              }}
              title={t("mergeHighlights")}
            >
              <Combine className="h-3.5 w-3.5" />
              <span className="hidden lg:inline">{t("mergeHighlights")}</span>
            </button>
          )}

          {/* Export / Copy Menu */}
          <div className="relative shrink-0">
            <button
              type="button"
              onClick={() => setShowExportMenu((v) => !v)}
              className="inline-flex items-center gap-1 rounded-lg border px-2 py-1.5 text-[11px] font-medium cursor-pointer hover:opacity-80"
              style={{
                backgroundColor: "var(--bg-elevated)",
                borderColor: "var(--border-subtle)",
                color: "var(--text-secondary)",
              }}
              title={t("exportNotes")}
            >
              {copiedId === "__all__" ? (
                <Check className="h-3.5 w-3.5 text-green-600" />
              ) : (
                <Download className="h-3.5 w-3.5" />
              )}
            </button>

            {showExportMenu && (
              <div
                className="absolute right-0 top-full z-30 mt-1 w-52 rounded-xl border p-1.5 shadow-lg space-y-0.5 text-xs"
                style={{
                  backgroundColor: "var(--bg-elevated)",
                  borderColor: "var(--border-subtle)",
                }}
              >
                <a
                  href={`/api/export?documentId=${documentId}&format=markdown&include=all`}
                  download
                  onClick={() => setShowExportMenu(false)}
                  className="flex items-center gap-2 rounded-lg px-2.5 py-1.5 hover:bg-[var(--bg-secondary)]"
                >
                  <Download className="h-3.5 w-3.5" />
                  <span>{t("exportAllMarkdown")}</span>
                </a>
                <a
                  href={`/api/export?documentId=${documentId}&format=markdown&include=notes`}
                  download
                  onClick={() => setShowExportMenu(false)}
                  className="flex items-center gap-2 rounded-lg px-2.5 py-1.5 hover:bg-[var(--bg-secondary)]"
                >
                  <StickyNote className="h-3.5 w-3.5" />
                  <span>{t("exportNotesOnlyMarkdown")}</span>
                </a>
                <a
                  href={`/api/export?documentId=${documentId}&format=markdown&include=highlights`}
                  download
                  onClick={() => setShowExportMenu(false)}
                  className="flex items-center gap-2 rounded-lg px-2.5 py-1.5 hover:bg-[var(--bg-secondary)]"
                >
                  <Highlighter className="h-3.5 w-3.5" />
                  <span>{t("exportHighlightsOnlyMarkdown")}</span>
                </a>
                <div
                  className="my-1 border-t"
                  style={{ borderColor: "var(--border-subtle)" }}
                />
                <button
                  type="button"
                  onClick={() => void handleCopyAllMarkdown()}
                  className="flex w-full items-center gap-2 rounded-lg px-2.5 py-1.5 text-left hover:bg-[var(--bg-secondary)] cursor-pointer"
                >
                  <Copy className="h-3.5 w-3.5" />
                  <span>{t("copyMarkdown")}</span>
                </button>
              </div>
            )}
          </div>
        </div>

        {/* Filter Row 1: Type + Current Unit + Pinned */}
        <div className="flex flex-wrap items-center gap-1 text-[11px]">
          {(
            [
              {
                key: "all",
                label: `${t("filterAll")} (${notes.length + highlights.length})`,
              },
              { key: "notes", label: `${t("filterNotesOnly")} (${notes.length})` },
              {
                key: "highlights",
                label: `${t("filterHighlightsOnly")} (${highlights.length})`,
              },
            ] as const
          ).map((tab) => (
            <button
              key={tab.key}
              type="button"
              onClick={() => setTypeFilter(tab.key)}
              className="rounded-md px-2 py-0.5 font-medium cursor-pointer transition-colors"
              style={{
                backgroundColor:
                  typeFilter === tab.key ? "var(--accent-soft)" : "transparent",
                color:
                  typeFilter === tab.key
                    ? "var(--accent)"
                    : "var(--text-secondary)",
              }}
            >
              {tab.label}
            </button>
          ))}

          <button
            type="button"
            onClick={() =>
              setUnitFilterMode((prev) =>
                prev === "current" ? "all" : "current"
              )
            }
            className="ml-auto inline-flex items-center gap-1 rounded-md border px-2 py-0.5 font-medium cursor-pointer"
            style={{
              backgroundColor:
                unitFilterMode === "current"
                  ? "var(--accent-soft)"
                  : "var(--bg-elevated)",
              borderColor:
                unitFilterMode === "current"
                  ? "var(--accent)"
                  : "var(--border-subtle)",
              color:
                unitFilterMode === "current"
                  ? "var(--accent)"
                  : "var(--text-secondary)",
            }}
            title={currentUnitLabel}
          >
            <MapPin className="h-2.5 w-2.5" />
            <span>{t("filterCurrentUnit")}</span>
          </button>

          {units.length > 1 && (
            <UnitPicker
              units={units}
              value={typeof unitFilterMode === "number" ? unitFilterMode : null}
              currentUnit={currentUnit}
              allowWholeDocument
              wholeDocumentLabel={
                locale === "vi" ? "Mọi trang/mục" : "All sections"
              }
              noteCounts={noteCountsByUnit}
              highlightCounts={highlightCountsByUnit}
              align="right"
              compact
              onChange={(u) => setUnitFilterMode(u === null ? "all" : u)}
            />
          )}

          {typeFilter !== "highlights" && (
            <button
              type="button"
              onClick={() => setPinnedOnly((v) => !v)}
              className="inline-flex items-center gap-1 rounded-md border px-2 py-0.5 font-medium cursor-pointer"
              style={{
                backgroundColor: pinnedOnly
                  ? "var(--accent-soft)"
                  : "var(--bg-elevated)",
                borderColor: pinnedOnly
                  ? "var(--accent)"
                  : "var(--border-subtle)",
                color: pinnedOnly ? "var(--accent)" : "var(--text-secondary)",
              }}
            >
              <Pin className="h-2.5 w-2.5" />
              <span>{t("filterPinnedOnly")}</span>
            </button>
          )}
        </div>

        {/* Filter Row 2: Categories / Colors / Tags */}
        <div className="flex flex-wrap items-center gap-1.5 text-[11px]">
          {typeFilter !== "highlights" && (
            <div className="flex flex-wrap items-center gap-1">
              <button
                type="button"
                onClick={() => setCategoryFilter("all")}
                className="rounded-full px-2 py-0.5 cursor-pointer"
                style={{
                  backgroundColor:
                    categoryFilter === "all"
                      ? "var(--bg-elevated)"
                      : "transparent",
                  color:
                    categoryFilter === "all"
                      ? "var(--text-primary)"
                      : "var(--text-muted)",
                }}
              >
                {t("allCategories")}
              </button>
              {(Object.keys(NOTE_CATEGORY_META) as NoteCategory[]).map((cat) => {
                const meta = NOTE_CATEGORY_META[cat];
                const active = categoryFilter === cat;
                return (
                  <button
                    key={cat}
                    type="button"
                    onClick={() =>
                      setCategoryFilter(active ? "all" : cat)
                    }
                    className="inline-flex items-center gap-1 rounded-full px-2 py-0.5 cursor-pointer"
                    style={{
                      backgroundColor: active
                        ? `color-mix(in srgb, ${meta.color} 18%, transparent)`
                        : "transparent",
                      color: active ? meta.color : "var(--text-secondary)",
                    }}
                  >
                    <span
                      className="h-2 w-2 rounded-full"
                      style={{ backgroundColor: meta.color }}
                    />
                    <span>{meta.label[locale]}</span>
                  </button>
                );
              })}
            </div>
          )}

          {typeFilter === "highlights" && (
            <div className="flex items-center gap-1">
              <button
                type="button"
                onClick={() => setColorFilter("all")}
                className="rounded-md px-2 py-0.5 font-medium cursor-pointer"
                style={{
                  backgroundColor:
                    colorFilter === "all" ? "var(--accent-soft)" : "transparent",
                  color:
                    colorFilter === "all"
                      ? "var(--accent)"
                      : "var(--text-secondary)",
                }}
              >
                {t("filterAllColors")}
              </button>
              {(Object.keys(COLOR_SWATCH) as HighlightColor[]).map((c) => (
                <button
                  key={c}
                  type="button"
                  onClick={() => setColorFilter(colorFilter === c ? "all" : c)}
                  className="h-4 w-4 rounded-full cursor-pointer transition-transform"
                  style={{
                    backgroundColor: COLOR_SWATCH[c],
                    transform: colorFilter === c ? "scale(1.25)" : "scale(1)",
                    outline:
                      colorFilter === c
                        ? "2px solid var(--text-primary)"
                        : "none",
                  }}
                />
              ))}
            </div>
          )}

          {allTags.length > 0 && typeFilter !== "highlights" && (
            <div className="flex flex-wrap items-center gap-1 ml-auto">
              {allTags.slice(0, 8).map((tg) => {
                const active = tagFilter === tg;
                return (
                  <button
                    key={tg}
                    type="button"
                    onClick={() => setTagFilter(active ? "" : tg)}
                    className="rounded-full border px-2 py-0.5 text-[10px] font-medium cursor-pointer"
                    style={{
                      backgroundColor: active
                        ? "var(--accent-soft)"
                        : "var(--bg-elevated)",
                      borderColor: active
                        ? "var(--accent)"
                        : "var(--border-subtle)",
                      color: active ? "var(--accent)" : "var(--text-secondary)",
                    }}
                  >
                    #{tg}
                  </button>
                );
              })}
            </div>
          )}
        </div>
      </div>

      {/* Unified Notes & Highlights List */}
      <div className="flex-1 overflow-y-auto p-3.5 space-y-3 pb-16">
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
              onClick={() => {
                setEditingNote(null);
                setEditorActive(true);
              }}
              className="inline-flex items-center gap-1.5 rounded-lg px-3 py-1.5 text-xs font-semibold cursor-pointer"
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
            {/* Standalone Lesson Notes */}
            {filteredNotes.map((note) => {
              const catMeta =
                NOTE_CATEGORY_META[note.category] || NOTE_CATEGORY_META.general;
              return (
                <div
                  key={note.id}
                  onClick={() => {
                    setEditingNote(note);
                    setEditorActive(true);
                  }}
                  className="rounded-xl border p-3 space-y-2 cursor-pointer transition-colors hover:border-[var(--border-strong)]"
                  style={{
                    backgroundColor: "var(--bg-elevated)",
                    borderColor: "var(--border-subtle)",
                    borderLeftWidth: "4px",
                    borderLeftColor: catMeta.color,
                  }}
                >
                  <div className="flex items-start justify-between gap-2">
                    <div className="flex flex-wrap items-center gap-1.5 min-w-0">
                      {note.isPinned && (
                        <Pin
                          className="h-3 w-3 shrink-0"
                          style={{ color: "var(--accent)" }}
                        />
                      )}
                      <span
                        className="rounded-md px-1.5 py-0.5 text-[10px] font-semibold"
                        style={{
                          backgroundColor: `color-mix(in srgb, ${catMeta.color} 16%, transparent)`,
                          color: catMeta.color,
                        }}
                      >
                        {catMeta.label[locale]}
                      </span>
                      {note.unitIndex !== null ? (
                        <button
                          type="button"
                          onClick={(e) => {
                            e.stopPropagation();
                            onNavigate(note.unitIndex!);
                          }}
                          className="inline-flex items-center gap-1 rounded-md px-1.5 py-0.5 text-[10px] font-semibold cursor-pointer hover:opacity-80"
                          style={{
                            backgroundColor: "var(--accent-soft)",
                            color: "var(--accent)",
                          }}
                        >
                          <MapPin className="h-2.5 w-2.5" />
                          <span>
                            {note.unitLabel || `Mục ${note.unitIndex}`}
                          </span>
                        </button>
                      ) : (
                        <span
                          className="inline-flex items-center gap-1 rounded-md px-1.5 py-0.5 text-[10px] font-medium"
                          style={{
                            backgroundColor: "var(--bg-secondary)",
                            color: "var(--text-muted)",
                          }}
                        >
                          <Globe className="h-2.5 w-2.5" />
                          <span>{t("noteScopeWholeBook")}</span>
                        </span>
                      )}
                      {note.sourceType === "ai_chat" && (
                        <span
                          className="inline-flex items-center gap-0.5 rounded-md px-1.5 py-0.5 text-[10px]"
                          style={{
                            backgroundColor: "var(--bg-secondary)",
                            color: "var(--text-muted)",
                          }}
                        >
                          <Sparkles className="h-2.5 w-2.5" />
                          <span>AI</span>
                        </span>
                      )}
                      {note.sourceType === "summary" && (
                        <span
                          className="inline-flex items-center gap-0.5 rounded-md px-1.5 py-0.5 text-[10px]"
                          style={{
                            backgroundColor: "var(--bg-secondary)",
                            color: "var(--text-muted)",
                          }}
                        >
                          <BookOpen className="h-2.5 w-2.5" />
                          <span>Summary</span>
                        </span>
                      )}
                    </div>

                    <div
                      className="flex items-center gap-0.5 shrink-0"
                      onClick={(e) => e.stopPropagation()}
                    >
                      <button
                        type="button"
                        onClick={() => void handleTogglePin(note)}
                        className="p-1 cursor-pointer hover:opacity-80"
                        style={{
                          color: note.isPinned
                            ? "var(--accent)"
                            : "var(--text-muted)",
                        }}
                        title={note.isPinned ? t("unpinNote") : t("pinNote")}
                      >
                        <Pin className="h-3.5 w-3.5" />
                      </button>
                      <button
                        type="button"
                        onClick={() => handleCopySingleNote(note)}
                        className="p-1 cursor-pointer hover:opacity-80"
                        style={{ color: "var(--text-secondary)" }}
                        title={t("copyMarkdown")}
                      >
                        {copiedId === note.id ? (
                          <Check className="h-3.5 w-3.5 text-green-600" />
                        ) : (
                          <Copy className="h-3.5 w-3.5" />
                        )}
                      </button>
                      <button
                        type="button"
                        onClick={() => onCreateFlashcardFromNote(note)}
                        className="p-1 cursor-pointer hover:opacity-80"
                        style={{ color: "var(--text-secondary)" }}
                        title={t("actionFlashcard")}
                      >
                        <Layers className="h-3.5 w-3.5" />
                      </button>
                      <button
                        type="button"
                        onClick={() => scheduleUndoableDelete("note", note)}
                        className="p-1 cursor-pointer hover:opacity-80"
                        style={{ color: "var(--danger)" }}
                        title={t("delete")}
                      >
                        <Trash2 className="h-3.5 w-3.5" />
                      </button>
                    </div>
                  </div>

                  {note.title && (
                    <h4 className="text-xs font-bold leading-snug">
                      {note.title}
                    </h4>
                  )}

                  {note.content && (
                    <div
                      className="max-h-36 overflow-hidden"
                      style={{ color: "var(--text-secondary)" }}
                    >
                      <NoteMarkdown
                        content={note.content}
                        onNavigate={(u) => onNavigate(u)}
                        compact
                      />
                    </div>
                  )}

                  {note.tags.length > 0 && (
                    <div className="flex flex-wrap items-center gap-1 pt-0.5">
                      {note.tags.map((tg) => (
                        <button
                          key={tg}
                          type="button"
                          onClick={(e) => {
                            e.stopPropagation();
                            setTagFilter(tagFilter === tg ? "" : tg);
                          }}
                          className="rounded-full px-1.5 py-0.5 text-[10px] font-medium cursor-pointer"
                          style={{
                            backgroundColor: "var(--bg-secondary)",
                            color: "var(--text-muted)",
                          }}
                        >
                          #{tg}
                        </button>
                      ))}
                    </div>
                  )}
                </div>
              );
            })}

            {/* Highlights */}
            {filteredHighlights.map((hl) => (
              <div
                key={hl.id}
                className="rounded-xl border p-3 space-y-2.5"
                style={{
                  backgroundColor: "var(--bg-elevated)",
                  borderColor: "var(--border-subtle)",
                  borderLeftWidth: "4px",
                  borderLeftColor: COLOR_SWATCH[hl.color] || COLOR_SWATCH.yellow,
                }}
              >
                <div className="flex items-center justify-between gap-2">
                  <button
                    type="button"
                    onClick={() => onNavigate(hl.unitIndex, hl.selectedText)}
                    className="inline-flex items-center gap-1 rounded-md px-1.5 py-0.5 text-[11px] font-semibold cursor-pointer hover:opacity-80"
                    style={{
                      backgroundColor: "var(--accent-soft)",
                      color: "var(--accent)",
                    }}
                  >
                    <MapPin className="h-3 w-3" />
                    <span>{hl.unitLabel || `Mục ${hl.unitIndex}`}</span>
                  </button>

                  <div className="flex items-center gap-1">
                    {(Object.keys(COLOR_SWATCH) as HighlightColor[]).map((c) => (
                      <button
                        key={c}
                        type="button"
                        onClick={() => void handleChangeHlColor(hl.id, c)}
                        className="h-3 w-3 rounded-full cursor-pointer opacity-70 hover:opacity-100"
                        style={{ backgroundColor: COLOR_SWATCH[c] }}
                      />
                    ))}
                    <button
                      type="button"
                      onClick={() => void handleConvertHighlightToNote(hl)}
                      className="ml-1 p-1 cursor-pointer hover:opacity-80"
                      style={{ color: "var(--text-secondary)" }}
                      title={t("convertToNote")}
                    >
                      <FilePlus2 className="h-3.5 w-3.5" />
                    </button>
                    <button
                      type="button"
                      onClick={() => onCreateFlashcardFromHighlight(hl)}
                      className="p-1 cursor-pointer hover:opacity-80"
                      style={{ color: "var(--text-secondary)" }}
                      title={t("actionFlashcard")}
                    >
                      <Layers className="h-3.5 w-3.5" />
                    </button>
                    <button
                      type="button"
                      onClick={() => {
                        setActiveEditHlId(hl.id);
                        setDraftHlNote(hl.note || "");
                      }}
                      className="p-1 cursor-pointer hover:opacity-80"
                      style={{ color: "var(--text-secondary)" }}
                      title={t("actionNote")}
                    >
                      <Pencil className="h-3.5 w-3.5" />
                    </button>
                    <button
                      type="button"
                      onClick={() => scheduleUndoableDelete("highlight", hl)}
                      className="p-1 cursor-pointer hover:opacity-80"
                      style={{ color: "var(--danger)" }}
                      title={t("delete")}
                    >
                      <Trash2 className="h-3.5 w-3.5" />
                    </button>
                  </div>
                </div>

                <blockquote
                  onClick={() => onNavigate(hl.unitIndex, hl.selectedText)}
                  className="text-xs leading-relaxed cursor-pointer line-clamp-5"
                  style={{ color: "var(--text-primary)" }}
                >
                  “{hl.selectedText}”
                </blockquote>

                {activeEditHlId === hl.id ? (
                  <div className="space-y-2 pt-1">
                    <textarea
                      rows={3}
                      value={draftHlNote}
                      onChange={(e) => setDraftHlNote(e.target.value)}
                      placeholder={t("notePlaceholder")}
                      className="w-full rounded-lg border px-2.5 py-1.5 text-xs font-mono outline-none"
                      style={{
                        backgroundColor: "var(--bg-primary)",
                        borderColor: "var(--border-subtle)",
                      }}
                    />
                    <div className="flex justify-end gap-1.5">
                      <button
                        type="button"
                        onClick={() => setActiveEditHlId(null)}
                        className="rounded-md border px-2.5 py-1 text-xs cursor-pointer"
                        style={{ borderColor: "var(--border-subtle)" }}
                      >
                        {t("cancel")}
                      </button>
                      <button
                        type="button"
                        onClick={() => void handleSaveHlNote(hl.id)}
                        className="inline-flex items-center gap-1 rounded-md px-2.5 py-1 text-xs font-medium cursor-pointer"
                        style={{
                          backgroundColor: "var(--accent)",
                          color: "var(--accent-foreground)",
                        }}
                      >
                        <Check className="h-3 w-3" />
                        <span>{t("save")}</span>
                      </button>
                    </div>
                  </div>
                ) : hl.note ? (
                  <div
                    className="rounded-lg px-2.5 py-2"
                    style={{
                      backgroundColor: "var(--bg-secondary)",
                      color: "var(--text-secondary)",
                    }}
                  >
                    <NoteMarkdown
                      content={hl.note}
                      onNavigate={(u) => onNavigate(u)}
                      compact
                    />
                  </div>
                ) : null}
              </div>
            ))}
          </>
        )}
      </div>

      {/* Undo Delete Toast */}
      {pendingDelete && (
        <div
          className="absolute bottom-3 left-3 right-3 z-30 flex items-center justify-between gap-2 rounded-xl border px-3.5 py-2.5 text-xs shadow-lg"
          style={{
            backgroundColor: "var(--bg-elevated)",
            borderColor: "var(--border-strong)",
          }}
        >
          <span>
            {pendingDelete.kind === "note"
              ? t("deletedNoteToast")
              : t("deletedHighlightToast")}
          </span>
          <button
            type="button"
            onClick={handleUndoDelete}
            className="inline-flex items-center gap-1 rounded-lg px-2.5 py-1 font-semibold cursor-pointer"
            style={{
              backgroundColor: "var(--accent-soft)",
              color: "var(--accent)",
            }}
          >
            <RotateCcw className="h-3 w-3" />
            <span>{t("undoDelete")}</span>
          </button>
        </div>
      )}

      {/* Hidden docTitle usage guard */}
      <span className="sr-only">{documentTitle}</span>
    </div>
  );
}
