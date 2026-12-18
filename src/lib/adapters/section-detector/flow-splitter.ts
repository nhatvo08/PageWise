import {
  normalizeWhitespace,
  type RenderedSection,
  type TocItem,
  type TocSource,
} from "../types";
import {
  applyGenreLevels,
  inferDocumentGenre,
  normalizeTocLevels,
} from "./hierarchy";
import { cleanHeadingTitle, matchHeadingPattern } from "./patterns";
import type { HeadingCandidate, PatternMatchResult, SmartSplitOptions } from "./types";

const WRAPPER_TAGS = new Set([
  "div",
  "section",
  "article",
  "main",
  "header",
  "aside",
  "body",
]);

const HEADING_TAGS = new Set(["h1", "h2", "h3", "h4", "h5", "h6"]);

export function readBlockText(el: Element): string {
  // Preserve whitespace in <pre> and leave the rendered DOM untouched.
  const boundaries = "br, p, div, section, h1, h2, h3, h4, h5, h6, li, td, th, pre, blockquote, figure";
  if (!el.querySelector(boundaries)) return el.textContent || "";
  const copy = el.cloneNode(true) as Element;
  for (const block of Array.from(copy.querySelectorAll(boundaries))) {
    block.before("\n");
    if (block.tagName !== "BR") block.after("\n");
  }
  return copy.textContent || "";
}

export interface FlowBlock {
  html: string;
  text: string;
  heading?: {
    title: string;
    rawLevel: number;
    source: TocSource;
    pattern?: PatternMatchResult;
  };
}

/**
 * Recursively collects leaf content blocks from a DOM container so headings nested inside
 * <article>, <section>, <main>, or <div> are never missed, while preserving atomic blocks
 * like <table>, <ul>, <ol>, <pre>, <blockquote>, and <figure>.
 */
export function collectHtmlBlocks(container: Element): Element[] {
  const blocks: Element[] = [];
  for (const node of Array.from(container.childNodes)) {
    if (node.nodeType === 3 && node.textContent?.trim()) {
      const span = container.ownerDocument.createElement("span");
      span.textContent = node.textContent;
      blocks.push(span);
    }
    if (node.nodeType !== 1) continue;
    const child = node as Element;
    const tag = child.tagName.toLowerCase();
    if (WRAPPER_TAGS.has(tag)) {
      const childEls = Array.from(child.children);
      if (childEls.length > 0) {
        // Only unwrap if it contains block children or headings
        const hasBlockOrHeading = childEls.some((c) => {
          const t = c.tagName.toLowerCase();
          return (
            HEADING_TAGS.has(t) ||
            WRAPPER_TAGS.has(t) ||
            t === "p" ||
            t === "ul" ||
            t === "ol" ||
            t === "table" ||
            t === "blockquote" ||
            t === "pre" ||
            t === "figure"
          );
        });
        if (hasBlockOrHeading) {
          blocks.push(...collectHtmlBlocks(child));
          continue;
        }
      }
    }
    blocks.push(child);
  }
  return blocks;
}

/**
 * Detects whether a <p> element is effectively a bold standalone heading
 * (e.g., `<p><strong>Chương 1: Giới thiệu</strong></p>`).
 */
export function isBoldStandaloneParagraph(el: Element): boolean {
  if (el.tagName.toLowerCase() !== "p") return false;
  const fullText = (el.textContent || "").replace(/\s+/g, " ").trim();
  if (!fullText || fullText.length > 120) return false;

  const strongEls = Array.from(el.querySelectorAll("strong, b"));
  if (strongEls.length === 0) return false;
  const boldText = strongEls
    .map((s) => (s.textContent || "").replace(/\s+/g, " ").trim())
    .join(" ")
    .trim();

  return boldText.length >= fullText.length * 0.85;
}

/**
 * Normalizes heading levels across all annotated blocks and splits them into balanced
 * RenderedSection units + a rich 1..4 level TOC (with `anchor` on intra-unit subheadings).
 */
