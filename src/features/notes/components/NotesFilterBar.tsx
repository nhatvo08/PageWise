"use client";

import { useRef, useState } from "react";
import Link from "next/link";
import {
  ArrowUpDown,
  Check,
  Combine,
  Copy,
  Download,
  ExternalLink,
  Highlighter,
  Loader2,
  MapPin,
  Pin,
  Plus,
  Search,
  SlidersHorizontal,
  Sparkles,
  StickyNote,
  X,
} from "lucide-react";
import { useApp } from "@/components/providers/AppProvider";
import { UnitPicker } from "@/components/viewer/UnitPicker";
import type { UnitOption } from "@/lib/learning/units";
import { NOTE_CATEGORY_META } from "@/lib/learning/note-templates";
import type { HighlightColor, NoteCategory } from "@/contracts";
import type { TranslationKey } from "@/lib/i18n/translations";
import { AnchoredMenu } from "./AnchoredMenu";
import { HIGHLIGHT_COLOR_SWATCH } from "./HighlightCard";

export type NotesSortMode = "updated" | "created" | "unit" | "alpha";

const COLOR_LABEL_KEY: Record<HighlightColor, TranslationKey> = {
  yellow: "colorYellow",
  green: "colorGreen",
  blue: "colorBlue",
  pink: "colorPink",
  purple: "colorPurple",
};

interface NotesFilterBarProps {
  documentId: string;
  units: UnitOption[];
  currentUnit: number;
  currentUnitLabel: string;
  notesCount: number;
  highlightsCount: number;
  allTags: string[];
  noteCountsByUnit: Map<number, number>;
  highlightCountsByUnit: Map<number, number>;
  searchQuery: string;
  typeFilter: "all" | "notes" | "highlights";
  unitFilterMode: "all" | "current" | number;
  pinnedOnly: boolean;
  categoryFilter: string;
  colorFilter: string;
  tagFilter: string;
  sortMode: NotesSortMode;
  copiedAll: boolean;
  merging: boolean;
  synthesizing: boolean;
  onSearchChange: (q: string) => void;
  onTypeFilterChange: (t: "all" | "notes" | "highlights") => void;
  onUnitFilterChange: (u: "all" | "current" | number) => void;
  onPinnedOnlyChange: (v: boolean) => void;
  onCategoryFilterChange: (cat: string) => void;
  onColorFilterChange: (color: string) => void;
  onTagFilterChange: (tag: string) => void;
  onSortModeChange: (sort: NotesSortMode) => void;
  onClearAllFilters: () => void;
  onNewNote: () => void;
  onAiSynthesizeHighlights: () => void;
  onMergeHighlights: () => void;
  onCopyAllMarkdown: () => void;
}

