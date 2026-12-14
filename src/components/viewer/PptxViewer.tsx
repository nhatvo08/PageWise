"use client";

import React, { useEffect, useMemo, useRef, useState } from "react";
import { StickyNote, ChevronLeft, ChevronRight } from "lucide-react";
import { safeJsonParse } from "@/lib/utils";
import { useScrollUnitTracker } from "./useScrollUnitTracker";
import type { RenderedSection } from "@/lib/adapters/types";
import type { HighlightItem, NavigationRequest } from "./types";

interface PptxViewerProps {
  sections: RenderedSection[];
  currentUnit: number;
  highlights: HighlightItem[];
  noteCounts?: Map<number, number>;
  navigationRequest: NavigationRequest | null;
  onUnitChange: (unitIndex: number) => void;
  onQuickNoteForUnit?: (unitIndex: number) => void;
}

interface SlideData {
  title: string;
  bullets: string[];
}

const SLIDE_WINDOW = 10;

export const PptxViewer = React.memo(function PptxViewer({
  sections,
  currentUnit,
  highlights,
  noteCounts,
  navigationRequest,
  onUnitChange,
  onQuickNoteForUnit,
}: PptxViewerProps) {
  const containerRef = useRef<HTMLDivElement | null>(null);
  const navLockUntilRef = useRef<number>(0);
  const [flashSlide, setFlashSlide] = useState<number | null>(null);
  const total = sections.length;

  const [range, setRange] = useState<[number, number]>(() => {
    const start = Math.max(0, currentUnit - 2);
    return [start, Math.min(total, start + SLIDE_WINDOW)];
  });

  const jumpToSlide = (idx: number) => {
    const clamped = Math.max(1, Math.min(total, idx));
    navLockUntilRef.current = Date.now() + 700;
    onUnitChange(clamped);
    setRange((prev) => {
      const zeroIdx = clamped - 1;
      if (zeroIdx >= prev[0] && zeroIdx < prev[1]) return prev;
      const start = Math.max(0, zeroIdx - 1);
      return [start, Math.min(total, start + SLIDE_WINDOW)];
    });
    setFlashSlide(clamped);
    setTimeout(() => setFlashSlide(null), 1400);
    requestAnimationFrame(() => {
      requestAnimationFrame(() => {
        const el = containerRef.current?.querySelector(
          `[data-unit-index="${clamped}"]`
        );
        el?.scrollIntoView({ behavior: "smooth", block: "center" });
      });
    });
  };

  useEffect(() => {
    if (navigationRequest) {
      jumpToSlide(navigationRequest.unitIndex);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [navigationRequest]);

  const highlightCounts = useMemo(() => {
    const map = new Map<number, number>();
    for (const h of highlights) {
      map.set(h.unitIndex, (map.get(h.unitIndex) || 0) + 1);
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
    lockUntilRef: navLockUntilRef,
    depsKey: `${range[0]}-${range[1]}`,
  });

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
        {visibleSlides.map((sec) => {
          const slide = safeJsonParse<SlideData>(sec.content, {
            title: sec.heading,
            bullets: [],
          });
          const hlCount = highlightCounts.get(sec.unitIndex) || 0;

          return (
            <div
              key={sec.unitIndex}
              data-unit-index={sec.unitIndex}
              data-unit-label={sec.unitLabel}
              onClick={() => onUnitChange(sec.unitIndex)}
              className="mx-auto max-w-3xl rounded-2xl border overflow-hidden shadow-xs transition-all"
              style={{
                contentVisibility: "auto",
                containIntrinsicSize: "auto 320px",
                backgroundColor: "var(--bg-elevated)",
                borderColor:
                  flashSlide === sec.unitIndex || currentUnit === sec.unitIndex
                    ? "var(--accent)"
                    : "var(--border-subtle)",
                boxShadow:
                  flashSlide === sec.unitIndex
                    ? "0 0 0 2px var(--accent)"
                    : undefined,
              }}
            >
              <div className="p-6 sm:p-8 min-h-[260px] flex flex-col justify-between">
                <div>
                  <div className="mb-3 flex items-center justify-between text-[11px] font-mono select-none">
                    <span
                      className="rounded-md px-2 py-0.5 font-semibold"
                      style={{
                        backgroundColor: "var(--accent-soft)",
                        color: "var(--accent)",
                      }}
                    >
                      {sec.unitLabel}
                    </span>
                    <div className="flex items-center gap-2">
                      {(noteCounts?.get(sec.unitIndex) || 0) > 0 && (
                        <span
                          className="inline-flex items-center gap-0.5 font-medium"
                          style={{ color: "var(--accent)" }}
                        >
                          <StickyNote className="h-3 w-3" />
                          <span>{noteCounts?.get(sec.unitIndex)}</span>
                        </span>
                      )}
                      {hlCount > 0 && (
                        <span style={{ color: "var(--accent)" }}>
                          {hlCount} hl
                        </span>
                      )}
                      {onQuickNoteForUnit && (
                        <button
                          type="button"
                          onClick={(e) => {
                            e.stopPropagation();
                            onQuickNoteForUnit(sec.unitIndex);
                          }}
                          className="inline-flex items-center gap-1 rounded-md border px-1.5 py-0.5 text-[10px] font-sans font-medium cursor-pointer hover:border-[var(--accent)] hover:text-[var(--accent)]"
                          style={{
                            backgroundColor: "var(--bg-primary)",
                            borderColor: "var(--border-subtle)",
                            color: "var(--text-secondary)",
                          }}
                        >
                          <StickyNote className="h-2.5 w-2.5" />
                          <span>+ Ghi chú</span>
                        </button>
                      )}
                    </div>
                  </div>

                  <h2 className="text-xl sm:text-2xl font-bold tracking-tight mb-4">
                    {slide.title}
                  </h2>

                  {slide.bullets.length > 0 && (
                    <ul className="space-y-2.5 text-[15px] leading-relaxed list-disc pl-5">
                      {slide.bullets.map((line, i) => (
                        <li key={i}>{line}</li>
                      ))}
                    </ul>
                  )}
                </div>
              </div>

              {sec.notes && (
                <div
                  className="border-t px-6 py-3.5 text-xs space-y-1"
                  style={{
                    backgroundColor: "var(--bg-primary)",
                    borderColor: "var(--border-subtle)",
                    color: "var(--text-secondary)",
                  }}
                >
                  <div className="flex items-center gap-1.5 font-semibold">
                    <StickyNote className="h-3.5 w-3.5" />
                    <span>Speaker Notes</span>
                  </div>
                  <p className="whitespace-pre-wrap leading-relaxed">
                    {sec.notes}
                  </p>
                </div>
              )}
            </div>
          );
        })}
      </div>
    </div>
  );
});
