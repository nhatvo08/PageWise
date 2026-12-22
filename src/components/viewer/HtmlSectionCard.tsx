"use client";

import React, { useLayoutEffect, useRef } from "react";
import { StickyNote } from "lucide-react";
import { applyUnitDomDecorations, unwrapManagedMarks } from "./dom-highlights";
import { HtmlRichContent } from "./HtmlRichContent";
import type { HighlightAnchorRect } from "./HighlightPopover";
import type { RenderedSection } from "@/lib/adapters/types";
import type { HighlightItem } from "./types";

interface HtmlSectionCardProps {
  section: RenderedSection;
  documentId?: string;
  documentTitle?: string;
  sectionHighlights?: HighlightItem[];
  activeHighlightId?: string | null;
  searchQuery?: string;
  activeSearchIndex?: number;
  noteCount: number;
  isFlashed: boolean;
  onQuickNote?: (unitIndex: number) => void;
  onInspectHighlight?: (item: HighlightItem, rect: HighlightAnchorRect) => void;
  onNavigateUnit?: (unitIndex: number) => void;
  onAskTutor?: (
    prompt: string,
    unitIndex: number,
    overrideScope?: "unit" | "book"
  ) => void;
  onCreateFlashcard?: (front: string, back: string, unitIndex: number) => void;
}

export const HtmlSectionCard = React.memo(function HtmlSectionCard({
  section,
  documentId,
  documentTitle,
  sectionHighlights,
  activeHighlightId,
  searchQuery = "",
  activeSearchIndex = -1,
  noteCount,
  isFlashed,
  onQuickNote,
  onInspectHighlight,
  onNavigateUnit,
  onAskTutor,
  onCreateFlashcard,
}: HtmlSectionCardProps) {
  const contentRef = useRef<HTMLDivElement | null>(null);

  useLayoutEffect(() => {
    const container = contentRef.current;
    if (!container) return;
    applyUnitDomDecorations(container, {
      highlights: sectionHighlights,
      activeHighlightId,
      searchQuery,
      activeSearchIndexInUnit: activeSearchIndex,
    });
    return () => {
      unwrapManagedMarks(container);
    };
  }, [
    section.content,
    sectionHighlights,
    activeHighlightId,
    searchQuery,
    activeSearchIndex,
  ]);

  const handleContentClick = (e: React.MouseEvent<HTMLDivElement>) => {
    const sel = window.getSelection();
    const hasSelection = Boolean(
      sel && !sel.isCollapsed && sel.toString().trim()
    );

    const anchor = (e.target as HTMLElement | null)?.closest<HTMLAnchorElement>(
      "a[href]"
    );
    if (anchor) {
      e.preventDefault();
      if (hasSelection) return;
      const rawHref = (anchor.getAttribute("href") || "").trim();
      if (!rawHref) return;

      if (/^(https?:|mailto:)/i.test(rawHref)) {
        window.open(rawHref, "_blank", "noopener,noreferrer");
        return;
      }

      if (rawHref.startsWith("#") || rawHref.includes("#")) {
        const hashPart = rawHref.slice(rawHref.indexOf("#") + 1);
        if (hashPart) {
          let decodedId = hashPart;
          try {
            decodedId = decodeURIComponent(hashPart);
          } catch {
            // keep raw hashPart
          }
          const targetEl =
            document.getElementById(decodedId) ||
            document.getElementById(hashPart);
          if (targetEl) {
            targetEl.scrollIntoView({ behavior: "smooth", block: "start" });
          }
        }
      }
      return;
    }

    if (!onInspectHighlight || !sectionHighlights?.length) return;
    if (hasSelection) return;
    const target = (e.target as HTMLElement | null)?.closest<HTMLElement>(
      "mark[data-hl-id]"
    );
    if (!target) return;
    const hlId = target.getAttribute("data-hl-id");
    const found = sectionHighlights.find((h) => h.id === hlId);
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
      <div ref={contentRef} onClick={handleContentClick}>
        <HtmlRichContent
          html={section.content}
          documentId={documentId}
          documentTitle={section.heading || documentTitle}
          unitIndex={section.unitIndex}
          onNavigateUnit={onNavigateUnit}
          onAskTutor={onAskTutor}
          onCreateFlashcard={onCreateFlashcard}
        />
      </div>
    </section>
  );
});
