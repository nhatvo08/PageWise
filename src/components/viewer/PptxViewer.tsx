"use client";

import React, {
  useEffect,
  useLayoutEffect,
  useMemo,
  useRef,
  useState,
} from "react";
import {
  StickyNote,
  ChevronLeft,
  ChevronRight,
  Sparkles,
  Loader2,
} from "lucide-react";
import { useApp } from "@/components/providers/AppProvider";
import type { VisionCaptureRequest } from "@/features/vision";
import { safeJsonParse } from "@/lib/utils";
import { useScrollUnitTracker } from "./useScrollUnitTracker";
import {
  applyUnitDomDecorations,
  unwrapManagedMarks,
} from "./dom-highlights";
import type { ActiveExactMatch } from "./DocumentFindBar";
import type { HighlightAnchorRect } from "./HighlightPopover";
import type { RenderedSection } from "@/lib/adapters/types";
import type { HighlightItem, NavigationRequest } from "./types";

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

interface SlideData {
  title: string;
  bullets: string[];
  images?: Array<{ file: string; alt?: string }>;
}

const SLIDE_WINDOW = 10;

async function fetchMediaAsDataUrl(url: string): Promise<string> {
  const res = await fetch(url);
  if (!res.ok) throw new Error(`HTTP ${res.status}`);
  const blob = await res.blob();
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onloadend = () => {
      if (typeof reader.result === "string") resolve(reader.result);
      else reject(new Error("Failed to read image"));
    };
    reader.onerror = () => reject(new Error("Failed to read image"));
    reader.readAsDataURL(blob);
  });
}

const PptxSlideTextBody = React.memo(function PptxSlideTextBody({
  title,
  bullets,
}: {
  title: string;
  bullets: string[];
}) {
  return (
    <>
      <h2 className="text-xl sm:text-2xl font-bold tracking-tight mb-4">
        {title}
      </h2>
      {bullets.length > 0 && (
        <ul className="space-y-2.5 text-[15px] leading-relaxed list-disc pl-5">
          {bullets.map((line, i) => (
            <li key={i}>{line}</li>
          ))}
        </ul>
      )}
    </>
  );
});

const PptxSpeakerNotesBody = React.memo(function PptxSpeakerNotesBody({
  notes,
}: {
  notes: string;
}) {
  return <p className="whitespace-pre-wrap leading-relaxed">{notes}</p>;
});

