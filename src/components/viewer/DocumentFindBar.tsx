"use client";

import React, { useEffect, useMemo, useRef, useState } from "react";
import {
  ChevronDown,
  ChevronRight,
  ChevronUp,
  Loader2,
  Search,
  Sparkles,
  X,
} from "lucide-react";
import { useApp } from "@/components/providers/AppProvider";
import { safeJsonParse } from "@/lib/utils";
import type { RenderedSection, SupportedFileType } from "@/lib/adapters/types";

export type FindMode = "exact" | "smart";

export interface ActiveExactMatch {
  unitIndex: number;
  occurrenceInUnit: number;
  unitLabel: string;
}

interface SmartSearchHit {
  id: number;
  unitIndex: number;
  unitLabel: string;
  heading: string;
  content: string;
}

interface ExactApiUnitHit {
  unitIndex: number;
  unitLabel: string;
  matchCount: number;
}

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

function decodeHtmlEntities(text: string): string {
  return text.replace(
    /&(#x[0-9a-f]+|#\d+|amp|lt|gt|quot|apos|nbsp);/gi,
    (match, entity: string) => {
      const lower = entity.toLowerCase();
      switch (lower) {
        case "amp":
          return "&";
        case "lt":
          return "<";
        case "gt":
          return ">";
        case "quot":
          return '"';
        case "apos":
          return "'";
        case "nbsp":
          return " ";
        default: {
          const code = lower.startsWith("#x")
            ? parseInt(lower.slice(2), 16)
            : parseInt(lower.slice(1), 10);
          if (Number.isFinite(code) && code > 0 && code <= 0x10ffff) {
            try {
              return String.fromCodePoint(code);
            } catch {
              return match;
            }
          }
          return match;
        }
      }
    }
  );
}

function stripSectionToPlainText(
  section: RenderedSection,
  fileType: SupportedFileType
): string {
  if (section.plainText && section.plainText.trim()) {
    return fileType === "html" || fileType === "docx" || fileType === "epub"
      ? decodeHtmlEntities(section.plainText)
      : section.plainText;
  }
  if (fileType === "pptx") {
    const slide = safeJsonParse<{
      title?: string;
      bullets?: string[];
    }>(section.content, {});
    return [slide.title || "", ...(slide.bullets || []), section.notes || ""].join(" ");
  }
  if (fileType === "html" || fileType === "docx" || fileType === "epub") {
    return decodeHtmlEntities(section.content.replace(/<[^>]+>/g, " "));
  }
  if (fileType === "md") {
    return decodeHtmlEntities(section.content.replace(/(\*\*|__|`)/g, ""));
  }
  return section.content;
}

function countNormalizedOccurrences(norm: string, needleLower: string): number {
  if (!norm || !needleLower) return 0;
  let count = 0;
  let from = 0;
  while (count < 60) {
    const idx = norm.indexOf(needleLower, from);
    if (idx === -1) break;
    count += 1;
    from = idx + Math.max(1, needleLower.length);
  }
  return count;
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
  const [mode, setMode] = useState<FindMode>("exact");
  const [query, setQuery] = useState("");
  const [loading, setLoading] = useState(false);

  // Exact match flat list across units
  const [exactMatches, setExactMatches] = useState<ActiveExactMatch[]>([]);
  const [activeIdx, setActiveIdx] = useState(0);

  // Smart hybrid search hits
  const [smartHits, setSmartHits] = useState<SmartSearchHit[]>([]);

  // Pre-compute normalized plain text once per document for instant client-side search on non-PDF
  const sectionTextCache = useMemo(() => {
    if (fileType === "pdf") return [];
    return sections.map((s) => ({
      unitIndex: s.unitIndex,
      unitLabel: s.unitLabel,
      normText: stripSectionToPlainText(s, fileType).replace(/\s+/g, " ").toLowerCase(),
    }));
  }, [sections, fileType]);

  useEffect(() => {
    if (open) {
      requestAnimationFrame(() => {
        inputRef.current?.focus();
        inputRef.current?.select();
      });
    }
  }, [open, focusNonce]);

  // Clear parent highlight state whenever closed or query cleared
  useEffect(() => {
    if (!open) {
      onSearchStateChange({ query: "", mode, activeMatch: null });
      return;
    }
    const trimmed = query.trim();
    const activeMatch =
      mode === "exact" && exactMatches.length > 0
        ? exactMatches[Math.min(activeIdx, exactMatches.length - 1)]
        : null;
    onSearchStateChange({
      query: mode === "exact" && trimmed.length >= 2 ? trimmed : "",
      mode,
      activeMatch,
    });
  }, [open, query, mode, exactMatches, activeIdx, onSearchStateChange]);

  // Execute Exact or Smart search when query / mode changes
  useEffect(() => {
    if (!open) return;
    const trimmed = query.trim();
    if (trimmed.length < 2) {
      setExactMatches([]);
      setSmartHits([]);
      setActiveIdx(0);
      setLoading(false);
      return;
    }

    // Fast path: debounced client-side exact scan for non-PDF formats
    if (mode === "exact" && fileType !== "pdf") {
      const timer = window.setTimeout(() => {
        const needleLower = trimmed.replace(/\s+/g, " ").toLowerCase();
        const flat: ActiveExactMatch[] = [];
        for (const sec of sectionTextCache) {
          const cnt = countNormalizedOccurrences(sec.normText, needleLower);
          for (let occ = 0; occ < cnt; occ++) {
            flat.push({
              unitIndex: sec.unitIndex,
              occurrenceInUnit: occ,
              unitLabel: sec.unitLabel,
            });
          }
          if (flat.length >= 500) break;
        }
        setExactMatches(flat);
        setActiveIdx(0);
        if (flat.length > 0) {
          onJumpToExactMatch(flat[0], trimmed);
        }
      }, 100);
      return () => window.clearTimeout(timer);
    }

    const controller = new AbortController();
    const timer = window.setTimeout(async () => {
      setLoading(true);
      try {
        const res = await fetch("/api/search", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          signal: controller.signal,
          body: JSON.stringify({
            documentId,
            query: trimmed,
            mode,
            limit: 10,
          }),
        });
        if (!res.ok) throw new Error(`HTTP ${res.status}`);
        const data = await res.json();
        if (controller.signal.aborted) return;

        if (mode === "exact") {
          const hits = (data.hits || []) as ExactApiUnitHit[];
          const flat: ActiveExactMatch[] = [];
          for (const h of hits) {
            for (let occ = 0; occ < h.matchCount; occ++) {
              flat.push({
                unitIndex: h.unitIndex,
                occurrenceInUnit: occ,
                unitLabel: h.unitLabel,
              });
            }
          }
          setExactMatches(flat);
          setActiveIdx(0);
          if (flat.length > 0) {
            onJumpToExactMatch(flat[0], trimmed);
          }
        } else {
          setSmartHits((data.results || []) as SmartSearchHit[]);
        }
      } catch {
        // Ignore abort / transient errors
      } finally {
        if (!controller.signal.aborted) setLoading(false);
      }
    }, 200);

    return () => {
      window.clearTimeout(timer);
      controller.abort();
    };
  }, [
    open,
    query,
    mode,
    documentId,
    fileType,
    sectionTextCache,
    onJumpToExactMatch,
  ]);

  if (!open) return null;

  const stepExact = (delta: number) => {
    if (exactMatches.length === 0) return;
    const next = (activeIdx + delta + exactMatches.length) % exactMatches.length;
    setActiveIdx(next);
    onJumpToExactMatch(exactMatches[next], query.trim());
  };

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
        {/* Mode Switcher: Exact vs Smart */}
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

        {/* Search Input */}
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

        {/* Match Status & Steppers */}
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

      {/* Smart Mode Dropdown Results */}
      {mode === "smart" && query.trim().length >= 2 && (
        <div
          className="absolute left-0 right-0 top-full max-h-72 overflow-y-auto border-b shadow-lg p-2 space-y-1.5"
          style={{
            backgroundColor: "var(--bg-elevated)",
            borderColor: "var(--border-strong)",
          }}
        >
          {!loading && smartHits.length === 0 ? (
            <p
              className="py-4 text-center text-xs"
              style={{ color: "var(--text-muted)" }}
            >
              {t("findNoMatches")}
            </p>
          ) : (
            smartHits.map((hit) => (
              <button
                key={hit.id}
                type="button"
                onClick={() => {
                  onJumpToSmartHit(hit.unitIndex, hit.content.slice(0, 100));
                }}
                className="w-full text-left rounded-lg border p-2 space-y-0.5 transition-colors hover:border-[var(--accent)] cursor-pointer"
                style={{
                  backgroundColor: "var(--bg-primary)",
                  borderColor: "var(--border-subtle)",
                }}
              >
                <div
                  className="flex items-center justify-between text-[11px] font-semibold"
                  style={{ color: "var(--accent)" }}
                >
                  <span className="truncate">
                    {hit.unitLabel}
                    {hit.heading ? ` · ${hit.heading}` : ""}
                  </span>
                  <ChevronRight className="h-3 w-3 shrink-0" />
                </div>
                <p
                  className="text-xs line-clamp-2"
                  style={{ color: "var(--text-secondary)" }}
                >
                  {hit.content}
                </p>
              </button>
            ))
          )}
        </div>
      )}
    </div>
  );
}
