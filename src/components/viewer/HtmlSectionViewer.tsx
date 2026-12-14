"use client";

import React, {
  useEffect,
  useLayoutEffect,
  useMemo,
  useRef,
  useState,
  useCallback,
} from "react";
import { ExternalLink, ChevronUp, ChevronDown, StickyNote } from "lucide-react";
import { useApp } from "@/components/providers/AppProvider";
import { useScrollUnitTracker } from "./useScrollUnitTracker";
import type { RenderedSection } from "@/lib/adapters/types";
import type { HighlightItem, NavigationRequest } from "./types";

const WINDOW_BATCH = 8;

function escapeRegExp(str: string): string {
  return str.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
}

function applyHighlightsToHtml(
  html: string,
  unitHighlights: HighlightItem[] | undefined
): string {
  if (!unitHighlights || unitHighlights.length === 0) return html;
  let result = html;
  for (const hl of unitHighlights) {
    const snippet = hl.selectedText.trim();
    if (snippet.length < 4 || snippet.length > 400) continue;
    const pattern = new RegExp(`(?![^<]*>)${escapeRegExp(snippet)}`, "i");
    result = result.replace(
      pattern,
      (match) => `<mark class="pw-hl-${hl.color}" data-hl-id="${hl.id}">${match}</mark>`
    );
  }
  return result;
}

interface HtmlSectionCardProps {
  section: RenderedSection;
  sectionHighlights?: HighlightItem[];
  noteCount: number;
  isFlashed: boolean;
  onQuickNote?: (unitIndex: number) => void;
}