const PptxSlideCard = React.memo(function PptxSlideCard({
  documentId,
  sec,
  isCurrent,
  isFlashed,
  slideHighlights,
  activeHighlightId,
  searchQuery = "",
  activeSearchIndex = -1,
  noteCount,
  locale,
  loadingImageKey,
  onSelectUnit,
  onQuickNoteForUnit,
  onAnalyzeImage,
  onSetLoadingImageKey,
  onInspectHighlight,
}: {
  documentId: string;
  sec: RenderedSection;
  isCurrent: boolean;
  isFlashed: boolean;
  slideHighlights?: HighlightItem[];
  activeHighlightId?: string | null;
  searchQuery?: string;
  activeSearchIndex?: number;
  noteCount: number;
  locale: "vi" | "en";
  loadingImageKey: string | null;
  onSelectUnit: (unitIndex: number) => void;
  onQuickNoteForUnit?: (unitIndex: number) => void;
  onAnalyzeImage?: (capture: VisionCaptureRequest) => void;
  onSetLoadingImageKey: (key: string | null) => void;
  onInspectHighlight?: (item: HighlightItem, rect: HighlightAnchorRect) => void;
}) {
  const textWrapRef = useRef<HTMLDivElement | null>(null);
  const slide = useMemo(
    () =>
      safeJsonParse<SlideData>(sec.content, {
        title: sec.heading,
        bullets: [],
      }),
    [sec.content, sec.heading]
  );

  useLayoutEffect(() => {
    const el = textWrapRef.current;
    if (!el) return;
    const { activeSearchEl } = applyUnitDomDecorations(el, {
      highlights: slideHighlights,
      activeHighlightId,
      searchQuery,
      activeSearchIndexInUnit: activeSearchIndex,
    });
    if (activeSearchEl) {
      activeSearchEl.scrollIntoView({ behavior: "smooth", block: "center" });
    }
    return () => {
      unwrapManagedMarks(el);
    };
  }, [
    sec.content,
    sec.notes,
    slideHighlights,
    activeHighlightId,
    searchQuery,
    activeSearchIndex,
  ]);

  const handleTextClick = (e: React.MouseEvent<HTMLDivElement>) => {
    if (!onInspectHighlight || !slideHighlights?.length) return;
    const sel = window.getSelection();
    if (sel && !sel.isCollapsed && sel.toString().trim()) return;
    const target = (e.target as HTMLElement | null)?.closest<HTMLElement>(
      "mark[data-hl-id]"
    );
    if (!target) return;
    const hlId = target.getAttribute("data-hl-id");
    const found = slideHighlights.find((h) => h.id === hlId);
    if (!found) return;
    e.stopPropagation();
    const box = target.getBoundingClientRect();
    onInspectHighlight(found, {
      top: box.top,
      left: box.left,
      width: box.width,
      height: box.height,
    });
  };

  const hlCount = slideHighlights?.length || 0;

  return (
    <div
      data-unit-index={sec.unitIndex}
      data-unit-label={sec.unitLabel}
      onClick={() => onSelectUnit(sec.unitIndex)}
      className="mx-auto max-w-3xl rounded-2xl border overflow-hidden shadow-xs transition-all"
      style={{
        contentVisibility: "auto",
        containIntrinsicSize: "auto 320px",
        backgroundColor: "var(--bg-elevated)",
        borderColor:
          isFlashed || isCurrent ? "var(--accent)" : "var(--border-subtle)",
        boxShadow: isFlashed ? "0 0 0 2px var(--accent)" : undefined,
      }}
    >
      <div ref={textWrapRef} onClick={handleTextClick}>
        <div className="p-6 sm:p-8 min-h-[260px] flex flex-col justify-between">
          <div>
            <div
              data-pw-no-decorate="true"
              className="mb-3 flex items-center justify-between text-[11px] font-mono select-none"
            >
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
                {noteCount > 0 && (
                  <span
                    className="inline-flex items-center gap-0.5 font-medium"
                    style={{ color: "var(--accent)" }}
                  >
                    <StickyNote className="h-3 w-3" />
                    <span>{noteCount}</span>
                  </span>
                )}
                {hlCount > 0 && (
                  <span style={{ color: "var(--accent)" }}>{hlCount} hl</span>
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

            <PptxSlideTextBody title={slide.title} bullets={slide.bullets} />

            {Array.isArray(slide.images) && slide.images.length > 0 && (
              <div
                data-pw-no-decorate="true"
                className={`mt-4 grid gap-3 ${
                  slide.images.length === 1
                    ? "grid-cols-1"
                    : "grid-cols-1 sm:grid-cols-2"
                }`}
              >
                {slide.images.map((img) => {
                  const mediaUrl = `/api/documents/${documentId}/media/${encodeURIComponent(img.file)}`;
                  const imgKey = `${sec.unitIndex}:${img.file}`;
                  const busy = loadingImageKey === imgKey;
                  return (
                    <div
                      key={img.file}
                      className="group relative rounded-xl border overflow-hidden"
                      style={{
                        backgroundColor: "var(--bg-primary)",
                        borderColor: "var(--border-subtle)",
                      }}
                    >
                      {/* eslint-disable-next-line @next/next/no-img-element */}
                      <img
                        src={mediaUrl}
                        alt={img.alt || sec.unitLabel}
                        loading="lazy"
                        className="max-h-72 w-full object-contain"
                      />
                      {onAnalyzeImage && (
                        <button
                          type="button"
                          disabled={busy}
                          onClick={async (e) => {
                            e.stopPropagation();
                            onSetLoadingImageKey(imgKey);
                            try {
                              const dataUrl = await fetchMediaAsDataUrl(mediaUrl);
                              onAnalyzeImage({
                                imageDataUrl: dataUrl,
                                unitIndex: sec.unitIndex,
                                unitLabel: sec.unitLabel,
                              });
                            } catch {
                              // ignore fetch error
                            } finally {
                              onSetLoadingImageKey(null);
                            }
                          }}
                          className="absolute bottom-2 right-2 inline-flex items-center gap-1 rounded-lg px-2.5 py-1 text-[11px] font-semibold shadow-sm cursor-pointer transition-opacity hover:opacity-95 disabled:opacity-60"
                          style={{
                            backgroundColor: "var(--accent)",
                            color: "var(--accent-foreground)",
                          }}
                        >
                          {busy ? (
                            <Loader2 className="h-3 w-3 animate-spin" />
                          ) : (
                            <Sparkles className="h-3 w-3" />
                          )}
                          <span>
                            {locale === "vi"
                              ? "Phân tích hình với AI"
                              : "Analyze with AI"}
                          </span>
                        </button>
                      )}
                    </div>
                  );
                })}
              </div>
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
            <div
              data-pw-no-decorate="true"
              className="flex items-center gap-1.5 font-semibold"
            >
              <StickyNote className="h-3.5 w-3.5" />
              <span>Speaker Notes</span>
            </div>
            <PptxSpeakerNotesBody notes={sec.notes} />
          </div>
        )}
      </div>
    </div>
  );
});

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
  const navLockUntilRef = useRef<number>(0);
  const [flashSlide, setFlashSlide] = useState<number | null>(null);
  const [flashHighlightId, setFlashHighlightId] = useState<string | null>(null);
  const [loadingImageKey, setLoadingImageKey] = useState<string | null>(null);
  const total = sections.length;

  const [range, setRange] = useState<[number, number]>(() => {
    const start = Math.max(0, currentUnit - 2);
    return [start, Math.min(total, start + SLIDE_WINDOW)];
  });

  // One-time initial scroll per document when resuming past slide 1
  const didInitialScrollRef = useRef<string | null>(null);
  useEffect(() => {
    if (didInitialScrollRef.current === documentId) return;
    didInitialScrollRef.current = documentId;
    if (currentUnit <= 1) return;

    navLockUntilRef.current = Date.now() + 700;
    let raf1 = 0;
    let raf2 = 0;
    raf1 = requestAnimationFrame(() => {
      raf2 = requestAnimationFrame(() => {
        const el = containerRef.current?.querySelector<HTMLElement>(
          `[data-unit-index="${currentUnit}"]`
        );
        el?.scrollIntoView({ behavior: "auto", block: "start" });
      });
    });
    return () => {
      if (raf1) cancelAnimationFrame(raf1);
      if (raf2) cancelAnimationFrame(raf2);
    };
  }, [documentId, currentUnit]);

  const jumpToSlide = (
    idx: number,
    opts?: { highlightId?: string; matchOccurrenceIndex?: number }
  ) => {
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
    if (opts?.highlightId) {
      setFlashHighlightId(opts.highlightId);
      setTimeout(() => setFlashHighlightId(null), 2600);
    }
    requestAnimationFrame(() => {
      requestAnimationFrame(() => {
        const el = containerRef.current?.querySelector<HTMLElement>(
          `[data-unit-index="${clamped}"]`
        );
        if (!el) return;
        if (opts?.matchOccurrenceIndex !== undefined) {
          const matchEl = el.querySelector<HTMLElement>(
            'mark[data-search-active="true"]'
          );
          if (matchEl) {
            matchEl.scrollIntoView({ behavior: "smooth", block: "center" });
            return;
          }
        }
        el.scrollIntoView({ behavior: "smooth", block: "center" });
      });
    });
  };

  useEffect(() => {
    if (navigationRequest) {
      jumpToSlide(navigationRequest.unitIndex, {
        highlightId: navigationRequest.highlightId,
        matchOccurrenceIndex: navigationRequest.matchOccurrenceIndex,
      });
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [navigationRequest]);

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
  }, [range, total]);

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
