"use client";

import React from "react";
import type { HighlightAnchorRect } from "./HighlightPopover";
import type { HighlightColor, HighlightItem, NormalizedRect } from "./types";

const HIGHLIGHT_FILL: Record<HighlightColor, string> = {
  yellow: "rgba(250, 204, 21, 0.34)",
  green: "rgba(74, 222, 128, 0.32)",
  blue: "rgba(96, 165, 250, 0.32)",
  pink: "rgba(244, 114, 182, 0.32)",
  purple: "rgba(192, 132, 252, 0.32)",
};

const HIGHLIGHT_BORDER: Record<HighlightColor, string> = {
  yellow: "rgba(202, 138, 4, 0.85)",
  green: "rgba(22, 163, 74, 0.85)",
  blue: "rgba(37, 99, 235, 0.85)",
  pink: "rgba(219, 39, 119, 0.85)",
  purple: "rgba(147, 51, 234, 0.85)",
};

export interface ResolvedPdfHighlight {
  item: HighlightItem;
  kind: "text" | "area";
  rects: NormalizedRect[];
}

export interface SearchMatchRect extends NormalizedRect {
  matchIndex: number;
}

interface PdfHighlightLayerProps {
  highlights: ResolvedPdfHighlight[];
  activeHighlightId?: string | null;
  passageFlashRects?: NormalizedRect[];
  passageFlashNonce?: number | null;
  searchMatchRects?: SearchMatchRect[];
  activeSearchMatchIndex?: number;
  onInspectHighlight?: (item: HighlightItem, rect: HighlightAnchorRect) => void;
}

export const PdfHighlightLayer = React.memo(function PdfHighlightLayer({
  highlights,
  activeHighlightId,
  passageFlashRects = [],
  passageFlashNonce,
  searchMatchRects = [],
  activeSearchMatchIndex = -1,
  onInspectHighlight,
}: PdfHighlightLayerProps) {
  return (
    <div
      className="pointer-events-none absolute inset-0 z-10 overflow-hidden"
      aria-hidden="true"
    >
      {/* Persistent Text & Area Highlights */}
      {highlights.map(({ item, kind, rects }) => {
        const fill = HIGHLIGHT_FILL[item.color] || HIGHLIGHT_FILL.yellow;
        const border = HIGHLIGHT_BORDER[item.color] || HIGHLIGHT_BORDER.yellow;
        const isActive = activeHighlightId === item.id;
        const hasNote = item.note.trim().length > 0;

        return (
          <React.Fragment key={item.id}>
            {rects.map((r, idx) => (
              <div
                key={`${item.id}-${idx}`}
                data-highlight-id={item.id}
                onClick={
                  onInspectHighlight
                    ? (e) => {
                        const sel = window.getSelection();
                        if (sel && !sel.isCollapsed && sel.toString().trim()) {
                          return;
                        }
                        e.stopPropagation();
                        const box = e.currentTarget.getBoundingClientRect();
                        onInspectHighlight(item, {
                          top: box.top,
                          left: box.left,
                          width: box.width,
                          height: box.height,
                        });
                      }
                    : undefined
                }
                title={
                  item.note
                    ? `${item.selectedText.slice(0, 80)} — ${item.note.slice(0, 120)}`
                    : item.selectedText.slice(0, 120)
                }
                className={`absolute rounded-[2px] transition-shadow ${
                  onInspectHighlight ? "pointer-events-auto cursor-pointer" : ""
                }`}
                style={{
                  left: `${r.x * 100}%`,
                  top: `${r.y * 100}%`,
                  width: `${r.w * 100}%`,
                  height: `${r.h * 100}%`,
                  backgroundColor: kind === "area" ? fill.replace("0.3", "0.18") : fill,
                  border:
                    kind === "area"
                      ? `2px solid ${border}`
                      : isActive
                        ? `1.5px solid ${border}`
                        : undefined,
                  borderBottom:
                    hasNote && kind !== "area" && !isActive
                      ? `2px dotted ${border}`
                      : undefined,
                  boxShadow: isActive ? `0 0 0 2px ${border}` : undefined,
                  mixBlendMode: "multiply",
                }}
              />
            ))}
          </React.Fragment>
        );
      })}

      {/* In-PDF Search Match Highlights */}
      {searchMatchRects.map((r, idx) => {
        const isCurrent = r.matchIndex === activeSearchMatchIndex;
        return (
          <div
            key={`search-${idx}`}
            data-search-active={isCurrent ? "true" : undefined}
            className="absolute rounded-[2px]"
            style={{
              left: `${r.x * 100}%`,
              top: `${r.y * 100}%`,
              width: `${r.w * 100}%`,
              height: `${r.h * 100}%`,
              backgroundColor: isCurrent
                ? "rgba(249, 115, 22, 0.45)"
                : "rgba(251, 191, 36, 0.34)",
              outline: isCurrent ? "2px solid rgba(234, 88, 12, 0.9)" : undefined,
              mixBlendMode: "multiply",
            }}
          />
        );
      })}

      {/* Citation Passage Jump Flash Overlay */}
      {passageFlashRects.map((r, idx) => (
        <div
          key={`passage-${passageFlashNonce ?? "static"}-${idx}`}
          data-citation-flash="true"
          className="absolute rounded-[3px] animate-pulse"
          style={{
            left: `${Math.max(0, r.x * 100 - 0.3)}%`,
            top: `${Math.max(0, r.y * 100 - 0.2)}%`,
            width: `${Math.min(100, r.w * 100 + 0.6)}%`,
            height: `${Math.min(100, r.h * 100 + 0.4)}%`,
            backgroundColor: "rgba(37, 99, 235, 0.24)",
            outline: "2px solid var(--accent)",
          }}
        />
      ))}
    </div>
  );
});
