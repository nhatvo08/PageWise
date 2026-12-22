"use client";

import { ArrowUpDown, MapPin, Pin, SlidersHorizontal } from "lucide-react";
import { useApp } from "@/components/providers/AppProvider";
import { UnitPicker } from "@/components/viewer/UnitPicker";
import type { UnitOption } from "@/lib/learning/units";
import { NOTE_CATEGORY_META } from "@/lib/learning/note-templates";
import type { HighlightColor, NoteCategory } from "@/contracts";
import type { TranslationKey } from "@/lib/i18n/translations";
import { AnchoredMenu } from "./AnchoredMenu";
import { HIGHLIGHT_COLOR_SWATCH } from "./HighlightCard";
import type { NotesSortMode } from "./NotesFilterBar";

export const COLOR_LABEL_KEY: Record<HighlightColor, TranslationKey> = {
  yellow: "colorYellow",
  green: "colorGreen",
  blue: "colorBlue",
  pink: "colorPink",
  purple: "colorPurple",
};

interface TagFiltersProps {
  t: ReturnType<typeof useApp>["t"];
  notesCount: number;
  highlightsCount: number;
  onTypeFilterChange: (t: 'all' | 'notes' | 'highlights') => void;
  typeFilter: 'highlights' | 'notes' | 'all';
  filterBtnRef: React.RefObject<HTMLButtonElement | null>;
  setShowFilterPopover: React.Dispatch<React.SetStateAction<boolean>>;
  setShowExportMenu: React.Dispatch<React.SetStateAction<boolean>>;
  activeFilterCount: number;
  showFilterPopover: boolean;
  locale: "vi" | "en";
  onUnitFilterChange: (u: 'all' | 'current' | number) => void;
  unitFilterMode: number | 'all' | 'current';
  units: UnitOption[];
  activeFilterUnit: number | null;
  currentUnit: number;
  noteCountsByUnit: Map<number, number>;
  highlightCountsByUnit: Map<number, number>;
  onPinnedOnlyChange: (v: boolean) => void;
  pinnedOnly: boolean;
  onCategoryFilterChange: (cat: string) => void;
  categoryFilter: string;
  onColorFilterChange: (color: string) => void;
  colorFilter: string;
  allTags: string[];
  tagFilter: string;
  onTagFilterChange: (tag: string) => void;
  onClearAllFilters: () => void;
  sortMode: NotesSortMode;
  onSortModeChange: (sort: NotesSortMode) => void;
}

export function TagFilters({
  t, notesCount, highlightsCount, onTypeFilterChange, typeFilter, filterBtnRef,
  setShowFilterPopover, setShowExportMenu, activeFilterCount, showFilterPopover, locale,
  onUnitFilterChange, unitFilterMode, units, activeFilterUnit, currentUnit, noteCountsByUnit,
  highlightCountsByUnit, onPinnedOnlyChange, pinnedOnly, onCategoryFilterChange,
  categoryFilter, onColorFilterChange, colorFilter, allTags, tagFilter, onTagFilterChange,
  onClearAllFilters, sortMode, onSortModeChange,
}: TagFiltersProps) {
  return (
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
  );
}
