"use client";

import type { RefObject } from "react";
import {
  MapPin,
  Globe,
  ChevronDown,
  ChevronLeft,
  ChevronRight,
  Search,
  Check,
  StickyNote,
  Highlighter,
  Bookmark,
  X,
} from "lucide-react";
import type { UnitOption } from "@/lib/learning/units";

export function UnitPickerTrigger({
  locale,
  open,
  setOpen,
  value,
  total,
  onChange,
  showSteppers,
  showCountBadge,
  compact,
  triggerText,
}: {
  locale: "vi" | "en";
  open: boolean;
  setOpen: React.Dispatch<React.SetStateAction<boolean>>;
  value: number | null;
  total: number;
  onChange: (unitIndex: number | null) => void;
  showSteppers: boolean;
  showCountBadge: boolean;
  compact: boolean;
  triggerText: string;
}) {
  return (
    <>
      {showSteppers && value !== null && total > 1 && (
        <button
          type="button"
          disabled={value <= 1}
          onClick={() => onChange(Math.max(1, value - 1))}
          className="rounded-lg border p-1 cursor-pointer disabled:opacity-35 hover:opacity-80 shrink-0"
          style={{
            backgroundColor: "var(--bg-primary)",
            borderColor: "var(--border-subtle)",
            color: "var(--text-secondary)",
          }}
          title={locale === "vi" ? "Trang/mục trước" : "Previous"}
        >
          <ChevronLeft className="h-3.5 w-3.5" />
        </button>
      )}

      <button
        type="button"
        onClick={() => setOpen((v) => !v)}
        className={`inline-flex items-center gap-1.5 rounded-lg border font-medium cursor-pointer transition-colors hover:opacity-90 min-w-0 ${
          compact ? "px-2 py-1 text-[11px]" : "px-2.5 py-1 text-xs"
        }`}
        style={{
          backgroundColor:
            open || value !== null ? "var(--accent-soft)" : "var(--bg-elevated)",
          borderColor:
            open || value !== null ? "var(--accent)" : "var(--border-subtle)",
          color: value !== null ? "var(--accent)" : "var(--text-secondary)",
          maxWidth: compact ? "210px" : "260px",
        }}
        title={triggerText}
      >
        {value !== null ? (
          <MapPin className="h-3 w-3 shrink-0 @max-[32rem]/videoReader:hidden" />
        ) : (
          <Globe className="h-3 w-3 shrink-0" />
        )}
        <span className="truncate @max-[32rem]/videoReader:hidden">{triggerText}</span>
        {showCountBadge && value !== null && (
          <span
            className="rounded px-1 text-[10px] font-mono shrink-0"
            style={{
              backgroundColor: "var(--bg-primary)",
              color: "var(--text-muted)",
            }}
          >
            {value}/{total}
          </span>
        )}
        <ChevronDown
          className={`h-3 w-3 shrink-0 transition-transform ${
            open ? "rotate-180" : ""
          }`}
        />
      </button>

      {showSteppers && value !== null && total > 1 && (
        <button
          type="button"
          disabled={value >= total}
          onClick={() => onChange(Math.min(total, value + 1))}
          className="rounded-lg border p-1 cursor-pointer disabled:opacity-35 hover:opacity-80 shrink-0"
          style={{
            backgroundColor: "var(--bg-primary)",
            borderColor: "var(--border-subtle)",
            color: "var(--text-secondary)",
          }}
          title={locale === "vi" ? "Trang/mục tiếp theo" : "Next"}
        >
          <ChevronRight className="h-3.5 w-3.5" />
        </button>
      )}
    </>
  );
}

