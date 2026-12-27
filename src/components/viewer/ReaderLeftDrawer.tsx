"use client";

import { useMemo, useState } from "react";
import { useApp } from "@/components/providers/AppProvider";
import { TocSidebar } from "@/features/toc";
import type { TocItem } from "@/lib/adapters/types";
import type { UnitOption } from "@/lib/learning/units";
import type { BookmarkItem, HighlightColor, HighlightItem } from "./types";
import { ReaderBookmarks } from "./ReaderBookmarks";
import { DrawerTabHeader, ReaderHighlightsPanel } from "./ReaderLeftDrawerParts";

export type LeftDrawerTab = "toc" | "bookmarks" | "highlights";

interface ReaderLeftDrawerProps {
  activeTab: LeftDrawerTab;
  onChangeTab: (tab: LeftDrawerTab) => void;
  documentId: string;
  totalUnits: number;
  toc: TocItem[];
  units: UnitOption[];
  currentUnit: number;
  bookmarks: BookmarkItem[];
  highlights: HighlightItem[];
  noteCounts?: Map<number, number>;
  highlightCounts: Map<number, number>;
  bookmarkedUnits: Set<number>;
  unitMasteryMap?: Map<
    number,
    { status: "weak" | "developing" | "strong" | "untested"; masteryScore: number | null }
  >;
  onNavigate: (
    unitIndex: number,
    snippet?: string,
    opts?: { highlightId?: string }
  ) => void;
  onTocChange?: (nextToc: TocItem[]) => void;
  onQuizUnit?: (unitIndex: number) => void;
  onQuickNoteForUnit?: (unitIndex: number) => void;
  onUpdateBookmark: (
    id: string,
    patch: { title?: string; note?: string }
  ) => Promise<BookmarkItem | null>;
  onDeleteBookmark: (id: string) => Promise<void>;
  onClose: () => void;
}

export function ReaderLeftDrawer({
  activeTab,
  onChangeTab,
  documentId,
  totalUnits,
  toc,
  units,
  currentUnit,
  bookmarks,
  highlights,
  noteCounts,
  highlightCounts,
  bookmarkedUnits,
  unitMasteryMap,
  onNavigate,
  onTocChange,
  onQuizUnit,
  onQuickNoteForUnit,
  onUpdateBookmark,
  onDeleteBookmark,
  onClose,
}: ReaderLeftDrawerProps) {
  const { t } = useApp();

  const [editingBmId, setEditingBmId] = useState<string | null>(null);
  const [bmTitleDraft, setBmTitleDraft] = useState("");
  const [bmNoteDraft, setBmNoteDraft] = useState("");

  const [hlColorFilter, setHlColorFilter] = useState<HighlightColor | "all">("all");
  const [hlOnlyWithNote, setHlOnlyWithNote] = useState(false);
  const [hlQuery, setHlQuery] = useState("");

  const filteredHighlights = useMemo(() => {
    const q = hlQuery.trim().toLowerCase();
    return highlights.filter((h) => {
      if (hlColorFilter !== "all" && h.color !== hlColorFilter) return false;
      if (hlOnlyWithNote && !h.note.trim()) return false;
      if (
        q &&
        !h.selectedText.toLowerCase().includes(q) &&
        !h.note.toLowerCase().includes(q) &&
        !h.unitLabel.toLowerCase().includes(q)
      ) {
        return false;
      }
      return true;
    });
  }, [highlights, hlColorFilter, hlOnlyWithNote, hlQuery]);

  const startEditBookmark = (bm: BookmarkItem) => {
    setEditingBmId(bm.id);
    setBmTitleDraft(bm.title);
    setBmNoteDraft(bm.note);
  };

  const saveEditBookmark = async (bm: BookmarkItem) => {
    await onUpdateBookmark(bm.id, {
      title: bmTitleDraft.trim() || bm.unitLabel,
      note: bmNoteDraft.trim(),
    });
    setEditingBmId(null);
  };

  return (
    <aside
      className="w-72 shrink-0 border-r z-20 flex flex-col min-h-0"
      style={{
        backgroundColor: "var(--bg-secondary)",
        borderColor: "var(--border-subtle)",
      }}
    >
      <DrawerTabHeader
        activeTab={activeTab}
        onChangeTab={onChangeTab}
        bookmarksCount={bookmarks.length}
        highlightsCount={highlights.length}
        onClose={onClose}
        t={t}
      />

      {activeTab === "toc" ? (
        <TocSidebar
          embedded
          documentId={documentId}
          totalUnits={totalUnits}
          toc={toc}
          units={units}
          currentUnit={currentUnit}
          noteCounts={noteCounts}
          highlightCounts={highlightCounts}
          bookmarkedUnits={bookmarkedUnits}
          unitMasteryMap={unitMasteryMap}
          onNavigate={(u, snippet) => onNavigate(u, snippet)}
          onTocChange={onTocChange}
          onQuizUnit={onQuizUnit}
          onQuickNoteForUnit={onQuickNoteForUnit}
          onClose={onClose}
        />
      ) : activeTab === "bookmarks" ? (
        <ReaderBookmarks {...{
          bookmarks, t, currentUnit, editingBmId, bmTitleDraft, setBmTitleDraft, bmNoteDraft,
          setBmNoteDraft, setEditingBmId, saveEditBookmark, onNavigate, startEditBookmark,
          onDeleteBookmark,
        }} />
      ) : (
        <ReaderHighlightsPanel
          highlights={highlights}
          filteredHighlights={filteredHighlights}
          hlQuery={hlQuery}
          setHlQuery={setHlQuery}
          hlColorFilter={hlColorFilter}
          setHlColorFilter={setHlColorFilter}
          hlOnlyWithNote={hlOnlyWithNote}
          setHlOnlyWithNote={setHlOnlyWithNote}
          onNavigate={onNavigate}
          t={t}
        />
      )}
    </aside>
  );
}
