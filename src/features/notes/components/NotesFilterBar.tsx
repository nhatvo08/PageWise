"use client";

import { useRef, useState } from "react";
import { X } from "lucide-react";
import { useApp } from "@/components/providers/AppProvider";
import type { UnitOption } from "@/lib/learning/units";
import { NOTE_CATEGORY_META } from "@/lib/learning/note-templates";
import type { HighlightColor, NoteCategory } from "@/contracts";
import { HIGHLIGHT_COLOR_SWATCH } from "./HighlightCard";
import { FilterControls } from "./FilterControls";
import { TagFilters, COLOR_LABEL_KEY } from "./TagFilters";

export type NotesSortMode = "updated" | "created" | "unit" | "alpha";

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
      <FilterControls {...{
        onNewNote, t, searchQuery, onSearchChange, highlightsCount, synthesizing,
        onAiSynthesizeHighlights, merging, onMergeHighlights, documentId, exportBtnRef,
        setShowExportMenu, setShowFilterPopover, copiedAll, showExportMenu, onCopyAllMarkdown,
      }} />

      {/* Row 2: Type Tabs + Filter Popover + Sort */}
      <TagFilters {...{
        t, notesCount, highlightsCount, onTypeFilterChange, typeFilter, filterBtnRef,
        setShowFilterPopover, setShowExportMenu, activeFilterCount, showFilterPopover, locale,
        onUnitFilterChange, unitFilterMode, units, activeFilterUnit, currentUnit,
        noteCountsByUnit, highlightCountsByUnit, onPinnedOnlyChange, pinnedOnly,
        onCategoryFilterChange, categoryFilter, onColorFilterChange, colorFilter, allTags,
        tagFilter, onTagFilterChange, onClearAllFilters, sortMode, onSortModeChange,
      }} />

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
