"use client";

import { useApp } from "@/components/providers/AppProvider";
import React, { useMemo } from "react";
import { RichMarkdown } from "@/components/shared/RichMarkdown";
import type { WebCitationSource } from "@/components/shared/web-citation-markdown";
import type { CrossDocCitation } from "../schemas";

interface CourseCitationMarkdownProps {
  content: string;
  citations?: CrossDocCitation[];
  webSources?: WebCitationSource[];
  onInspectCitation?: (citation: CrossDocCitation) => void;
  className?: string;
}

/**
 * Replaces inline [1], [2] citation markers (outside code fences/spans and
 * markdown links) with PageWise [[unit:N|N]] tokens so RichMarkdown renders
 * them as clickable accent citation badges.
 */
function injectCitationTokens(markdown: string, validIndices: Set<number>): string {
  if (!markdown || validIndices.size === 0) return markdown;

  // Split by fenced code blocks, inline code spans, block math, and inline math
  const segments = markdown.split(/(```[\s\S]*?```|`[^`\n]+`|\$\$[\s\S]*?\$\$|\$[^$\n]+\$)/g);
  return segments
    .map((seg, i) => {
      if (i % 2 === 1) return seg;
      return seg.replace(/\[(\d{1,3})\](?!\(|:)/g, (match, numStr) => {
        const n = Number(numStr);
        if (validIndices.has(n)) {
          return `[[unit:${n}|${n}]]`;
        }
        return match;
      });
    })
    .join("");
}

const EMPTY_CITATIONS: CrossDocCitation[] = [];

export const CourseCitationMarkdown = React.memo(function CourseCitationMarkdown({
  content,
  citations = EMPTY_CITATIONS,
  webSources,
  onInspectCitation,
  className,
}: CourseCitationMarkdownProps) {
  const { t } = useApp();
  const [preview, show] = React.useState<{ hit: CrossDocCitation; left: number; top: number } | null>(null);
  const citationByIndex = useMemo(() => {
    const map = new Map<number, CrossDocCitation>();
    citations.forEach((c, idx) => {
      const key = c.index ?? idx + 1;
      map.set(key, c);
    });
    return map;
  }, [citations]);

  const transformed = useMemo(() => injectCitationTokens(content, new Set(citationByIndex.keys())), [content, citationByIndex]);

  const navigate = React.useCallback(
    (index: number) => {
      const hit = citationByIndex.get(index);
      if (hit) {
        show(null);
        onInspectCitation?.(hit);
      }
    },
    [citationByIndex, onInspectCitation],
  );
  return (
    <div
      className={className}
      onMouseLeave={() => show(null)}
      onKeyDown={(e) => {
        if (e.key === "Escape") show(null);
      }}
      onMouseOver={(e) => {
        const el = (e.target as Element).closest<HTMLElement>("[data-pw-unit]");
        const hit = citationByIndex.get(Number(el?.dataset.pwUnit));
        if (el && hit) {
          if (preview?.hit === hit) return;
          const r = el.getBoundingClientRect();
          show({
            hit,
            left: Math.max(4, Math.min(r.left, innerWidth - 310)),
            top: r.bottom > innerHeight - 220 ? r.top : r.bottom - 2,
          });
        } else if (!(e.target as Element).closest("[data-preview]")) show(null);
      }}
    >
      {preview && (
        <div
          data-preview
          className="fixed z-[99] w-[min(19rem,90vw)] rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-elevated)] p-3 text-xs shadow-xl"
          style={{ top: preview.top, left: preview.left, transform: preview.top > innerHeight - 240 ? "translateY(-100%)" : "" }}
        >
          <strong>
            {preview.hit.documentTitle} · {preview.hit.unitLabel}
          </strong>
          <div className="my-2 line-clamp-5">{preview.hit.snippet}</div>
          <button
            className="text-[var(--accent)]"
            onClick={() => {
              show(null);
              onInspectCitation?.(preview.hit);
            }}
          >
            {t("nbJump")}
          </button>
        </div>
      )}
      <RichMarkdown
        content={transformed}
        enableRichBlocks
        enableUnitLinks={citationByIndex.size > 0}
        onNavigateUnit={navigate}
        webSources={webSources}
        webCitationPrefix="W"
        bare
      />
    </div>
  );
});