const HtmlSectionCard = React.memo(function HtmlSectionCard({
  section,
  sectionHighlights,
  noteCount,
  isFlashed,
  onQuickNote,
}: HtmlSectionCardProps) {
  const htmlWithHighlights = useMemo(
    () => applyHighlightsToHtml(section.content, sectionHighlights),
    [section.content, sectionHighlights]
  );

  const hlCount = sectionHighlights?.length || 0;

  return (
    <section
      data-unit-index={section.unitIndex}
      data-unit-label={section.unitLabel}
      className="group mb-8 rounded-xl p-2 -mx-2 transition-shadow"
      style={{
        contentVisibility: "auto",
        containIntrinsicSize: "auto 320px",
        boxShadow: isFlashed ? "0 0 0 2px var(--accent)" : undefined,
        backgroundColor: isFlashed ? "var(--accent-soft)" : undefined,
      }}
    >
      <div
        className="mb-2 flex items-center justify-between gap-2 border-b pb-1.5 text-[11px] font-sans select-none"
        style={{
          color: "var(--text-muted)",
          borderColor: "var(--border-subtle)",
        }}
      >
        <div className="flex items-center gap-1.5 min-w-0">
          <span
            className="rounded px-1.5 py-0.5 font-semibold shrink-0"
            style={{
              backgroundColor: "var(--bg-secondary)",
              color: "var(--text-secondary)",
            }}
          >
            {section.unitLabel}
          </span>
          {section.heading &&
            section.heading.toLowerCase() !== section.unitLabel.toLowerCase() && (
              <span className="truncate font-medium">{section.heading}</span>
            )}
        </div>

        <div className="flex items-center gap-2 shrink-0">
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
          {onQuickNote && (
            <button
              type="button"
              onClick={() => onQuickNote(section.unitIndex)}
              className="inline-flex items-center gap-1 rounded-md border px-1.5 py-0.5 text-[10px] font-medium opacity-70 group-hover:opacity-100 cursor-pointer transition-opacity hover:border-[var(--accent)] hover:text-[var(--accent)]"
              style={{
                backgroundColor: "var(--bg-elevated)",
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
      <div dangerouslySetInnerHTML={{ __html: htmlWithHighlights }} />
    </section>
  );
});

interface HtmlSectionViewerProps {
  sections: RenderedSection[];
  initialUnit?: number;
  sourceUrl?: string | null;
  highlights: HighlightItem[];
  noteCounts?: Map<number, number>;
  navigationRequest: NavigationRequest | null;
  onUnitChange: (unitIndex: number) => void;
  onQuickNoteForUnit?: (unitIndex: number) => void;
}

type PendingScrollAnchor =
  | { kind: "preserve-top"; scrollTop: number }
  | { kind: "anchor-unit"; unitIndex: number; offsetTop: number };

export const HtmlSectionViewer = React.memo(function HtmlSectionViewer({
  sections,
  initialUnit = 1,
  sourceUrl,
  highlights,
  noteCounts,
  navigationRequest,
  onUnitChange,
  onQuickNoteForUnit,
}: HtmlSectionViewerProps) {
  const { typography } = useApp();
  const containerRef = useRef<HTMLDivElement | null>(null);
  const pendingScrollRef = useRef<PendingScrollAnchor | null>(null);
  const navLockUntilRef = useRef<number>(0);
  const [flashUnit, setFlashUnit] = useState<number | null>(null);
  const total = sections.length;

  const clampStart = useCallback(
    (unit: number) => Math.max(0, Math.min(Math.max(0, total - 1), unit - 1)),
    [total]
  );

  const [range, setRange] = useState<[number, number]>(() => {
    const start = Math.max(0, clampStart(initialUnit) - 1);
    const end = Math.min(total, start + WINDOW_BATCH);
    return [start, end];
  });

  useEffect(() => {
    if (!navigationRequest) return;
    const targetIdx = sections.findIndex(
      (s) => s.unitIndex === navigationRequest.unitIndex
    );
    if (targetIdx === -1) return;

    pendingScrollRef.current = null;
    navLockUntilRef.current = Date.now() + 700;
    setRange((prev) => {
      if (targetIdx >= prev[0] && targetIdx < prev[1]) return prev;
      const start = Math.max(0, targetIdx - 1);
      const end = Math.min(total, start + WINDOW_BATCH);
      return [start, end];
    });

    requestAnimationFrame(() => {
      requestAnimationFrame(() => {
        const el = containerRef.current?.querySelector(
          `[data-unit-index="${navigationRequest.unitIndex}"]`
        );
        if (el) {
          el.scrollIntoView({ behavior: "smooth", block: "start" });
          setFlashUnit(navigationRequest.unitIndex);
          setTimeout(() => setFlashUnit(null), 1400);
        }
      });
    });
  }, [navigationRequest, sections, total]);

  const visibleSections = useMemo(
    () => sections.slice(range[0], range[1]),
    [sections, range]
  );

  useScrollUnitTracker({
    containerRef,
    onUnitChange,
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
    setRange(([s, e]) => [Math.max(0, s - WINDOW_BATCH), e]);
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
    setRange(([s, e]) => [s, Math.min(total, e + WINDOW_BATCH)]);
  };

  const fontClass =
    typography.fontFamily === "serif"
      ? "font-serif"
      : typography.fontFamily === "mono"
        ? "font-mono"
        : "font-sans";

  return (
    <div ref={containerRef} className="h-full overflow-y-auto px-6 py-8 sm:px-10">
      <div
        className={`mx-auto max-w-3xl reader-prose ${fontClass}`}
        style={{
          fontSize: `${typography.fontSize}px`,
          lineHeight: typography.lineHeight,
        }}
      >
        {sourceUrl && (
          <a
            href={sourceUrl}
            target="_blank"
            rel="noopener noreferrer"
            className="mb-6 inline-flex items-center gap-1.5 rounded-lg border px-3 py-1.5 text-xs font-sans no-underline"
            style={{
              backgroundColor: "var(--bg-secondary)",
              borderColor: "var(--border-subtle)",
              color: "var(--text-secondary)",
            }}
          >
            <ExternalLink className="h-3.5 w-3.5" />
            <span className="truncate max-w-md">{sourceUrl}</span>
          </a>
        )}

        {range[0] > 0 && (
          <div
            className="mb-6 flex justify-center font-sans"
            style={{ overflowAnchor: "none" }}
          >
            <button
              type="button"
              onClick={loadPrevious}
              className="inline-flex items-center gap-1.5 rounded-xl border px-4 py-2 text-xs font-medium cursor-pointer"
              style={{
                backgroundColor: "var(--bg-elevated)",
                borderColor: "var(--border-strong)",
              }}
            >
              <ChevronUp className="h-3.5 w-3.5" />
              <span>Tải phần trước</span>
            </button>
          </div>
        )}

        {visibleSections.map((sec) => (
          <HtmlSectionCard
            key={sec.unitIndex}
            section={sec}
            sectionHighlights={highlightsByUnit.get(sec.unitIndex)}
            noteCount={noteCounts?.get(sec.unitIndex) || 0}
            isFlashed={flashUnit === sec.unitIndex}
            onQuickNote={onQuickNoteForUnit}
          />
        ))}

        {range[1] < total && (
          <div
            className="mt-6 mb-8 flex justify-center font-sans"
            style={{ overflowAnchor: "none" }}
          >
            <button
              type="button"
              onClick={loadNext}
              className="inline-flex items-center gap-1.5 rounded-xl px-5 py-2.5 text-xs font-semibold cursor-pointer"
              style={{
                backgroundColor: "var(--accent)",
                color: "var(--accent-foreground)",
              }}
            >
              <span>
                Đọc tiếp ({range[1] + 1}–{Math.min(total, range[1] + WINDOW_BATCH)} / {total})
              </span>
              <ChevronDown className="h-3.5 w-3.5" />
            </button>
          </div>
        )}
      </div>
    </div>
  );
});
