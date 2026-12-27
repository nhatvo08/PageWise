"use client";

import React, { useEffect, useMemo, useState } from "react";
import { ChevronRight } from "lucide-react";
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

export function useDocumentFindSearch(params: {
  documentId: string;
  fileType: SupportedFileType;
  sections: RenderedSection[];
  open: boolean;
  focusNonce: number;
  inputRef: React.RefObject<HTMLInputElement | null>;
  onSearchStateChange: (state: {
    query: string;
    mode: FindMode;
    activeMatch: ActiveExactMatch | null;
  }) => void;
  onJumpToExactMatch: (match: ActiveExactMatch, query: string) => void;
}) {
  const {
    documentId,
    fileType,
    sections,
    open,
    focusNonce,
    inputRef,
    onSearchStateChange,
    onJumpToExactMatch,
  } = params;

  const [mode, setMode] = useState<FindMode>("exact");
  const [query, setQuery] = useState("");
  const [loading, setLoading] = useState(false);
  const [exactMatches, setExactMatches] = useState<ActiveExactMatch[]>([]);
  const [activeIdx, setActiveIdx] = useState(0);
  const [smartHits, setSmartHits] = useState<SmartSearchHit[]>([]);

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
  }, [open, focusNonce, inputRef]);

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
        if (flat.length > 0) onJumpToExactMatch(flat[0], trimmed);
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
          body: JSON.stringify({ documentId, query: trimmed, mode, limit: 10 }),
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
          if (flat.length > 0) onJumpToExactMatch(flat[0], trimmed);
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

  const stepExact = (delta: number) => {
    if (exactMatches.length === 0) return;
    const next = (activeIdx + delta + exactMatches.length) % exactMatches.length;
    setActiveIdx(next);
    onJumpToExactMatch(exactMatches[next], query.trim());
  };

  return {
    mode,
    setMode,
    query,
    setQuery,
    loading,
    exactMatches,
    activeIdx,
    smartHits,
    stepExact,
  };
}

export function FindSmartResultsDropdown({
  loading,
  smartHits,
  noMatchesLabel,
  onJumpToSmartHit,
}: {
  loading: boolean;
  smartHits: SmartSearchHit[];
  noMatchesLabel: string;
  onJumpToSmartHit: (unitIndex: number, snippet: string) => void;
}) {
  return (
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
          {noMatchesLabel}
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
  );
}
