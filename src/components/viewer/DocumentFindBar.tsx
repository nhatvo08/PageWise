"use client";

import { useRef } from "react";
import {
  ChevronDown,
  ChevronUp,
  Loader2,
  Search,
  Sparkles,
  X,
} from "lucide-react";
import { useApp } from "@/components/providers/AppProvider";
import type { RenderedSection, SupportedFileType } from "@/lib/adapters/types";
import {
  FindSmartResultsDropdown,
  useDocumentFindSearch,
  type ActiveExactMatch,
  type FindMode,
} from "./DocumentFindBarParts";

export type { ActiveExactMatch, FindMode } from "./DocumentFindBarParts";

interface DocumentFindBarProps {
  documentId: string;
  fileType: SupportedFileType;
  sections: RenderedSection[];
  open: boolean;
  focusNonce: number;
  onSearchStateChange: (state: {
    query: string;
    mode: FindMode;
    activeMatch: ActiveExactMatch | null;
  }) => void;
  onJumpToExactMatch: (match: ActiveExactMatch, query: string) => void;
  onJumpToSmartHit: (unitIndex: number, snippet: string) => void;
  onClose: () => void;
}

export function DocumentFindBar({
  documentId,
  fileType,
  sections,
  open,
  focusNonce,
  onSearchStateChange,
  onJumpToExactMatch,
  onJumpToSmartHit,
  onClose,
}: DocumentFindBarProps) {
  const { t, locale } = useApp();
  const inputRef = useRef<HTMLInputElement | null>(null);
  const {
    mode,
    setMode,
    query,
    setQuery,
    loading,
    exactMatches,
    activeIdx,
    smartHits,
    stepExact,
  } = useDocumentFindSearch({
    documentId,
    fileType,
    sections,
    open,
    focusNonce,
    inputRef,
    onSearchStateChange,
    onJumpToExactMatch,
  });

  if (!open) return null;

  const activeMatch = exactMatches[activeIdx];

  return (
    <div
      className="relative border-b shrink-0 z-30"
      style={{
        backgroundColor: "var(--bg-elevated)",
        borderColor: "var(--border-subtle)",
      }}
    >
      <div className="flex flex-wrap items-center gap-2 px-3 py-1.5 text-xs">
        <div
          className="inline-flex items-center rounded-lg border p-0.5 shrink-0"
          style={{
            backgroundColor: "var(--bg-secondary)",
            borderColor: "var(--border-subtle)",
          }}
        >
          <button
            type="button"
            onClick={() => setMode("exact")}
            className="inline-flex items-center gap-1 rounded-md px-2 py-0.5 text-[11px] font-medium cursor-pointer transition-colors"
            style={{
              backgroundColor:
                mode === "exact" ? "var(--bg-elevated)" : "transparent",
              color:
                mode === "exact" ? "var(--accent)" : "var(--text-secondary)",
            }}
          >
            <Search className="h-3 w-3" />
            <span>{t("findModeExact")}</span>
          </button>
          <button
            type="button"
            onClick={() => setMode("smart")}
            className="inline-flex items-center gap-1 rounded-md px-2 py-0.5 text-[11px] font-medium cursor-pointer transition-colors"
            style={{
              backgroundColor:
                mode === "smart" ? "var(--bg-elevated)" : "transparent",
              color:
                mode === "smart" ? "var(--accent)" : "var(--text-secondary)",
            }}
          >
            <Sparkles className="h-3 w-3" />
            <span>{t("findModeSmart")}</span>
          </button>
        </div>

        <input
          ref={inputRef}
          data-testid="document-find"
          value={query}
          onChange={(e) => setQuery(e.target.value)}
          onKeyDown={(e) => {
            if (e.key === "Escape") {
              e.preventDefault();
              onClose();
            } else if (e.key === "Enter" && mode === "exact") {
              e.preventDefault();
              stepExact(e.shiftKey ? -1 : 1);
            }
          }}
          placeholder={
            mode === "exact"
              ? t("findExactPlaceholder")
              : t("findSmartPlaceholder")
          }
          className="flex-1 min-w-[160px] bg-transparent text-xs outline-none"
          style={{ color: "var(--text-primary)" }}
        />

        {loading ? (
          <Loader2
            className="h-3.5 w-3.5 animate-spin shrink-0"
            style={{ color: "var(--accent)" }}
          />
        ) : mode === "exact" && query.trim().length >= 2 ? (
          <span
            className="text-[11px] font-mono shrink-0"
            style={{ color: "var(--text-muted)" }}
          >
            {exactMatches.length > 0 && activeMatch
              ? `${activeIdx + 1}/${exactMatches.length} · ${
                  fileType === "pdf"
                    ? `${locale === "vi" ? "Tr." : "P."} ${activeMatch.unitIndex}`
                    : activeMatch.unitLabel
                }`
              : t("findNoMatches")}
          </span>
        ) : null}

        <div className="flex items-center gap-1 shrink-0">
          {mode === "exact" && (
            <>
              <button
                type="button"
                disabled={exactMatches.length === 0}
                onClick={() => stepExact(-1)}
                className="rounded border p-0.5 cursor-pointer disabled:opacity-40"
                style={{ borderColor: "var(--border-subtle)" }}
                title="Shift+Enter"
              >
                <ChevronUp className="h-3.5 w-3.5" />
              </button>
              <button
                type="button"
                disabled={exactMatches.length === 0}
                onClick={() => stepExact(1)}
                className="rounded border p-0.5 cursor-pointer disabled:opacity-40"
                style={{ borderColor: "var(--border-subtle)" }}
                title="Enter"
              >
                <ChevronDown className="h-3.5 w-3.5" />
              </button>
            </>
          )}
          <button
            type="button"
            onClick={onClose}
            className="rounded p-0.5 cursor-pointer hover:opacity-80"
            title="Esc"
          >
            <X className="h-3.5 w-3.5" />
          </button>
        </div>
      </div>

      {mode === "smart" && query.trim().length >= 2 && (
        <FindSmartResultsDropdown
          loading={loading}
          smartHits={smartHits}
          noMatchesLabel={t("findNoMatches")}
          onJumpToSmartHit={onJumpToSmartHit}
        />
      )}
    </div>
  );
}