function UnitPickerOptionRow({
  u,
  isSelected,
  isReading,
  nCount,
  hCount,
  isBookmarked,
  locale,
  activeItemRef,
  onSelect,
}: {
  u: UnitOption;
  isSelected: boolean;
  isReading: boolean;
  nCount: number;
  hCount: number;
  isBookmarked: boolean;
  locale: "vi" | "en";
  activeItemRef: RefObject<HTMLButtonElement | null>;
  onSelect: (unitIndex: number) => void;
}) {
  return (
    <button
      ref={isSelected ? activeItemRef : undefined}
      type="button"
      onClick={() => onSelect(u.unitIndex)}
      className="flex w-full items-center justify-between gap-2 rounded-lg px-2 py-1.5 text-left text-xs transition-colors hover:bg-[var(--bg-secondary)] cursor-pointer"
      style={{
        paddingLeft: `${Math.max(0, u.level - 1) * 10 + 8}px`,
        backgroundColor: isSelected ? "var(--accent-soft)" : "transparent",
        color: isSelected ? "var(--accent)" : "var(--text-primary)",
      }}
    >
      <div className="min-w-0 flex-1">
        <div className="flex items-center gap-1.5">
          <span
            className="rounded px-1 py-0.5 text-[10px] font-mono font-semibold shrink-0"
            style={{
              backgroundColor: isSelected
                ? "var(--bg-primary)"
                : "var(--bg-secondary)",
              color: isSelected ? "var(--accent)" : "var(--text-muted)",
            }}
          >
            {u.unitIndex}
          </span>
          <span className="truncate font-medium">
            {u.heading || u.shortLabel}
          </span>
          {isReading && !isSelected && (
            <span
              className="h-1.5 w-1.5 rounded-full shrink-0"
              style={{ backgroundColor: "var(--accent)" }}
              title={locale === "vi" ? "Đang đọc" : "Reading"}
            />
          )}
        </div>
      </div>

      <div className="flex items-center gap-1.5 shrink-0 text-[10px]">
        {isBookmarked && (
          <Bookmark
            className="h-2.5 w-2.5"
            fill="currentColor"
            style={{ color: "var(--accent)" }}
          />
        )}
        {nCount > 0 && (
          <span
            className="inline-flex items-center gap-0.5"
            style={{ color: "var(--accent)" }}
          >
            <StickyNote className="h-2.5 w-2.5" />
            {nCount}
          </span>
        )}
        {hCount > 0 && (
          <span
            className="inline-flex items-center gap-0.5"
            style={{ color: "var(--text-muted)" }}
          >
            <Highlighter className="h-2.5 w-2.5" />
            {hCount}
          </span>
        )}
        {isSelected && <Check className="h-3.5 w-3.5" />}
      </div>
    </button>
  );
}

