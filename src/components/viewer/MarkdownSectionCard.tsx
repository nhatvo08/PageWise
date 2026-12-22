"use client";

import React, { useLayoutEffect, useMemo, useRef } from "react";
import ReactMarkdown from "react-markdown";
import { StickyNote } from "lucide-react";
import { useApp } from "@/components/providers/AppProvider";
import { parseTimestampToSeconds } from "@/lib/adapters/subtitles";
import { CodeBlock } from "./CodeBlock";
import { splitPlainTextDiagramBlocks } from "./mermaid-format-helpers";
import type { ReaderDiagramCallbacks } from "./HtmlRichContent";
import {
  applyUnitDomDecorations,
  unwrapManagedMarks,
} from "./dom-highlights";
import type { HighlightAnchorRect } from "./HighlightPopover";
import type { RenderedSection } from "@/lib/adapters/types";
import type { HighlightItem } from "./types";
import {
  createMarkdownComponents,
  LazyMermaidBlock,
  REHYPE_PLUGINS,
  REMARK_PLUGINS,
} from "./markdown-components";

const MarkdownSectionBody = React.memo(function MarkdownSectionBody({
  content,
  isPlainText,
  documentId,
  documentTitle,
  unitIndex,
  onNavigateUnit,
  onAskTutor,
  onCreateFlashcard,
}: {
  content: string;
  isPlainText: boolean;
} & ReaderDiagramCallbacks) {
  const components = useMemo(
    () =>
      createMarkdownComponents({
        documentId,
        documentTitle,
        unitIndex,
        onNavigateUnit,
        onAskTutor,
        onCreateFlashcard,
      }),
    [
      documentId,
      documentTitle,
      unitIndex,
      onNavigateUnit,
      onAskTutor,
      onCreateFlashcard,
    ]
  );

  const plainSegments = useMemo(
    () => (isPlainText ? splitPlainTextDiagramBlocks(content) : null),
    [content, isPlainText]
  );

  if (isPlainText && plainSegments) {
    if (plainSegments.length === 1 && plainSegments[0].kind === "text") {
      return <div className="whitespace-pre-wrap">{content}</div>;
    }
    return (
      <div>
        {plainSegments.map((seg, idx) => {
          if (seg.kind === "text") {
            return (
              <div key={`t-${idx}`} className="whitespace-pre-wrap">
                {seg.content}
              </div>
            );
          }
          if (seg.kind === "mermaid") {
            return (
              <LazyMermaidBlock
                key={`m-${idx}`}
                code={seg.code}
                documentId={documentId ?? null}
                noteTitle={documentTitle || ""}
                defaultUnitIndex={unitIndex ?? 1}
                onNavigateUnit={onNavigateUnit}
                onAskTutor={onAskTutor}
                onCreateFlashcard={onCreateFlashcard}
              />
            );
          }
          return (
            <CodeBlock
              key={`c-${idx}`}
              language={seg.language}
              code={seg.code}
            />
          );
        })}
      </div>
    );
  }
  return (
    <ReactMarkdown
      remarkPlugins={REMARK_PLUGINS}
      rehypePlugins={REHYPE_PLUGINS}
      components={components}
    >
      {content}
    </ReactMarkdown>
  );
});

function TranscriptRows({ content, onSeek }: { content: string; onSeek: (seconds: number) => void }) {
  const { t } = useApp();
  return <div className="space-y-1">
    {content.split("\n\n").map((row, i) => {
      const match = /^\[([\d:.]+)\] (.*)$/.exec(row);
      if (!match) return <div key={i}>{row}</div>;
      const seconds = parseTimestampToSeconds(match[1]);
      return (
        <div key={i} className="group/cue flex items-baseline gap-2.5 rounded-lg px-2 py-1.5 transition-colors hover:bg-bg-secondary aria-current:bg-accent-soft aria-current:shadow-[inset_2px_0_var(--accent)]"
          data-cue={seconds}>
          <button type="button" title={match[1]} aria-label={t("videoSeek") + " " + match[1]}
            className="shrink-0 cursor-pointer rounded-md border border-border-subtle bg-bg-elevated px-2 py-1.5 font-mono text-xs font-medium text-accent hover:border-accent group-aria-current/cue:bg-accent group-aria-current/cue:text-accent-foreground"
            onClick={() => onSeek(seconds)}>{match[1].split(".")[0]}</button>
          <span className="min-w-0 break-words">{match[2]}</span>
        </div>
      );
    })}
  </div>;
}

export interface MarkdownSectionCardProps {
  onSeek?: (seconds: number) => void;
  section: RenderedSection;
  documentId?: string;
  documentTitle?: string;
  isPlainText: boolean;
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

export const MarkdownSectionCard = React.memo(function MarkdownSectionCard({
  section,
  onSeek,
  documentId,
  documentTitle,
  isPlainText,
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
}: MarkdownSectionCardProps) {
  const bodyRef = useRef<HTMLDivElement | null>(null);
  const { t } = useApp();
  const highlightCount = sectionHighlights?.length || 0;
  const showHeading =
    section.heading &&
    !(onSeek && section.content.replace(/^\[[\d:.]+\] /, "").startsWith(section.heading)) &&
    section.heading.trim().toLowerCase() !== section.unitLabel.trim().toLowerCase();

  useLayoutEffect(() => {
    const el = bodyRef.current;
    if (!el) return;
    applyUnitDomDecorations(el, {
      highlights: sectionHighlights,
      activeHighlightId,
      searchQuery,
      activeSearchIndexInUnit: activeSearchIndex,
    });
    return () => {
      unwrapManagedMarks(el);
    };
  }, [
    section.content,
    isPlainText,
    sectionHighlights,
    activeHighlightId,
    searchQuery,
    activeSearchIndex,
  ]);

  const handleBodyClick = (e: React.MouseEvent<HTMLDivElement>) => {
    if (!onInspectHighlight || !sectionHighlights?.length) return;
    const sel = window.getSelection();
    if (sel && !sel.isCollapsed && sel.toString().trim()) return;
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

  return (
    <section
      data-unit-index={section.unitIndex}
      data-unit-label={section.unitLabel}
      className={onSeek ? "group mb-4 rounded-xl transition-shadow" : "group mb-8 rounded-xl p-2 -mx-2 transition-shadow"}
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
          {showHeading && (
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
          {highlightCount > 0 && (
            <span style={{ color: "var(--accent)" }}>
              {highlightCount} hl
            </span>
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
              <span>{t("videoNote")}</span>
            </button>
          )}
        </div>
      </div>

      <div ref={bodyRef} onClick={handleBodyClick}>
        {onSeek ? <TranscriptRows content={section.content} onSeek={onSeek} /> : <MarkdownSectionBody
          content={section.content}
          isPlainText={isPlainText}
          documentId={documentId}
          documentTitle={section.heading || documentTitle}
          unitIndex={section.unitIndex}
          onNavigateUnit={onNavigateUnit}
          onAskTutor={onAskTutor}
          onCreateFlashcard={onCreateFlashcard}
        />}
      </div>
    </section>
  );
});
