"use client";

import { ChevronDown, ChevronUp, Search, X } from "lucide-react";
import { useApp } from "@/components/providers/AppProvider";

interface CanvasSearchBarProps {
  open: boolean;
  query: string;
  matchCount: number;
  activeIndex: number;
  onQueryChange: (q: string) => void;
  onNext: () => void;
  onPrev: () => void;
  onClose: () => void;
}

export function CanvasSearchBar({
  open,
  query,
  matchCount,
  activeIndex,
  onQueryChange,
  onNext,
  onPrev,
  onClose,
}: CanvasSearchBarProps) {
  const { t } = useApp();
  if (!open) return null;

  return (
    <div
      onPointerDown={(e) => e.stopPropagation()}
      className="absolute right-3 top-3 z-30 flex items-center gap-1.5 rounded-xl border px-2.5 py-1.5 shadow-xl"
      style={{
        backgroundColor: "var(--bg-elevated)",
        borderColor: "var(--accent)",
      }}
    >
      <Search className="h-3.5 w-3.5 shrink-0 opacity-65" />
      <input
        autoFocus
        value={query}
        onChange={(e) => onQueryChange(e.target.value)}
        onKeyDown={(e) => {
          if (e.key === "Escape") {
            e.preventDefault();
            onClose();
          } else if (e.key === "Enter") {
            e.preventDefault();
            if (e.shiftKey) onPrev();
            else onNext();
          }
        }}
        placeholder={t("canvasSearchPlaceholder")}
        className="w-44 sm:w-52 bg-transparent text-xs outline-none"
      />
      <span
        className="min-w-[44px] text-right text-[10px] font-mono"
        style={{ color: "var(--text-muted)" }}
      >
        {query.trim()
          ? matchCount > 0
            ? `${activeIndex + 1}/${matchCount}`
            : "0/0"
          : ""}
      </span>
      <button
        type="button"
        disabled={matchCount === 0}
        onClick={onPrev}
        className="rounded p-1 hover:bg-[var(--bg-hover)] cursor-pointer disabled:opacity-30"
        aria-label="Previous match"
      >
        <ChevronUp className="h-3.5 w-3.5" />
      </button>
      <button
        type="button"
        disabled={matchCount === 0}
        onClick={onNext}
        className="rounded p-1 hover:bg-[var(--bg-hover)] cursor-pointer disabled:opacity-30"
        aria-label="Next match"
      >
        <ChevronDown className="h-3.5 w-3.5" />
      </button>
      <button
        type="button"
        onClick={onClose}
        className="rounded p-1 hover:bg-[var(--bg-hover)] cursor-pointer"
        aria-label="Close search"
      >
        <X className="h-3.5 w-3.5" />
      </button>
    </div>
  );
}