export function smartSplitFlowBlocks(params: {
  blocks: FlowBlock[];
  fallbackTitle: string;
  unitLabelPrefix: string;
  idPrefix: string;
  startUnitIndex?: number;
  joinHtml?: string;
  options?: SmartSplitOptions;
}): {
  sections: RenderedSection[];
  toc: TocItem[];
  detectedTitle?: string;
} {
  const {
    blocks,
    fallbackTitle,
    unitLabelPrefix,
    idPrefix,
    startUnitIndex = 1,
    joinHtml = "\n",
    options,
  } = params;

  const maxPrimarySplitLevel = options?.maxPrimarySplitLevel ?? 2;
  const level3SplitCharThreshold = options?.level3SplitCharThreshold ?? 2500;
  const fallbackMaxChars = options?.fallbackMaxChars ?? 3500;

  // 1. Collect all heading blocks and compute genre-aware + compressed levels (1..4)
  const headingIndices: number[] = [];
  const rawCandidates: HeadingCandidate[] = [];

  blocks.forEach((b, idx) => {
    if (!b.heading) return;
    headingIndices.push(idx);
    const pat = b.heading.pattern ?? matchHeadingPattern(b.heading.title);
    rawCandidates.push({
      title: b.heading.title,
      unitIndex: idx + 1,
      rawLevel: b.heading.rawLevel,
      pattern: pat.matched ? pat : undefined,
      source: b.heading.source,
    });
  });

  const genre = inferDocumentGenre(rawCandidates);
  const genreAdjusted = applyGenreLevels(rawCandidates, genre);
  const pseudoToc: TocItem[] = genreAdjusted.map((c, i) => ({
    id: `tmp-${i}`,
    title: c.title,
    unitIndex: i + 1,
    level: Math.min(4, Math.max(1, c.rawLevel)),
    source: c.source,
  }));
  const normalizedLevels = normalizeTocLevels(pseudoToc);

  const levelByBlockIdx = new Map<number, number>();
  headingIndices.forEach((blockIdx, i) => {
    levelByBlockIdx.set(blockIdx, normalizedLevels[i]?.level ?? 1);
  });

  const hasAnyHeading = headingIndices.length > 0;
  let detectedTitle: string | undefined;

  const sections: RenderedSection[] = [];
  const toc: TocItem[] = [];

  let currentUnitIndex = startUnitIndex;
  let currentHeading = fallbackTitle;
  let currentHtmlParts: string[] = [];
  let currentTextParts: string[] = [];
  let currentTextLen = 0;

  const flush = () => {
    const bodyHtml = currentHtmlParts.join(joinHtml).trim();
    const bodyPlain = normalizeWhitespace(currentTextParts.join("\n\n"));
    if (!bodyHtml && !bodyPlain && sections.length > 0) return;

    sections.push({
      unitIndex: currentUnitIndex,
      unitLabel: `${unitLabelPrefix} ${currentUnitIndex}`,
      heading: currentHeading || `${unitLabelPrefix} ${currentUnitIndex}`,
      content: bodyHtml,
      plainText: bodyPlain,
    });

    if (!toc.some((item) => item.unitIndex === currentUnitIndex)) {
      toc.push({
        id: `${idPrefix}-${toc.length + 1}`,
        title: (currentHeading || `${unitLabelPrefix} ${currentUnitIndex}`).slice(0, 140),
        unitIndex: currentUnitIndex,
        level: 1,
        source: hasAnyHeading ? "structure" : "heuristic",
      });
    }

    currentUnitIndex++;
    currentHtmlParts = [];
    currentTextParts = [];
    currentTextLen = 0;
  };

  for (let i = 0; i < blocks.length; i++) {
    const block = blocks[i];
    const heading = block.heading;

    if (heading) {
      const normLevel = levelByBlockIdx.get(i) ?? 1;
      const cleanTitle = cleanHeadingTitle(heading.title) || `${unitLabelPrefix} ${currentUnitIndex}`;

      if (!detectedTitle && normLevel === 1 && toc.length === 0) {
        detectedTitle = cleanTitle;
      }

      const hasAccumulatedBody = currentHtmlParts.length > 0 && currentTextLen > 0;
      const shouldSplitUnit =
        normLevel <= maxPrimarySplitLevel ||
        (normLevel === 3 && currentTextLen >= level3SplitCharThreshold);

      if (shouldSplitUnit) {
        if (hasAccumulatedBody) {
          flush();
        }
        currentHeading = cleanTitle;
        toc.push({
          id: `${idPrefix}-${toc.length + 1}`,
          title: cleanTitle.slice(0, 140),
          unitIndex: currentUnitIndex,
          level: normLevel,
          source: heading.source,
        });
      } else {
        // Keep subheading inside current unit, but record it in TOC with an intra-unit anchor
        if (!hasAccumulatedBody) {
          currentHeading = cleanTitle;
        }
        toc.push({
          id: `${idPrefix}-${toc.length + 1}`,
          title: cleanTitle.slice(0, 140),
          unitIndex: currentUnitIndex,
          level: normLevel,
          source: heading.source,
          anchor: cleanTitle.slice(0, 100),
        });
      }
    } else if (
      !hasAnyHeading &&
      currentTextLen > fallbackMaxChars &&
      currentHtmlParts.length > 0
    ) {
      flush();
      const firstLine = block.text.split("\n")[0]?.trim() || "";
      currentHeading =
        firstLine.length > 0 && firstLine.length <= 85
          ? firstLine
          : `${unitLabelPrefix} ${currentUnitIndex}`;
    }

    if (block.html) currentHtmlParts.push(block.html);
    if (block.text) {
      currentTextParts.push(block.text);
      currentTextLen += block.text.length + 2;
    }
  }

  if (currentHtmlParts.length > 0 || sections.length === 0) {
    flush();
  }

  return {
    sections,
    toc: normalizeTocLevels(toc),
    detectedTitle,
  };
}