export function UnitPickerDropdown({
  align,
  inputRef,
  activeItemRef,
  query,
  setQuery,
  total,
  locale,
  validDirectJump,
  filteredUnits,
  allowWholeDocument,
  trimmedQuery,
  value,
  fallbackWholeLabel,
  readingUnit,
  currentUnit,
  noteCounts,
  highlightCounts,
  bookmarkedUnits,
  onSelect,
}: {
  align: "left" | "right";
  inputRef: RefObject<HTMLInputElement | null>;
  activeItemRef: RefObject<HTMLButtonElement | null>;
  query: string;
  setQuery: (q: string) => void;
  total: number;
  locale: "vi" | "en";
  validDirectJump: number | null;
  filteredUnits: UnitOption[];
  allowWholeDocument: boolean;
  trimmedQuery: string;
  value: number | null;
  fallbackWholeLabel: string;
  readingUnit: UnitOption | null;
  currentUnit?: number;
  noteCounts?: Map<number, number>;
  highlightCounts?: Map<number, number>;
  bookmarkedUnits?: Set<number>;
  onSelect: (unitIdx: number | null) => void;
}) {
  return (
    <div
      className={`absolute top-full z-40 mt-1.5 w-72 @max-[25rem]/videoReader:w-[calc(100cqw-6rem)] rounded-xl border shadow-xl overflow-hidden flex flex-col ${
        align === "right" ? "right-0" : "left-0"
      }`}
      style={{
        backgroundColor: "var(--bg-elevated)",
        borderColor: "var(--border-strong)",
        maxHeight: "340px",
      }}
    >
      <div
        className="border-b p-2 shrink-0"
        style={{
          backgroundColor: "var(--bg-secondary)",
          borderColor: "var(--border-subtle)",
        }}
      >
        <form
          onSubmit={(e) => {
            e.preventDefault();
            if (validDirectJump !== null) {
              onSelect(validDirectJump);
            } else if (filteredUnits.length > 0) {
              onSelect(filteredUnits[0].unitIndex);
            }
          }}
          className="flex items-center gap-1.5 rounded-lg border px-2 py-1"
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
            ref={inputRef}
            type="text"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder={
              locale === "vi"
                ? `Tìm tên mục hoặc nhập số (1–${total})...`
                : `Search heading or enter # (1–${total})...`
            }
            className="w-full bg-transparent text-xs outline-none"
          />
          {query && (
            <button
              type="button"
              onClick={() => setQuery("")}
              className="cursor-pointer opacity-60 hover:opacity-100"
            >
              <X className="h-3 w-3" />
            </button>
          )}
        </form>
      </div>

      <div className="overflow-y-auto p-1.5 space-y-0.5 flex-1">
        {validDirectJump !== null && (
          <button
            type="button"
            onClick={() => onSelect(validDirectJump)}
            className="flex w-full items-center justify-between gap-2 rounded-lg px-2.5 py-1.5 text-left text-xs font-semibold cursor-pointer"
            style={{
              backgroundColor: "var(--accent-soft)",
              color: "var(--accent)",
            }}
          >
            <span>
              ↵{" "}
              {locale === "vi"
                ? `Đi tới vị trí #${validDirectJump}`
                : `Jump to #${validDirectJump}`}
            </span>
            <span className="font-mono text-[10px]">Enter</span>
          </button>
        )}

        {allowWholeDocument && !trimmedQuery && (
          <button
            type="button"
            onClick={() => onSelect(null)}
            className="flex w-full items-center justify-between gap-2 rounded-lg px-2.5 py-1.5 text-left text-xs font-medium cursor-pointer transition-colors hover:bg-[var(--bg-secondary)]"
            style={{
              backgroundColor:
                value === null ? "var(--accent-soft)" : "transparent",
              color: value === null ? "var(--accent)" : "var(--text-primary)",
            }}
          >
            <span className="inline-flex items-center gap-1.5">
              <Globe className="h-3.5 w-3.5 shrink-0" />
              <span>{fallbackWholeLabel}</span>
            </span>
            {value === null && <Check className="h-3.5 w-3.5 shrink-0" />}
          </button>
        )}

        {readingUnit && readingUnit.unitIndex !== value && !trimmedQuery && (
          <button
            type="button"
            onClick={() => onSelect(readingUnit.unitIndex)}
            className="flex w-full items-center justify-between gap-2 rounded-lg border px-2.5 py-1.5 text-left text-[11px] font-medium cursor-pointer hover:opacity-85 mb-1"
            style={{
              backgroundColor: "var(--bg-secondary)",
              borderColor: "var(--border-subtle)",
              color: "var(--accent)",
            }}
          >
            <span className="inline-flex items-center gap-1.5 truncate">
              <MapPin className="h-3 w-3 shrink-0" />
              <span className="truncate">
                {locale === "vi" ? "Đang đọc: " : "Reading: "}
                {readingUnit.displayLabel}
              </span>
            </span>
          </button>
        )}

        {filteredUnits.length === 0 ? (
          <p
            className="py-6 text-center text-xs"
            style={{ color: "var(--text-muted)" }}
          >
            {locale === "vi"
              ? "Không tìm thấy trang/mục phù hợp"
              : "No matching page/section"}
          </p>
        ) : (
          filteredUnits.map((u) => (
            <UnitPickerOptionRow
              key={u.unitIndex}
              u={u}
              isSelected={value === u.unitIndex}
              isReading={currentUnit === u.unitIndex}
              nCount={noteCounts?.get(u.unitIndex) || 0}
              hCount={highlightCounts?.get(u.unitIndex) || 0}
              isBookmarked={bookmarkedUnits?.has(u.unitIndex) ?? false}
              locale={locale}
              activeItemRef={activeItemRef}
              onSelect={onSelect}
            />
          ))
        )}
      </div>
    </div>
  );
}
