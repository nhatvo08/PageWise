"use client";

import { Bookmark, Highlighter, List, Search, StickyNote, X } from "lucide-react";
import type { TranslationKey } from "@/lib/i18n/translations";
import type { HighlightColor, HighlightItem } from "./types";
import type { LeftDrawerTab } from "./ReaderLeftDrawer";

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

export function DrawerTabHeader({
  activeTab,
  onChangeTab,
  bookmarksCount,
  highlightsCount,
  onClose,
  t,
}: {
  activeTab: LeftDrawerTab;
  onChangeTab: (tab: LeftDrawerTab) => void;
  bookmarksCount: number;
  highlightsCount: number;
  onClose: () => void;
  t: (key: TranslationKey) => string;
}) {
  const tabs = [
    { key: "toc", label: t("toc"), icon: List, count: null },
    {
      key: "bookmarks",
      label: t("drawerBookmarks"),
      icon: Bookmark,
      count: bookmarksCount,
    },
    {
      key: "highlights",
      label: t("drawerHighlights"),
      icon: Highlighter,
      count: highlightsCount,
    },
  ] as const;

  return (
    <div
      className="flex items-center justify-between gap-1 border-b px-2 py-1.5 shrink-0"
      style={{
        backgroundColor: "var(--bg-elevated)",
        borderColor: "var(--border-subtle)",
      }}
    >
      <div className="flex items-center gap-0.5 flex-1 min-w-0">
        {tabs.map((tab) => {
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
  );
}

export function ReaderHighlightsPanel({
  highlights,
  filteredHighlights,
  hlQuery,
  setHlQuery,
  hlColorFilter,
  setHlColorFilter,
  hlOnlyWithNote,
  setHlOnlyWithNote,
  onNavigate,
  t,
}: {
  highlights: HighlightItem[];
  filteredHighlights: HighlightItem[];
  hlQuery: string;
  setHlQuery: (v: string) => void;
  hlColorFilter: HighlightColor | "all";
  setHlColorFilter: React.Dispatch<React.SetStateAction<HighlightColor | "all">>;
  hlOnlyWithNote: boolean;
  setHlOnlyWithNote: React.Dispatch<React.SetStateAction<boolean>>;
  onNavigate: (
    unitIndex: number,
    snippet?: string,
    opts?: { highlightId?: string }
  ) => void;
  t: (key: TranslationKey) => string;
}) {
  return (
    <div className="flex-1 flex flex-col min-h-0">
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
  );
}
