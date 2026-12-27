"use client";

import { ArrowUpDown, SlidersHorizontal } from "lucide-react";
import { useApp } from "@/components/providers/AppProvider";
import type { UnitOption } from "@/lib/learning/units";
import type { HighlightColor } from "@/contracts";
import type { TranslationKey } from "@/lib/i18n/translations";
import { AnchoredMenu } from "./AnchoredMenu";
import type { NotesSortMode } from "./NotesFilterBar";
import {
  CategoryAndPinFilterGroup,
  HighlightColorFilterGroup,
  SectionFilterGroup,
  TagsFilterGroup,
} from "./TagFiltersParts";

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
          <SectionFilterGroup
            locale={locale}
            t={t}
            unitFilterMode={unitFilterMode}
            units={units}
            activeFilterUnit={activeFilterUnit}
            currentUnit={currentUnit}
            noteCountsByUnit={noteCountsByUnit}
            highlightCountsByUnit={highlightCountsByUnit}
            onUnitFilterChange={onUnitFilterChange}
          />

          {typeFilter !== "highlights" && (
            <CategoryAndPinFilterGroup
              t={t}
              locale={locale}
              pinnedOnly={pinnedOnly}
              categoryFilter={categoryFilter}
              onPinnedOnlyChange={onPinnedOnlyChange}
              onCategoryFilterChange={onCategoryFilterChange}
            />
          )}

          {typeFilter !== "notes" && highlightsCount > 0 && (
            <HighlightColorFilterGroup
              t={t}
              locale={locale}
              colorFilter={colorFilter}
              colorLabelKey={COLOR_LABEL_KEY}
              onColorFilterChange={onColorFilterChange}
            />
          )}

          {allTags.length > 0 && typeFilter !== "highlights" && (
            <TagsFilterGroup
              t={t}
              allTags={allTags}
              tagFilter={tagFilter}
              onTagFilterChange={onTagFilterChange}
            />
          )}

          {activeFilterCount > 0 && (
            <div
              className="border-t pt-2 flex justify-end"
              style={{ borderColor: "var(--border-subtle)" }}
            >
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