export function NotesFilterBar({
  documentId,
  units,
  currentUnit,
  currentUnitLabel,
  notesCount,
  highlightsCount,
  allTags,
  noteCountsByUnit,
  highlightCountsByUnit,
  searchQuery,
  typeFilter,
  unitFilterMode,
  pinnedOnly,
  categoryFilter,
  colorFilter,
  tagFilter,
  sortMode,
  copiedAll,
  merging,
  synthesizing,
  onSearchChange,
  onTypeFilterChange,
  onUnitFilterChange,
  onPinnedOnlyChange,
  onCategoryFilterChange,
  onColorFilterChange,
  onTagFilterChange,
  onSortModeChange,
  onClearAllFilters,
  onNewNote,
  onAiSynthesizeHighlights,
  onMergeHighlights,
  onCopyAllMarkdown,
}: NotesFilterBarProps) {
  const { t, locale } = useApp();
  const [showExportMenu, setShowExportMenu] = useState(false);
  const [showFilterPopover, setShowFilterPopover] = useState(false);
  const exportBtnRef = useRef<HTMLButtonElement | null>(null);
  const filterBtnRef = useRef<HTMLButtonElement | null>(null);

  const activeFilterUnit =
    unitFilterMode === "current"
      ? currentUnit
      : typeof unitFilterMode === "number"
        ? unitFilterMode
        : null;

  const activeFilterCount =
    (unitFilterMode !== "all" ? 1 : 0) +
    (pinnedOnly ? 1 : 0) +
    (categoryFilter !== "all" ? 1 : 0) +
    (colorFilter !== "all" ? 1 : 0) +
    (tagFilter ? 1 : 0);

  const unitChipLabel = (() => {
    if (unitFilterMode === "current") {
      return `${t("filterCurrentUnit")} (${currentUnitLabel})`;
    }
    if (typeof unitFilterMode === "number") {
      return (
        units.find((u) => u.unitIndex === unitFilterMode)?.displayLabel ||
        `${locale === "vi" ? "Mục" : "Section"} ${unitFilterMode}`
      );
    }
    return "";
  })();

  return (
    <div
      className="border-b px-3 py-2 space-y-2 shrink-0"
      style={{
        backgroundColor: "var(--bg-secondary)",
        borderColor: "var(--border-subtle)",
      }}
    >
      {/* Row 1: New Note + Search + Quick Actions */}
      <div className="flex items-center gap-1.5">
        <button
          type="button"
          onClick={onNewNote}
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
          className="flex flex-1 min-w-0 items-center gap-1.5 rounded-lg border px-2 py-1"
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
            onChange={(e) => onSearchChange(e.target.value)}
            placeholder={t("searchNotesPlaceholder")}
            className="w-full min-w-0 bg-transparent text-xs outline-none"
          />
          {searchQuery && (
            <button
              type="button"
              onClick={() => onSearchChange("")}
              className="cursor-pointer opacity-60 hover:opacity-100 shrink-0"
              aria-label={t("clearFilters")}
            >
              <X className="h-3 w-3" />
            </button>
          )}
        </div>

        {highlightsCount > 0 && (
          <>
            <button
              type="button"
              disabled={synthesizing}
              onClick={onAiSynthesizeHighlights}
              className="inline-flex items-center gap-1 rounded-lg border px-2 py-1.5 text-[11px] font-semibold cursor-pointer hover:opacity-85 shrink-0 disabled:opacity-50"
              style={{
                backgroundColor: "var(--accent-soft)",
                borderColor: "var(--accent)",
                color: "var(--accent)",
              }}
              title={t("aiSynthesizeHighlights")}
              aria-label={t("aiSynthesizeHighlights")}
            >
              {synthesizing ? (
                <Loader2 className="h-3.5 w-3.5 animate-spin" />
              ) : (
                <Sparkles className="h-3.5 w-3.5" />
              )}
            </button>
            <button
              type="button"
              disabled={merging}
              onClick={onMergeHighlights}
              className="inline-flex items-center gap-1 rounded-lg border px-2 py-1.5 text-[11px] font-medium cursor-pointer hover:opacity-80 shrink-0 disabled:opacity-50"
              style={{
                backgroundColor: "var(--bg-elevated)",
                borderColor: "var(--border-subtle)",
                color: "var(--text-secondary)",
              }}
              title={t("mergeHighlights")}
              aria-label={t("mergeHighlights")}
            >
              <Combine className="h-3.5 w-3.5" />
            </button>
          </>
        )}

        <Link
          href={`/notes?documentId=${encodeURIComponent(documentId)}`}
          className="inline-flex items-center gap-1 rounded-lg border px-2 py-1.5 text-[11px] font-medium hover:opacity-80 shrink-0"
          style={{
            backgroundColor: "var(--bg-elevated)",
            borderColor: "var(--border-subtle)",
            color: "var(--accent)",
          }}
          title={t("vaultOpenInVault")}
          aria-label={t("vaultOpenInVault")}
        >
          <ExternalLink className="h-3.5 w-3.5" />
        </Link>

        <button
          ref={exportBtnRef}
          type="button"
          onClick={() => {
            setShowExportMenu((v) => !v);
            setShowFilterPopover(false);
          }}
          className="inline-flex items-center gap-1 rounded-lg border px-2 py-1.5 text-[11px] font-medium cursor-pointer hover:opacity-80 shrink-0"
          style={{
            backgroundColor: "var(--bg-elevated)",
            borderColor: "var(--border-subtle)",
            color: "var(--text-secondary)",
          }}
          title={t("exportNotes")}
          aria-label={t("exportNotes")}
        >
          {copiedAll ? (
            <Check className="h-3.5 w-3.5 text-green-600" />
          ) : (
            <Download className="h-3.5 w-3.5" />
          )}
        </button>

        <AnchoredMenu
          open={showExportMenu}
          anchorRef={exportBtnRef}
          onClose={() => setShowExportMenu(false)}
          align="right"
          width={216}
        >
          <a
            role="menuitem"
            href={`/api/export?documentId=${documentId}&format=markdown&include=all`}
            download
            onClick={() => setShowExportMenu(false)}
            className="flex items-center gap-2 rounded-lg px-2.5 py-1.5 text-xs hover:bg-[var(--bg-secondary)]"
          >
            <Download className="h-3.5 w-3.5" />
            <span>{t("exportAllMarkdown")}</span>
          </a>
          <a
            role="menuitem"
            href={`/api/export?documentId=${documentId}&format=markdown&include=notes`}
            download
            onClick={() => setShowExportMenu(false)}
            className="flex items-center gap-2 rounded-lg px-2.5 py-1.5 text-xs hover:bg-[var(--bg-secondary)]"
          >
            <StickyNote className="h-3.5 w-3.5" />
            <span>{t("exportNotesOnlyMarkdown")}</span>
          </a>
          <a
            role="menuitem"
            href={`/api/export?documentId=${documentId}&format=markdown&include=highlights`}
            download
            onClick={() => setShowExportMenu(false)}
            className="flex items-center gap-2 rounded-lg px-2.5 py-1.5 text-xs hover:bg-[var(--bg-secondary)]"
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
            role="menuitem"
            onClick={() => {
              setShowExportMenu(false);
              onCopyAllMarkdown();
            }}
            className="flex w-full items-center gap-2 rounded-lg px-2.5 py-1.5 text-left text-xs hover:bg-[var(--bg-secondary)] cursor-pointer"
          >
            <Copy className="h-3.5 w-3.5" />
            <span>{t("copyMarkdown")}</span>
          </button>
        </AnchoredMenu>
      </div>

      {/* Row 2: Type Tabs + Filter Popover + Sort */}
      <div className="flex flex-wrap items-center gap-1.5 text-[11px]">
        <div className="flex items-center gap-0.5">
          {(
            [
              {
                key: "all",
                label: `${t("filterAll")} (${notesCount + highlightsCount})`,
              },
              { key: "notes", label: `${t("filterNotesOnly")} (${notesCount})` },
              {
                key: "highlights",
                label: `${t("filterHighlightsOnly")} (${highlightsCount})`,
              },
            ] as const
          ).map((tab) => (
            <button
              key={tab.key}
              type="button"
              onClick={() => onTypeFilterChange(tab.key)}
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
        </div>

        <div className="ml-auto flex items-center gap-1">
          {/* Filter Popover Trigger */}
          <button
            ref={filterBtnRef}
            type="button"
            onClick={() => {
              setShowFilterPopover((v) => !v);
              setShowExportMenu(false);
            }}
            className="inline-flex items-center gap-1 rounded-md border px-2 py-0.5 font-medium cursor-pointer hover:opacity-85"
            style={{
              backgroundColor:
                activeFilterCount > 0
                  ? "var(--accent-soft)"
                  : "var(--bg-elevated)",
              borderColor:
                activeFilterCount > 0
                  ? "var(--accent)"
                  : "var(--border-subtle)",
              color:
                activeFilterCount > 0
                  ? "var(--accent)"
                  : "var(--text-secondary)",
            }}
          >
            <SlidersHorizontal className="h-3 w-3" />
            <span>{t("filterButton")}</span>
            {activeFilterCount > 0 && (
              <span
                className="rounded-full px-1 text-[10px] font-bold"
                style={{
                  backgroundColor: "var(--accent)",
                  color: "var(--accent-foreground)",
                }}
              >
                {activeFilterCount}
              </span>
            )}
          </button>

          <AnchoredMenu
            open={showFilterPopover}
            anchorRef={filterBtnRef}
            onClose={() => setShowFilterPopover(false)}
            align="right"
            width={284}
            className="p-2.5 space-y-2.5"
          >
            {/* Section filter (merges "Current section" + UnitPicker cleanly) */}
            <div className="space-y-1.5">
              <div className="flex items-center justify-between text-[10px] font-bold uppercase tracking-wider" style={{ color: "var(--text-muted)" }}>
                <span>{locale === "vi" ? "Mục tài liệu" : "Section"}</span>
                <button
                  type="button"
                  onClick={() =>
                    onUnitFilterChange(
                      unitFilterMode === "current" ? "all" : "current"
                    )
                  }
                  className="inline-flex items-center gap-1 rounded px-1.5 py-0.5 text-[10px] font-semibold cursor-pointer normal-case"
                  style={{
                    backgroundColor:
                      unitFilterMode === "current"
                        ? "var(--accent-soft)"
                        : "var(--bg-secondary)",
                    color:
                      unitFilterMode === "current"
                        ? "var(--accent)"
                        : "var(--text-secondary)",
                  }}
                >
                  <MapPin className="h-2.5 w-2.5" />
                  <span>{t("filterCurrentUnit")}</span>
                </button>
              </div>
              {units.length > 1 && (
                <UnitPicker
                  units={units}
                  value={activeFilterUnit}
                  currentUnit={currentUnit}
                  allowWholeDocument
                  wholeDocumentLabel={
                    locale === "vi" ? "Mọi trang/mục" : "All sections"
                  }
                  noteCounts={noteCountsByUnit}
                  highlightCounts={highlightCountsByUnit}
                  align="left"
                  compact
                  onChange={(u) => onUnitFilterChange(u === null ? "all" : u)}
                />
              )}
            </div>

            {/* Pinned & Category (notes) */}
            {typeFilter !== "highlights" && (
              <div className="space-y-1.5 border-t pt-2" style={{ borderColor: "var(--border-subtle)" }}>
                <div className="flex items-center justify-between">
                  <span
                    className="text-[10px] font-bold uppercase tracking-wider"
                    style={{ color: "var(--text-muted)" }}
                  >
                    {t("vaultPropCategory")}
                  </span>
                  <button
                    type="button"
                    onClick={() => onPinnedOnlyChange(!pinnedOnly)}
                    className="inline-flex items-center gap-1 rounded-md border px-1.5 py-0.5 text-[10px] font-medium cursor-pointer"
                    style={{
                      backgroundColor: pinnedOnly
                        ? "var(--accent-soft)"
                        : "var(--bg-primary)",
                      borderColor: pinnedOnly
                        ? "var(--accent)"
                        : "var(--border-subtle)",
                      color: pinnedOnly
                        ? "var(--accent)"
                        : "var(--text-secondary)",
                    }}
                  >
                    <Pin className="h-2.5 w-2.5" />
                    <span>{t("filterPinnedOnly")}</span>
                  </button>
                </div>
                <div className="flex flex-wrap items-center gap-1">
                  <button
                    type="button"
                    onClick={() => onCategoryFilterChange("all")}
                    className="rounded-full px-2 py-0.5 text-[11px] cursor-pointer"
                    style={{
                      backgroundColor:
                        categoryFilter === "all"
                          ? "var(--accent-soft)"
                          : "var(--bg-secondary)",
                      color:
                        categoryFilter === "all"
                          ? "var(--accent)"
                          : "var(--text-secondary)",
                    }}
                  >
                    {t("allCategories")}
                  </button>
                  {(Object.keys(NOTE_CATEGORY_META) as NoteCategory[]).map(
                    (cat) => {
                      const meta = NOTE_CATEGORY_META[cat];
                      const active = categoryFilter === cat;
                      return (
                        <button
                          key={cat}
                          type="button"
                          onClick={() =>
                            onCategoryFilterChange(active ? "all" : cat)
                          }
                          className="inline-flex items-center gap-1 rounded-full px-2 py-0.5 text-[11px] cursor-pointer"
                          style={{
                            backgroundColor: active
                              ? `color-mix(in srgb, ${meta.color} 18%, transparent)`
                              : "var(--bg-secondary)",
                            color: active
                              ? meta.color
                              : "var(--text-secondary)",
                          }}
                        >
                          <span
                            className="h-2 w-2 rounded-full"
                            style={{ backgroundColor: meta.color }}
                          />
                          <span>{meta.label[locale]}</span>
                        </button>
                      );
                    }
                  )}
                </div>
              </div>
            )}

            {/* Highlight Color filter (available in both "all" and "highlights"!) */}
            {typeFilter !== "notes" && highlightsCount > 0 && (
              <div className="space-y-1.5 border-t pt-2" style={{ borderColor: "var(--border-subtle)" }}>
                <span
                  className="block text-[10px] font-bold uppercase tracking-wider"
                  style={{ color: "var(--text-muted)" }}
                >
                  {locale === "vi" ? "Màu Highlight" : "Highlight Color"}
                </span>
                <div className="flex items-center gap-1.5">
                  <button
                    type="button"
                    onClick={() => onColorFilterChange("all")}
                    className="rounded-md px-2 py-0.5 text-[11px] font-medium cursor-pointer"
                    style={{
                      backgroundColor:
                        colorFilter === "all"
                          ? "var(--accent-soft)"
                          : "var(--bg-secondary)",
                      color:
                        colorFilter === "all"
                          ? "var(--accent)"
                          : "var(--text-secondary)",
                    }}
                  >
                    {t("filterAllColors")}
                  </button>
                  {(
                    Object.keys(HIGHLIGHT_COLOR_SWATCH) as HighlightColor[]
                  ).map((c) => {
                    const label = t(COLOR_LABEL_KEY[c]);
                    return (
                      <button
                        key={c}
                        type="button"
                        title={label}
                        aria-label={label}
                        onClick={() =>
                          onColorFilterChange(colorFilter === c ? "all" : c)
                        }
                        className="h-4 w-4 rounded-full cursor-pointer transition-transform"
                        style={{
                          backgroundColor: HIGHLIGHT_COLOR_SWATCH[c],
                          transform:
                            colorFilter === c ? "scale(1.25)" : "scale(1)",
                          outline:
                            colorFilter === c
                              ? "2px solid var(--text-primary)"
                              : "none",
                        }}
                      />
                    );
                  })}
                </div>
              </div>
            )}

            {/* Tags */}
            {allTags.length > 0 && typeFilter !== "highlights" && (
              <div className="space-y-1.5 border-t pt-2" style={{ borderColor: "var(--border-subtle)" }}>
                <span
                  className="block text-[10px] font-bold uppercase tracking-wider"
                  style={{ color: "var(--text-muted)" }}
                >
                  {t("vaultPropTags")}
                </span>
                <div className="flex flex-wrap gap-1 max-h-24 overflow-y-auto">
                  {allTags.map((tg) => {
                    const active = tagFilter === tg;
                    return (
                      <button
                        key={tg}
                        type="button"
                        onClick={() => onTagFilterChange(active ? "" : tg)}
                        className="rounded-full border px-2 py-0.5 text-[10px] font-medium cursor-pointer"
                        style={{
                          backgroundColor: active
                            ? "var(--accent-soft)"
                            : "var(--bg-primary)",
                          borderColor: active
                            ? "var(--accent)"
                            : "var(--border-subtle)",
                          color: active
                            ? "var(--accent)"
                            : "var(--text-secondary)",
                        }}
                      >
                        #{tg}
                      </button>
                    );
                  })}
                </div>
              </div>
            )}

            {activeFilterCount > 0 && (
              <div className="border-t pt-2 flex justify-end" style={{ borderColor: "var(--border-subtle)" }}>
                <button
                  type="button"
                  onClick={() => {
                    onClearAllFilters();
                    setShowFilterPopover(false);
                  }}
                  className="text-[11px] font-semibold cursor-pointer hover:underline"
                  style={{ color: "var(--danger)" }}
                >
                  {t("clearFilters")}
                </button>
              </div>
            )}
          </AnchoredMenu>

          {/* Sort Dropdown */}
          <label
            className="inline-flex items-center gap-1 rounded-md border px-1.5 py-0.5"
            style={{
              backgroundColor: "var(--bg-elevated)",
              borderColor: "var(--border-subtle)",
              color: "var(--text-secondary)",
            }}
          >
            <ArrowUpDown className="h-2.5 w-2.5 shrink-0 opacity-70" />
            <select
              value={sortMode}
              onChange={(e) => onSortModeChange(e.target.value as NotesSortMode)}
              aria-label="Sort notes"
              className="bg-transparent text-[11px] font-medium outline-none cursor-pointer"
            >
              <option value="updated">{t("sortUpdated")}</option>
              <option value="created">{t("sortCreated")}</option>
              <option value="unit">{t("sortUnitOrder")}</option>
              <option value="alpha">{t("sortAlpha")}</option>
            </select>
          </label>
        </div>
      </div>

      {/* Row 3: Active Filter Chips (only rendered when filters are active) */}
      {activeFilterCount > 0 && (
        <div className="flex flex-wrap items-center gap-1 text-[10px]">
          {unitFilterMode !== "all" && (
            <button
              type="button"
              onClick={() => onUnitFilterChange("all")}
              className="inline-flex items-center gap-1 rounded-full px-2 py-0.5 font-medium cursor-pointer"
              style={{
                backgroundColor: "var(--accent-soft)",
                color: "var(--accent)",
              }}
            >
              <span>{unitChipLabel}</span>
              <X className="h-2.5 w-2.5" />
            </button>
          )}
          {pinnedOnly && (
            <button
              type="button"
              onClick={() => onPinnedOnlyChange(false)}
              className="inline-flex items-center gap-1 rounded-full px-2 py-0.5 font-medium cursor-pointer"
              style={{
                backgroundColor: "var(--accent-soft)",
                color: "var(--accent)",
              }}
            >
              <span>{t("filterPinnedOnly")}</span>
              <X className="h-2.5 w-2.5" />
            </button>
          )}
          {categoryFilter !== "all" && (
            <button
              type="button"
              onClick={() => onCategoryFilterChange("all")}
              className="inline-flex items-center gap-1 rounded-full px-2 py-0.5 font-medium cursor-pointer"
              style={{
                backgroundColor: "var(--accent-soft)",
                color: "var(--accent)",
              }}
            >
              <span>
                {NOTE_CATEGORY_META[categoryFilter as NoteCategory]?.label[
                  locale
                ] || categoryFilter}
              </span>
              <X className="h-2.5 w-2.5" />
            </button>
          )}
          {colorFilter !== "all" && (
            <button
              type="button"
              onClick={() => onColorFilterChange("all")}
              className="inline-flex items-center gap-1 rounded-full px-2 py-0.5 font-medium cursor-pointer"
              style={{
                backgroundColor: "var(--accent-soft)",
                color: "var(--accent)",
              }}
            >
              <span
                className="h-2 w-2 rounded-full"
                style={{
                  backgroundColor:
                    HIGHLIGHT_COLOR_SWATCH[colorFilter as HighlightColor],
                }}
              />
              <span>{t(COLOR_LABEL_KEY[colorFilter as HighlightColor])}</span>
              <X className="h-2.5 w-2.5" />
            </button>
          )}
          {tagFilter && (
            <button
              type="button"
              onClick={() => onTagFilterChange("")}
              className="inline-flex items-center gap-1 rounded-full px-2 py-0.5 font-medium cursor-pointer"
              style={{
                backgroundColor: "var(--accent-soft)",
                color: "var(--accent)",
              }}
            >
              <span>#{tagFilter}</span>
              <X className="h-2.5 w-2.5" />
            </button>
          )}
          <button
            type="button"
            onClick={onClearAllFilters}
            className="ml-auto font-semibold cursor-pointer hover:underline"
            style={{ color: "var(--text-muted)" }}
          >
            {t("clearFilters")}
          </button>
        </div>
      )}
    </div>
  );
}
