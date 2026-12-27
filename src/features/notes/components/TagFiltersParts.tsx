"use client";

import { MapPin, Pin } from "lucide-react";
import type { useApp } from "@/components/providers/AppProvider";
import { UnitPicker } from "@/components/viewer/UnitPicker";
import type { UnitOption } from "@/lib/learning/units";
import { NOTE_CATEGORY_META } from "@/lib/learning/note-templates";
import type { HighlightColor, NoteCategory } from "@/contracts";
import type { TranslationKey } from "@/lib/i18n/translations";
import { HIGHLIGHT_COLOR_SWATCH } from "./HighlightCard";

type Translator = ReturnType<typeof useApp>["t"];

export function SectionFilterGroup({
  locale,
  t,
  unitFilterMode,
  units,
  activeFilterUnit,
  currentUnit,
  noteCountsByUnit,
  highlightCountsByUnit,
  onUnitFilterChange,
}: {
  locale: "vi" | "en";
  t: Translator;
  unitFilterMode: number | "all" | "current";
  units: UnitOption[];
  activeFilterUnit: number | null;
  currentUnit: number;
  noteCountsByUnit: Map<number, number>;
  highlightCountsByUnit: Map<number, number>;
  onUnitFilterChange: (u: "all" | "current" | number) => void;
}) {
  return (
    <div className="space-y-1.5">
      <div
        className="flex items-center justify-between text-[10px] font-bold uppercase tracking-wider"
        style={{ color: "var(--text-muted)" }}
      >
        <span>{locale === "vi" ? "Mục tài liệu" : "Section"}</span>
        <button
          type="button"
          onClick={() =>
            onUnitFilterChange(unitFilterMode === "current" ? "all" : "current")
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
          wholeDocumentLabel={locale === "vi" ? "Mọi trang/mục" : "All sections"}
          noteCounts={noteCountsByUnit}
          highlightCounts={highlightCountsByUnit}
          align="left"
          compact
          onChange={(u) => onUnitFilterChange(u === null ? "all" : u)}
        />
      )}
    </div>
  );
}

export function CategoryAndPinFilterGroup({
  t,
  locale,
  pinnedOnly,
  categoryFilter,
  onPinnedOnlyChange,
  onCategoryFilterChange,
}: {
  t: Translator;
  locale: "vi" | "en";
  pinnedOnly: boolean;
  categoryFilter: string;
  onPinnedOnlyChange: (v: boolean) => void;
  onCategoryFilterChange: (cat: string) => void;
}) {
  return (
    <div
      className="space-y-1.5 border-t pt-2"
      style={{ borderColor: "var(--border-subtle)" }}
    >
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
            borderColor: pinnedOnly ? "var(--accent)" : "var(--border-subtle)",
            color: pinnedOnly ? "var(--accent)" : "var(--text-secondary)",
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
        {(Object.keys(NOTE_CATEGORY_META) as NoteCategory[]).map((cat) => {
          const meta = NOTE_CATEGORY_META[cat];
          const active = categoryFilter === cat;
          return (
            <button
              key={cat}
              type="button"
              onClick={() => onCategoryFilterChange(active ? "all" : cat)}
              className="inline-flex items-center gap-1 rounded-full px-2 py-0.5 text-[11px] cursor-pointer"
              style={{
                backgroundColor: active
                  ? `color-mix(in srgb, ${meta.color} 18%, transparent)`
                  : "var(--bg-secondary)",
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
    </div>
  );
}

export function HighlightColorFilterGroup({
  t,
  locale,
  colorFilter,
  colorLabelKey,
  onColorFilterChange,
}: {
  t: Translator;
  locale: "vi" | "en";
  colorFilter: string;
  colorLabelKey: Record<HighlightColor, TranslationKey>;
  onColorFilterChange: (color: string) => void;
}) {
  return (
    <div
      className="space-y-1.5 border-t pt-2"
      style={{ borderColor: "var(--border-subtle)" }}
    >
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
              colorFilter === "all" ? "var(--accent)" : "var(--text-secondary)",
          }}
        >
          {t("filterAllColors")}
        </button>
        {(Object.keys(HIGHLIGHT_COLOR_SWATCH) as HighlightColor[]).map((c) => {
          const label = t(colorLabelKey[c]);
          return (
            <button
              key={c}
              type="button"
              title={label}
              aria-label={label}
              onClick={() => onColorFilterChange(colorFilter === c ? "all" : c)}
              className="h-4 w-4 rounded-full cursor-pointer transition-transform"
              style={{
                backgroundColor: HIGHLIGHT_COLOR_SWATCH[c],
                transform: colorFilter === c ? "scale(1.25)" : "scale(1)",
                outline:
                  colorFilter === c ? "2px solid var(--text-primary)" : "none",
              }}
            />
          );
        })}
      </div>
    </div>
  );
}

export function TagsFilterGroup({
  t,
  allTags,
  tagFilter,
  onTagFilterChange,
}: {
  t: Translator;
  allTags: string[];
  tagFilter: string;
  onTagFilterChange: (tag: string) => void;
}) {
  return (
    <div
      className="space-y-1.5 border-t pt-2"
      style={{ borderColor: "var(--border-subtle)" }}
    >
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
                borderColor: active ? "var(--accent)" : "var(--border-subtle)",
                color: active ? "var(--accent)" : "var(--text-secondary)",
              }}
            >
              #{tg}
            </button>
          );
        })}
      </div>
    </div>
  );
}
