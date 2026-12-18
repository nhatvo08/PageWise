"use client";

import React, { useMemo } from "react";
import { RichMarkdown } from "@/components/shared/RichMarkdown";
import type { CrossDocCitation } from "../schemas";

interface CourseCitationMarkdownProps {
  content: string;
  citations?: CrossDocCitation[];
  onInspectCitation?: (citation: CrossDocCitation) => void;
  className?: string;
}

/**
 * Replaces inline [1], [2] citation markers (outside code fences/spans and
 * markdown links) with PageWise [[unit:N|N]] tokens so RichMarkdown renders
 * them as clickable accent citation badges.
 */
function injectCitationTokens(
  markdown: string,
  validIndices: Set<number>
): string {
  if (!markdown || validIndices.size === 0) return markdown;

  // Split by fenced code blocks, inline code spans, block math, and inline math
  const segments = markdown.split(
    /(```[\s\S]*?```|`[^`\n]+`|\$\$[\s\S]*?\$\$|\$[^$\n]+\$)/g
  );
  return segments
    .map((seg, i) => {
      if (i % 2 === 1) return seg;
      return seg.replace(/\[(\d{1,2})\](?!\(|:)/g, (match, numStr) => {
        const n = Number(numStr);
        if (validIndices.has(n)) {
          return `[[unit:${n}|${n}]]`;
        }
        return match;
      });
    })
    .join("");
}

export function CourseCitationMarkdown({
  content,
  citations = [],
  onInspectCitation,
  className,
}: CourseCitationMarkdownProps) {
  const citationByIndex = useMemo(() => {
    const map = new Map<number, CrossDocCitation>();
    citations.forEach((c, idx) => {
      const key = c.index ?? idx + 1;
      map.set(key, c);
    });
    return map;
  }, [citations]);

  const transformed = useMemo(
    () => injectCitationTokens(content, new Set(citationByIndex.keys())),
    [content, citationByIndex]
  );

  return (
    <div className={className}>
      <RichMarkdown
        content={transformed}
        enableRichBlocks
        enableUnitLinks={citationByIndex.size > 0}
        onNavigateUnit={(citeIndex) => {
          const hit = citationByIndex.get(citeIndex);
          if (hit) onInspectCitation?.(hit);
        }}
        bare
      />
    </div>
  );
}
