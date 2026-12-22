"use client";

import React, {
  useEffect,
  useLayoutEffect,
  useMemo,
  useRef,
} from "react";
import { ChevronUp, ChevronDown } from "lucide-react";
import { useApp } from "@/components/providers/AppProvider";
import { useScrollUnitTracker } from "./useScrollUnitTracker";
import { useSectionNavigation } from "./useSectionNavigation";
import type { ActiveExactMatch } from "./DocumentFindBar";
import type { HighlightAnchorRect } from "./HighlightPopover";
import type { RenderedSection } from "@/lib/adapters/types";
import type { HighlightItem, NavigationRequest } from "./types";
import { MarkdownSectionCard } from "./MarkdownSectionCard";

const WINDOW_BATCH = 8;

export interface MarkdownViewerProps {
  onSeek?: (seconds: number) => void;
  trackingDisabled?: boolean;
  documentId?: string;
  documentTitle?: string;
  sections: RenderedSection[];
  initialUnit?: number;
  currentUnit?: number;
  isPlainText?: boolean;
  highlights: HighlightItem[];
  activeHighlightId?: string | null;
  searchQuery?: string;
  activeSearchTarget?: ActiveExactMatch | null;
  noteCounts?: Map<number, number>;
  navigationRequest: NavigationRequest | null;
  onUnitChange: (unitIndex: number) => void;
  onQuickNoteForUnit?: (unitIndex: number) => void;
  onInspectHighlight?: (item: HighlightItem, rect: HighlightAnchorRect) => void;
  onNavigateUnit?: (unitIndex: number) => void;
  onAskTutor?: (
    prompt: string,
    unitIndex: number,
    overrideScope?: "unit" | "book"
  ) => void;
  onCreateFlashcard?: (front: string, back: string, unitIndex: number) => void;
}

type PendingScrollAnchor =
  | { kind: "preserve-top"; scrollTop: number }
  | { kind: "anchor-unit"; unitIndex: number; offsetTop: number };

