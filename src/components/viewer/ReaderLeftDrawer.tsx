"use client";

import React, { useMemo, useState } from "react";
import {
  Bookmark,
  Check,
  Highlighter,
  List,
  Pencil,
  Search,
  StickyNote,
  Trash2,
  X,
} from "lucide-react";
import { useApp } from "@/components/providers/AppProvider";
import { TocSidebar } from "@/features/toc";
import type { TocItem } from "@/lib/adapters/types";
import type { UnitOption } from "@/lib/learning/units";
import type { BookmarkItem, HighlightColor, HighlightItem } from "./types";

export type LeftDrawerTab = "toc" | "bookmarks" | "highlights";

const COLOR_DOTS: { key: HighlightColor; swatch: string }[] = [
  { key: "yellow", swatch: "#facc15" },
  { key: "green", swatch: "#4ade80" },
  { key: "blue", swatch: "#60a5fa" },
  { key: "pink", swatch: "#f472b6" },
  { key: "purple", swatch: "#a78bfa" },
];

const BORDER_COLOR: Record<HighlightColor, string> = {
  yellow: "#eab308",
  green: "#22c55e",
  blue: "#3b82f6",
  pink: "#ec4899",
  purple: "#8b5cf6",
};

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

  // Bookmark inline edit state
  const [editingBmId, setEditingBmId] = useState<string | null>(null);
  const [bmTitleDraft, setBmTitleDraft] = useState("");
  const [bmNoteDraft, setBmNoteDraft] = useState("");

  // Highlight filter state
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
      {/* Unified 3-Tab Header */}
      <div
        className="flex items-center justify-between gap-1 border-b px-2 py-1.5 shrink-0"
        style={{
          backgroundColor: "var(--bg-elevated)",
          borderColor: "var(--border-subtle)",
        }}
      >
        <div className="flex items-center gap-0.5 flex-1 min-w-0">
          {(
            [
              { key: "toc", label: t("toc"), icon: List, count: null },
              {
                key: "bookmarks",
                label: t("drawerBookmarks"),
                icon: Bookmark,
                count: bookmarks.length,
              },
              {
                key: "highlights",
                label: t("drawerHighlights"),
                icon: Highlighter,
                count: highlights.length,
              },
            ] as const
          ).map((tab) => {
            const Icon = tab.icon;
            const active = activeTab === tab.key;
            return (
              <button
                key={tab.key}
                type="button"
                onClick={() => onChangeTab(tab.key)}
                className="flex-1 inline-flex items-center justify-center gap-1 rounded-lg px-1.5 py-1 text-[11px] font-medium cursor-pointer transition-colors min-w-0"
                style={{
                  backgroundColor: active ? "var(--accent-soft)" : "transparent",
                  color: active ? "var(--accent)" : "var(--text-secondary)",
                }}
                title={tab.label}
              >
                <Icon className="h-3 w-3 shrink-0" />
                <span className="truncate">{tab.label}</span>
                {tab.count !== null && tab.count > 0 && (
                  <span
                    className="rounded-full px-1 text-[9px] font-mono shrink-0"
                    style={{
                      backgroundColor: active
                        ? "var(--bg-elevated)"
                        : "var(--bg-secondary)",
                      color: active ? "var(--accent)" : "var(--text-muted)",
                    }}
                  >
                    {tab.count}
                  </span>
                )}
              </button>
            );
          })}
        </div>

        <button
          type="button"
          onClick={onClose}
          className="rounded p-1 cursor-pointer opacity-70 hover:opacity-100 shrink-0"
          style={{ color: "var(--text-muted)" }}
          aria-label="Close"
        >
          <X className="h-3.5 w-3.5" />
        </button>
      </div>

      {/* Tab Content */}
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
        <div className="flex-1 overflow-y-auto p-2.5 space-y-2">
          {bookmarks.length === 0 ? (
            <div className="py-10 px-3 text-center space-y-2">
              <Bookmark
                className="mx-auto h-7 w-7 opacity-35"
                style={{ color: "var(--text-muted)" }}
              />
              <p className="text-xs font-medium" style={{ color: "var(--text-secondary)" }}>
                {t("bookmarkEmptyTitle")}
              </p>
              <p className="text-[11px]" style={{ color: "var(--text-muted)" }}>
                {t("bookmarkEmptyHint")}
              </p>
            </div>
          ) : (
            bookmarks.map((bm) => {
              const isCurrent = bm.unitIndex === currentUnit;
              const isEditing = editingBmId === bm.id;

              return (
                <div
                  key={bm.id}
                  className="group rounded-xl border p-2.5 transition-colors space-y-1.5"
                  style={{
                    backgroundColor: isCurrent
                      ? "var(--accent-soft)"
                      : "var(--bg-elevated)",
                    borderColor: isCurrent
                      ? "var(--accent)"
                      : "var(--border-subtle)",
                  }}
                >
                  {isEditing ? (
                    <div className="space-y-1.5">
                      <input
                        value={bmTitleDraft}
                        onChange={(e) => setBmTitleDraft(e.target.value)}
                        className="w-full rounded-md border px-2 py-1 text-xs outline-none"
                        style={{
                          backgroundColor: "var(--bg-primary)",
                          borderColor: "var(--border-strong)",
                        }}
                      />
                      <textarea
                        rows={2}
                        value={bmNoteDraft}
                        onChange={(e) => setBmNoteDraft(e.target.value)}
                        placeholder={t("bookmarkNotePlaceholder")}
                        className="w-full resize-none rounded-md border px-2 py-1 text-xs outline-none"
                        style={{
                          backgroundColor: "var(--bg-primary)",
                          borderColor: "var(--border-subtle)",
                        }}
                      />
                      <div className="flex items-center justify-end gap-1">
                        <button
                          type="button"
                          onClick={() => setEditingBmId(null)}
                          className="rounded px-2 py-0.5 text-[11px] cursor-pointer"
                          style={{ color: "var(--text-muted)" }}
                        >
                          {t("tocCancel")}
                        </button>
                        <button
                          type="button"
                          onClick={() => void saveEditBookmark(bm)}
                          className="inline-flex items-center gap-1 rounded px-2 py-0.5 text-[11px] font-semibold cursor-pointer"
                          style={{
                            backgroundColor: "var(--accent)",
                            color: "var(--accent-foreground)",
                          }}
                        >
                          <Check className="h-3 w-3" />
                          <span>{t("tocSave")}</span>
                        </button>
                      </div>
                    </div>
                  ) : (
                    <>
                      <div className="flex items-start justify-between gap-1.5">
                        <button
                          type="button"
                          onClick={() => onNavigate(bm.unitIndex)}
                          className="flex-1 min-w-0 text-left space-y-0.5 cursor-pointer"
                        >
                          <div className="flex items-center gap-1.5">
                            <Bookmark
                              className="h-3 w-3 shrink-0"
                              fill="currentColor"
                              style={{ color: "var(--accent)" }}
                            />
                            <span className="text-xs font-semibold truncate">
                              {bm.title}
                            </span>
                          </div>
                          <span
                            className="inline-block text-[10px] font-mono"
                            style={{ color: "var(--text-muted)" }}
                          >
                            {bm.unitLabel}
                          </span>
                        </button>

                        <div className="flex items-center gap-0.5 opacity-0 group-hover:opacity-100 transition-opacity shrink-0">
                          <button
                            type="button"
                            onClick={() => startEditBookmark(bm)}
                            className="rounded p-1 cursor-pointer hover:bg-[var(--bg-hover)]"
                            style={{ color: "var(--text-secondary)" }}
                            title={t("tocEdit")}
                          >
                            <Pencil className="h-3 w-3" />
                          </button>
                          <button
                            type="button"
                            onClick={() => void onDeleteBookmark(bm.id)}
                            className="rounded p-1 cursor-pointer hover:bg-[var(--danger-soft)]"
                            style={{ color: "var(--danger)" }}
                            title={t("bookmarkRemove")}
                          >
                            <Trash2 className="h-3 w-3" />
                          </button>
                        </div>
                      </div>

                      {bm.note && (
                        <p
                          className="text-[11px] leading-relaxed line-clamp-3 pl-4"
                          style={{ color: "var(--text-secondary)" }}
                        >
                          {bm.note}
                        </p>
                      )}
                    </>
                  )}
                </div>
              );
            })
          )}
        </div>
      ) : (
        <div className="flex-1 flex flex-col min-h-0">
          {/* Highlight Filters */}
          <div
            className="p-2.5 border-b space-y-2 shrink-0"
            style={{ borderColor: "var(--border-subtle)" }}
          >
            <div
              className="flex items-center gap-1.5 rounded-lg border px-2 py-1"
              style={{
                backgroundColor: "var(--bg-primary)",
                borderColor: "var(--border-subtle)",
              }}
            >
              <Search
                className="h-3 w-3 shrink-0"
                style={{ color: "var(--text-muted)" }}
              />
              <input
                type="text"
                value={hlQuery}
                onChange={(e) => setHlQuery(e.target.value)}
                placeholder={t("hlFilterPlaceholder")}
                className="w-full bg-transparent text-xs outline-none"
              />
              {hlQuery && (
                <button
                  type="button"
                  onClick={() => setHlQuery("")}
                  className="cursor-pointer opacity-60 hover:opacity-100"
                >
                  <X className="h-3 w-3" />
                </button>
              )}
            </div>

            <div className="flex items-center justify-between gap-1.5">
              <div className="flex items-center gap-1">
                <button
                  type="button"
                  onClick={() => setHlColorFilter("all")}
                  className="rounded-md border px-1.5 py-0.5 text-[10px] font-medium cursor-pointer"
                  style={{
                    backgroundColor:
                      hlColorFilter === "all"
                        ? "var(--accent-soft)"
                        : "var(--bg-primary)",
                    borderColor:
                      hlColorFilter === "all"
                        ? "var(--accent)"
                        : "var(--border-subtle)",
                    color:
                      hlColorFilter === "all"
                        ? "var(--accent)"
                        : "var(--text-secondary)",
                  }}
                >
                  {t("hlFilterAll")}
                </button>
                {COLOR_DOTS.map((c) => (
                  <button
                    key={c.key}
                    type="button"
                    onClick={() =>
                      setHlColorFilter((prev) => (prev === c.key ? "all" : c.key))
                    }
                    className="h-4 w-4 rounded-full border cursor-pointer transition-transform hover:scale-110"
                    style={{
                      backgroundColor: c.swatch,
                      borderColor:
                        hlColorFilter === c.key
                          ? "var(--text-primary)"
                          : "rgba(0,0,0,0.18)",
                      boxShadow:
                        hlColorFilter === c.key
                          ? "0 0 0 1.5px var(--bg-secondary)"
                          : undefined,
                    }}
                    title={c.key}
                  />
                ))}
              </div>

              <button
                type="button"
                onClick={() => setHlOnlyWithNote((v) => !v)}
                className="inline-flex items-center gap-1 rounded-md border px-1.5 py-0.5 text-[10px] font-medium cursor-pointer"
                style={{
                  backgroundColor: hlOnlyWithNote
                    ? "var(--accent-soft)"
                    : "var(--bg-primary)",
                  borderColor: hlOnlyWithNote
                    ? "var(--accent)"
                    : "var(--border-subtle)",
                  color: hlOnlyWithNote
                    ? "var(--accent)"
                    : "var(--text-secondary)",
                }}
                title={t("hlOnlyNotes")}
              >
                <StickyNote className="h-2.5 w-2.5" />
                <span>{t("hlOnlyNotes")}</span>
              </button>
            </div>
          </div>

          <div className="flex-1 overflow-y-auto p-2.5 space-y-2">
            {filteredHighlights.length === 0 ? (
              <div className="py-10 px-3 text-center space-y-2">
                <Highlighter
                  className="mx-auto h-7 w-7 opacity-35"
                  style={{ color: "var(--text-muted)" }}
                />
                <p className="text-xs" style={{ color: "var(--text-muted)" }}>
                  {highlights.length === 0 ? t("hlEmptyTitle") : "—"}
                </p>
              </div>
            ) : (
              filteredHighlights.map((hl) => (
                <button
                  key={hl.id}
                  type="button"
                  onClick={() =>
                    onNavigate(hl.unitIndex, hl.selectedText.slice(0, 120), {
                      highlightId: hl.id,
                    })
                  }
                  className="w-full text-left rounded-xl border p-2.5 space-y-1.5 cursor-pointer transition-colors hover:border-[var(--accent)]"
                  style={{
                    backgroundColor: "var(--bg-elevated)",
                    borderColor: "var(--border-subtle)",
                    borderLeftWidth: "3px",
                    borderLeftColor: BORDER_COLOR[hl.color] || BORDER_COLOR.yellow,
                  }}
                >
                  <div className="flex items-center justify-between gap-2 text-[10px]">
                    <span
                      className="font-semibold truncate"
                      style={{ color: "var(--accent)" }}
                    >
                      {hl.unitLabel}
                    </span>
                    {hl.note.trim() && (
                      <StickyNote
                        className="h-3 w-3 shrink-0"
                        style={{ color: "var(--accent)" }}
                      />
                    )}
                  </div>
                  <p
                    className="text-xs leading-snug line-clamp-3"
                    style={{ color: "var(--text-primary)" }}
                  >
                    “{hl.selectedText}”
                  </p>
                  {hl.note.trim() && (
                    <p
                      className="text-[11px] line-clamp-2 rounded-md px-2 py-1"
                      style={{
                        backgroundColor: "var(--bg-secondary)",
                        color: "var(--text-secondary)",
                      }}
                    >
                      {hl.note}
                    </p>
                  )}
                </button>
              ))
            )}
          </div>
        </div>
      )}
    </aside>
  );
}
