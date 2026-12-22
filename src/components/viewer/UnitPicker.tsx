"use client";

import { useState, useRef, useEffect, useMemo } from "react";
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
import { useApp } from "@/components/providers/AppProvider";
import type { UnitOption } from "@/lib/learning/units";

interface UnitPickerProps {
  units: UnitOption[];
  value: number | null;
  currentUnit?: number;
  onChange: (unitIndex: number | null) => void;
  allowWholeDocument?: boolean;
  wholeDocumentLabel?: string;
  showSteppers?: boolean;
  showCountBadge?: boolean;
  noteCounts?: Map<number, number>;
  highlightCounts?: Map<number, number>;
  bookmarkedUnits?: Set<number>;
  align?: "left" | "right";
  compact?: boolean;
  triggerLabelOverride?: string;
}

export function UnitPicker({
  units,
  value,
  currentUnit,
  onChange,
  allowWholeDocument = false,
  wholeDocumentLabel,
  showSteppers = false,
  showCountBadge = false,
  noteCounts,
  highlightCounts,
  bookmarkedUnits,
  align = "left",
  compact = false,
  triggerLabelOverride,
}: UnitPickerProps) {
  const { locale } = useApp();
  const [open, setOpen] = useState(false);
  const [query, setQuery] = useState("");
  const wrapperRef = useRef<HTMLDivElement | null>(null);
  const inputRef = useRef<HTMLInputElement | null>(null);
  const activeItemRef = useRef<HTMLButtonElement | null>(null);

  const total = units.length;
  const selectedUnit =
    value !== null ? units.find((u) => u.unitIndex === value) || null : null;
  const readingUnit =
    currentUnit !== undefined
      ? units.find((u) => u.unitIndex === currentUnit) || null
      : null;

  useEffect(() => {
    if (!open) return;
    const handleOutside = (e: MouseEvent) => {
      if (
        wrapperRef.current &&
        !wrapperRef.current.contains(e.target as Node)
      ) {
        setOpen(false);
      }
    };
    const handleKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") setOpen(false);
    };
    window.addEventListener("mousedown", handleOutside);
    window.addEventListener("keydown", handleKey);
    requestAnimationFrame(() => {
      inputRef.current?.focus();
      activeItemRef.current?.scrollIntoView({ block: "nearest" });
    });
    return () => {
      window.removeEventListener("mousedown", handleOutside);
      window.removeEventListener("keydown", handleKey);
    };
  }, [open]);

  const trimmedQuery = query.trim();
  const parsedNumber = /^\d+$/.test(trimmedQuery)
    ? parseInt(trimmedQuery, 10)
    : null;
  const validDirectJump =
    parsedNumber !== null && parsedNumber >= 1 && parsedNumber <= total
      ? parsedNumber
      : null;

  const filteredUnits = useMemo(() => {
    const q = trimmedQuery.toLowerCase();
    if (!q) return units;
    return units.filter(
      (u) =>
        u.displayLabel.toLowerCase().includes(q) ||
        u.heading.toLowerCase().includes(q) ||
        u.shortLabel.toLowerCase().includes(q) ||
        String(u.unitIndex) === q
    );
  }, [units, trimmedQuery]);

  const handleSelect = (unitIdx: number | null) => {
    onChange(unitIdx);
    setOpen(false);
    setQuery("");
  };

  const fallbackWholeLabel =
    wholeDocumentLabel ||
    (locale === "vi" ? "Chung cho cả bài" : "Whole Lesson");

  const triggerText =
    triggerLabelOverride ||
    (selectedUnit ? selectedUnit.displayLabel : fallbackWholeLabel);

  return (
    <div ref={wrapperRef} className="relative inline-flex items-center gap-1 min-w-0">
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

      {open && (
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
          {/* Search / Quick Jump Input */}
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
                  handleSelect(validDirectJump);
                } else if (filteredUnits.length > 0) {
                  handleSelect(filteredUnits[0].unitIndex);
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

          {/* Quick Shortcuts */}
          <div className="overflow-y-auto p-1.5 space-y-0.5 flex-1">
            {validDirectJump !== null && (
              <button
                type="button"
                onClick={() => handleSelect(validDirectJump)}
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
                onClick={() => handleSelect(null)}
                className="flex w-full items-center justify-between gap-2 rounded-lg px-2.5 py-1.5 text-left text-xs font-medium cursor-pointer transition-colors hover:bg-[var(--bg-secondary)]"
                style={{
                  backgroundColor:
                    value === null ? "var(--accent-soft)" : "transparent",
                  color:
                    value === null ? "var(--accent)" : "var(--text-primary)",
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
                onClick={() => handleSelect(readingUnit.unitIndex)}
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
              filteredUnits.map((u) => {
                const isSelected = value === u.unitIndex;
                const isReading = currentUnit === u.unitIndex;
                const nCount = noteCounts?.get(u.unitIndex) || 0;
                const hCount = highlightCounts?.get(u.unitIndex) || 0;
                const isBookmarked = bookmarkedUnits?.has(u.unitIndex) ?? false;

                return (
                  <button
                    key={u.unitIndex}
                    ref={isSelected ? activeItemRef : undefined}
                    type="button"
                    onClick={() => handleSelect(u.unitIndex)}
                    className="flex w-full items-center justify-between gap-2 rounded-lg px-2 py-1.5 text-left text-xs transition-colors hover:bg-[var(--bg-secondary)] cursor-pointer"
                    style={{
                      paddingLeft: `${Math.max(0, u.level - 1) * 10 + 8}px`,
                      backgroundColor: isSelected
                        ? "var(--accent-soft)"
                        : "transparent",
                      color: isSelected
                        ? "var(--accent)"
                        : "var(--text-primary)",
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
                            color: isSelected
                              ? "var(--accent)"
                              : "var(--text-muted)",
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
              })
            )}
          </div>
        </div>
      )}
    </div>
  );
}
