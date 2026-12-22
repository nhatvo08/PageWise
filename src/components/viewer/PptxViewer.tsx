"use client";

import React, { useEffect, useMemo, useRef, useState } from "react";
import { ChevronLeft, ChevronRight } from "lucide-react";
import { useApp } from "@/components/providers/AppProvider";
import type { VisionCaptureRequest } from "@/features/vision";
import { useSectionNavigation } from "./useSectionNavigation";
import { useScrollUnitTracker } from "./useScrollUnitTracker";
import type { ActiveExactMatch } from "./DocumentFindBar";
import type { HighlightAnchorRect } from "./HighlightPopover";
import type { RenderedSection } from "@/lib/adapters/types";
import type { HighlightItem, NavigationRequest } from "./types";
import { SLIDE_WINDOW, PptxSlideCard } from "./PptxSlideCard";

interface PptxViewerProps {
  documentId: string;
  sections: RenderedSection[];
  currentUnit: number;
  highlights: HighlightItem[];
  activeHighlightId?: string | null;
  searchQuery?: string;
  activeSearchTarget?: ActiveExactMatch | null;
  noteCounts?: Map<number, number>;
  navigationRequest: NavigationRequest | null;
  onUnitChange: (unitIndex: number) => void;
  onQuickNoteForUnit?: (unitIndex: number) => void;
  onAnalyzeImage?: (capture: VisionCaptureRequest) => void;
  onInspectHighlight?: (item: HighlightItem, rect: HighlightAnchorRect) => void;
}

export const PptxViewer = React.memo(function PptxViewer({
  documentId,
  sections,
  currentUnit,
  highlights,
  activeHighlightId: externalActiveHighlightId,
  searchQuery = "",
  activeSearchTarget = null,
  noteCounts,
  navigationRequest,
  onUnitChange,
  onQuickNoteForUnit,
  onAnalyzeImage,
  onInspectHighlight,
}: PptxViewerProps) {
  const { locale } = useApp();
  const containerRef = useRef<HTMLDivElement | null>(null);
  const bottomSentinelRef = useRef<HTMLDivElement | null>(null);
  const [loadingImageKey, setLoadingImageKey] = useState<string | null>(null);
  const total = sections.length;
  const [step, setStep] = useState<{
    previous: NavigationRequest | null;
    request: NavigationRequest;
  } | null>(null);
  const { navLockUntilRef, range, setRange, flashUnit: flashSlide, flashHighlightId } = useSectionNavigation({
    containerRef, sections, documentId, initialUnit: currentUnit, batch: SLIDE_WINDOW, center: true,
    navigationRequest: step && step.previous === navigationRequest ? step.request : navigationRequest,
  });
  const jumpToSlide = (idx: number) => {
    const unitIndex = Math.max(1, Math.min(total, idx));
    onUnitChange(unitIndex);
    setStep({ previous: navigationRequest, request: { unitIndex, nonce: Date.now() } });
  };

  // Smooth auto-load next slides when approaching bottom
  useEffect(() => {
    const sentinel = bottomSentinelRef.current;
    const container = containerRef.current;
    if (!sentinel || !container || range[1] >= total) return;
    if (typeof IntersectionObserver === "undefined") return;

    const io = new IntersectionObserver(
      (entries) => {
        if (entries.some((e) => e.isIntersecting)) {
          setRange(([s, e]) =>
            e < total ? [s, Math.min(total, e + SLIDE_WINDOW)] : [s, e]
          );
        }
      },
      { root: container, rootMargin: "320px 0px" }
    );
    io.observe(sentinel);
    return () => io.disconnect();
  }, [range, total, setRange]);

  const highlightsBySlide = useMemo(() => {
    const map = new Map<number, HighlightItem[]>();
    for (const h of highlights) {
      const list = map.get(h.unitIndex);
      if (list) list.push(h);
      else map.set(h.unitIndex, [h]);
    }
    return map;
  }, [highlights]);

  const visibleSlides = useMemo(
    () => sections.slice(range[0], range[1]),
    [sections, range]
  );

  useScrollUnitTracker({
    containerRef,
    onUnitChange,
    currentUnit,
    lockUntilRef: navLockUntilRef,
    depsKey: `${range[0]}-${range[1]}`,
  });

  const resolvedActiveHighlightId =
    externalActiveHighlightId || flashHighlightId;

  return (
    <div className="flex h-full flex-col">
      <div
        className="flex items-center justify-between border-b px-3 py-1.5 text-xs shrink-0"
        style={{
          backgroundColor: "var(--bg-secondary)",
          borderColor: "var(--border-subtle)",
        }}
      >
        <span style={{ color: "var(--text-secondary)" }}>
          Slide {currentUnit} / {total}
        </span>
        <div className="flex items-center gap-1.5">
          <button
            type="button"
            disabled={currentUnit <= 1}
            onClick={() => jumpToSlide(currentUnit - 1)}
            className="rounded-md border p-1 cursor-pointer disabled:opacity-40"
            style={{
              backgroundColor: "var(--bg-elevated)",
              borderColor: "var(--border-subtle)",
            }}
          >
            <ChevronLeft className="h-3.5 w-3.5" />
          </button>
          <button
            type="button"
            disabled={currentUnit >= total}
            onClick={() => jumpToSlide(currentUnit + 1)}
            className="rounded-md border p-1 cursor-pointer disabled:opacity-40"
            style={{
              backgroundColor: "var(--bg-elevated)",
              borderColor: "var(--border-subtle)",
            }}
          >
            <ChevronRight className="h-3.5 w-3.5" />
          </button>
        </div>
      </div>

      <div
        ref={containerRef}
        className="flex-1 overflow-y-auto px-4 py-6 sm:px-8 space-y-6"
        style={{ backgroundColor: "var(--bg-secondary)" }}
      >
        {visibleSlides.map((sec) => (
          <PptxSlideCard
            key={sec.unitIndex}
            documentId={documentId}
            sec={sec}
            isCurrent={currentUnit === sec.unitIndex}
            isFlashed={flashSlide === sec.unitIndex}
            slideHighlights={highlightsBySlide.get(sec.unitIndex)}
            activeHighlightId={resolvedActiveHighlightId}
            searchQuery={searchQuery}
            activeSearchIndex={
              activeSearchTarget?.unitIndex === sec.unitIndex
                ? activeSearchTarget.occurrenceInUnit
                : -1
            }
            noteCount={noteCounts?.get(sec.unitIndex) || 0}
            locale={locale}
            loadingImageKey={loadingImageKey}
            onSelectUnit={onUnitChange}
            onQuickNoteForUnit={onQuickNoteForUnit}
            onAnalyzeImage={onAnalyzeImage}
            onSetLoadingImageKey={setLoadingImageKey}
            onInspectHighlight={onInspectHighlight}
          />
        ))}

        {range[1] < total && (
          <div ref={bottomSentinelRef} className="h-8" aria-hidden="true" />
        )}
      </div>
    </div>
  );
});