export const MarkdownViewer = React.memo(function MarkdownViewer({
  onSeek,
  trackingDisabled,
  documentId,
  documentTitle,
  sections,
  initialUnit = 1,
  currentUnit,
  isPlainText = false,
  highlights,
  activeHighlightId: externalActiveHighlightId,
  searchQuery = "",
  activeSearchTarget = null,
  noteCounts,
  navigationRequest,
  onUnitChange,
  onQuickNoteForUnit,
  onInspectHighlight,
  onNavigateUnit,
  onAskTutor,
  onCreateFlashcard,
}: MarkdownViewerProps) {
  const { typography } = useApp();
  const containerRef = useRef<HTMLDivElement | null>(null);
  const bottomSentinelRef = useRef<HTMLDivElement | null>(null);
  const pendingScrollRef = useRef<PendingScrollAnchor | null>(null);
  const total = sections.length;
  const { navLockUntilRef, range, setRange, flashUnit, flashHighlightId } = useSectionNavigation({
    containerRef, pendingScrollRef, sections, documentId, initialUnit, navigationRequest, batch: WINDOW_BATCH,
  });

  const visibleSections = useMemo(
    () => sections.slice(range[0], range[1]),
    [sections, range]
  );

  useScrollUnitTracker({
    enabled: !trackingDisabled,
    containerRef,
    onUnitChange,
    currentUnit: currentUnit ?? initialUnit,
    lockUntilRef: navLockUntilRef,
    depsKey: `${range[0]}-${range[1]}`,
  });

  const highlightsByUnit = useMemo(() => {
    const map = new Map<number, HighlightItem[]>();
    for (const h of highlights) {
      const list = map.get(h.unitIndex);
      if (list) list.push(h);
      else map.set(h.unitIndex, [h]);
    }
    return map;
  }, [highlights]);

  // Smooth auto-load next batch when reader approaches the bottom of loaded sections
  useEffect(() => {
    const sentinel = bottomSentinelRef.current;
    const container = containerRef.current;
    if (!sentinel || !container || range[1] >= total) return;
    if (typeof IntersectionObserver === "undefined") return;

    const io = new IntersectionObserver(
      (entries) => {
        if (entries.some((e) => e.isIntersecting)) {
          pendingScrollRef.current = {
            kind: "preserve-top",
            scrollTop: container.scrollTop,
          };
          setRange(([start, end]) =>
            end < total ? [start, Math.min(total, end + WINDOW_BATCH)] : [start, end]
          );
        }
      },
      { root: container, rootMargin: "320px 0px" }
    );
    io.observe(sentinel);
    return () => io.disconnect();
  }, [range, total, setRange]);

  const resolvedActiveHighlightId =
    externalActiveHighlightId || flashHighlightId;

  useLayoutEffect(() => {
    const pending = pendingScrollRef.current;
    const container = containerRef.current;
    if (!pending || !container) return;
    pendingScrollRef.current = null;

    if (pending.kind === "preserve-top") {
      if (Math.abs(container.scrollTop - pending.scrollTop) > 1) {
        container.scrollTop = pending.scrollTop;
      }
      return;
    }

    const anchorEl = container.querySelector<HTMLElement>(
      `[data-unit-index="${pending.unitIndex}"]`
    );
    if (!anchorEl) return;

    const containerTop = container.getBoundingClientRect().top;
    const nextOffsetTop = anchorEl.getBoundingClientRect().top - containerTop;
    const delta = nextOffsetTop - pending.offsetTop;
    if (Math.abs(delta) > 1) {
      container.scrollTop += delta;
      const postOffsetTop = anchorEl.getBoundingClientRect().top - containerTop;
      const residual = postOffsetTop - pending.offsetTop;
      if (Math.abs(residual) > 1) {
        container.scrollTop += residual;
      }
    }
  }, [range]);

  const loadPrevious = (e: React.MouseEvent<HTMLButtonElement>) => {
    e.currentTarget.blur();
    const container = containerRef.current;
    const firstSection = sections[range[0]];
    if (container && firstSection) {
      const anchorEl = container.querySelector<HTMLElement>(
        `[data-unit-index="${firstSection.unitIndex}"]`
      );
      if (anchorEl) {
        const offsetTop =
          anchorEl.getBoundingClientRect().top -
          container.getBoundingClientRect().top;
        pendingScrollRef.current = {
          kind: "anchor-unit",
          unitIndex: firstSection.unitIndex,
          offsetTop,
        };
      }
    }
    setRange(([start, end]) => [Math.max(0, start - WINDOW_BATCH), end]);
  };

  const loadNext = (e: React.MouseEvent<HTMLButtonElement>) => {
    e.currentTarget.blur();
    const container = containerRef.current;
    if (container) {
      pendingScrollRef.current = {
        kind: "preserve-top",
        scrollTop: container.scrollTop,
      };
    }
    setRange(([start, end]) => [start, Math.min(total, end + WINDOW_BATCH)]);
  };

  const fontClass =
    typography.fontFamily === "serif"
      ? "font-serif"
      : typography.fontFamily === "mono"
        ? "font-mono"
        : "font-sans";

  return (
    <div ref={containerRef} style={{ scrollbarGutter: "stable" }} className={onSeek
      ? "h-full overflow-y-auto overscroll-contain px-3 py-3 @[30rem]/panel:px-5"
      : "h-full overflow-y-auto px-6 py-8 sm:px-10"}>
      <div
        className={`mx-auto max-w-3xl reader-prose ${fontClass}`}
        style={{
          fontSize: `${typography.fontSize}px`,
          lineHeight: typography.lineHeight,
        }}
      >
        {range[0] > 0 && (
          <div
            className="mb-6 flex justify-center font-sans"
            style={{ overflowAnchor: "none" }}
          >
            <button
              type="button"
              onClick={loadPrevious}
              className="inline-flex items-center gap-1.5 rounded-xl border px-4 py-2 text-xs font-medium cursor-pointer transition-colors hover:opacity-85"
              style={{
                backgroundColor: "var(--bg-elevated)",
                borderColor: "var(--border-strong)",
                color: "var(--text-primary)",
              }}
            >
              <ChevronUp className="h-3.5 w-3.5" />
              <span>
                Tải các mục trước (Mục {Math.max(1, range[0] - WINDOW_BATCH + 1)}–{range[0]})
              </span>
            </button>
          </div>
        )}

        {visibleSections.map((sec) => (
          <MarkdownSectionCard
            key={sec.unitIndex}
            section={sec}
            onSeek={onSeek}
            documentId={documentId}
            documentTitle={documentTitle}
            isPlainText={isPlainText}
            sectionHighlights={highlightsByUnit.get(sec.unitIndex)}
            activeHighlightId={resolvedActiveHighlightId}
            searchQuery={searchQuery}
            activeSearchIndex={
              activeSearchTarget?.unitIndex === sec.unitIndex
                ? activeSearchTarget.occurrenceInUnit
                : -1
            }
            noteCount={noteCounts?.get(sec.unitIndex) || 0}
            isFlashed={flashUnit === sec.unitIndex}
            onQuickNote={onQuickNoteForUnit}
            onInspectHighlight={onInspectHighlight}
            onNavigateUnit={onNavigateUnit}
            onAskTutor={onAskTutor}
            onCreateFlashcard={onCreateFlashcard}
          />
        ))}

        {range[1] < total && (
          <div
            ref={bottomSentinelRef}
            className="mt-6 mb-8 flex flex-col items-center gap-2 font-sans"
            style={{ overflowAnchor: "none" }}
          >
            <button
              type="button"
              onClick={loadNext}
              className="inline-flex items-center gap-1.5 rounded-xl px-5 py-2.5 text-xs font-semibold cursor-pointer transition-opacity hover:opacity-90"
              style={{
                backgroundColor: "var(--accent)",
                color: "var(--accent-foreground)",
              }}
            >
              <span>
                Đọc tiếp Mục {range[1] + 1}–{Math.min(total, range[1] + WINDOW_BATCH)} / {total}
              </span>
              <ChevronDown className="h-3.5 w-3.5" />
            </button>
          </div>
        )}
      </div>
    </div>
  );
});
