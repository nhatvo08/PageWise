"use client";

import { useState, useRef, useEffect, useMemo } from "react";
import { useApp } from "@/components/providers/AppProvider";
import type { UnitOption } from "@/lib/learning/units";
import { UnitPickerDropdown, UnitPickerTrigger } from "./UnitPickerParts";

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
      <UnitPickerTrigger
        locale={locale}
        open={open}
        setOpen={setOpen}
        value={value}
        total={total}
        onChange={onChange}
        showSteppers={showSteppers}
        showCountBadge={showCountBadge}
        compact={compact}
        triggerText={triggerText}
      />

      {open && (
        <UnitPickerDropdown
          align={align}
          inputRef={inputRef}
          activeItemRef={activeItemRef}
          query={query}
          setQuery={setQuery}
          total={total}
          locale={locale}
          validDirectJump={validDirectJump}
          filteredUnits={filteredUnits}
          allowWholeDocument={allowWholeDocument}
          trimmedQuery={trimmedQuery}
          value={value}
          fallbackWholeLabel={fallbackWholeLabel}
          readingUnit={readingUnit}
          currentUnit={currentUnit}
          noteCounts={noteCounts}
          highlightCounts={highlightCounts}
          bookmarkedUnits={bookmarkedUnits}
          onSelect={handleSelect}
        />
      )}
    </div>
  );
}
