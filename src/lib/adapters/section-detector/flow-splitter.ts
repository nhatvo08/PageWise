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

function computeHeadingLevelsByBlock(blocks: FlowBlock[]): {
  levelByBlockIdx: Map<number, number>;
  hasAnyHeading: boolean;
} {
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

  return { levelByBlockIdx, hasAnyHeading: headingIndices.length > 0 };
}

interface SplitterState {
  sections: RenderedSection[];
  toc: TocItem[];
  detectedTitle?: string;
  currentUnitIndex: number;
  currentHeading: string;
  currentHtmlParts: string[];
  currentTextParts: string[];
  currentTextLen: number;
}

function flushSplitterSection(
  state: SplitterState,
  config: {
    unitLabelPrefix: string;
    idPrefix: string;
    joinHtml: string;
    hasAnyHeading: boolean;
  }
) {
  const bodyHtml = state.currentHtmlParts.join(config.joinHtml).trim();
  const bodyPlain = normalizeWhitespace(state.currentTextParts.join("\n\n"));
  if (!bodyHtml && !bodyPlain && state.sections.length > 0) return;

  state.sections.push({
    unitIndex: state.currentUnitIndex,
    unitLabel: `${config.unitLabelPrefix} ${state.currentUnitIndex}`,
    heading: state.currentHeading || `${config.unitLabelPrefix} ${state.currentUnitIndex}`,
    content: bodyHtml,
    plainText: bodyPlain,
  });

  if (!state.toc.some((item) => item.unitIndex === state.currentUnitIndex)) {
    state.toc.push({
      id: `${config.idPrefix}-${state.toc.length + 1}`,
      title: (state.currentHeading || `${config.unitLabelPrefix} ${state.currentUnitIndex}`).slice(0, 140),
      unitIndex: state.currentUnitIndex,
      level: 1,
      source: config.hasAnyHeading ? "structure" : "heuristic",
    });
  }

  state.currentUnitIndex++;
  state.currentHtmlParts = [];
  state.currentTextParts = [];
  state.currentTextLen = 0;
}

function handleSplitterHeading(
  state: SplitterState,
  heading: NonNullable<FlowBlock["heading"]>,
  normLevel: number,
  config: {
    unitLabelPrefix: string;
    idPrefix: string;
    joinHtml: string;
    hasAnyHeading: boolean;
    maxPrimarySplitLevel: number;
    level3SplitCharThreshold: number;
  }
) {
  const cleanTitle =
    cleanHeadingTitle(heading.title) || `${config.unitLabelPrefix} ${state.currentUnitIndex}`;

  if (!state.detectedTitle && normLevel === 1 && state.toc.length === 0) {
    state.detectedTitle = cleanTitle;
  }

  const hasAccumulatedBody = state.currentHtmlParts.length > 0 && state.currentTextLen > 0;
  const shouldSplitUnit =
    normLevel <= config.maxPrimarySplitLevel ||
    (normLevel === 3 && state.currentTextLen >= config.level3SplitCharThreshold);

  if (shouldSplitUnit) {
    if (hasAccumulatedBody) {
      flushSplitterSection(state, config);
    }
    state.currentHeading = cleanTitle;
    state.toc.push({
      id: `${config.idPrefix}-${state.toc.length + 1}`,
      title: cleanTitle.slice(0, 140),
      unitIndex: state.currentUnitIndex,
      level: normLevel,
      source: heading.source,
    });
    return;
  }

  // Keep subheading inside current unit, but record it in TOC with an intra-unit anchor
  if (!hasAccumulatedBody) {
    state.currentHeading = cleanTitle;
  }
  state.toc.push({
    id: `${config.idPrefix}-${state.toc.length + 1}`,
    title: cleanTitle.slice(0, 140),
    unitIndex: state.currentUnitIndex,
    level: normLevel,
    source: heading.source,
    anchor: cleanTitle.slice(0, 100),
  });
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

  const { levelByBlockIdx, hasAnyHeading } = computeHeadingLevelsByBlock(blocks);
  const config = {
    unitLabelPrefix,
    idPrefix,
    joinHtml,
    hasAnyHeading,
    maxPrimarySplitLevel,
    level3SplitCharThreshold,
  };

  const state: SplitterState = {
    sections: [],
    toc: [],
    currentUnitIndex: startUnitIndex,
    currentHeading: fallbackTitle,
    currentHtmlParts: [],
    currentTextParts: [],
    currentTextLen: 0,
  };

  for (let i = 0; i < blocks.length; i++) {
    const block = blocks[i];
    if (block.heading) {
      handleSplitterHeading(state, block.heading, levelByBlockIdx.get(i) ?? 1, config);
    } else if (
      !hasAnyHeading &&
      state.currentTextLen > fallbackMaxChars &&
      state.currentHtmlParts.length > 0
    ) {
      flushSplitterSection(state, config);
      const firstLine = block.text.split("\n")[0]?.trim() || "";
      state.currentHeading =
        firstLine.length > 0 && firstLine.length <= 85
          ? firstLine
          : `${unitLabelPrefix} ${state.currentUnitIndex}`;
    }

    if (block.html) state.currentHtmlParts.push(block.html);
    if (block.text) {
      state.currentTextParts.push(block.text);
      state.currentTextLen += block.text.length + 2;
    }
  }

  if (state.currentHtmlParts.length > 0 || state.sections.length === 0) {
    flushSplitterSection(state, config);
  }

  return {
    sections: state.sections,
    toc: normalizeTocLevels(state.toc),
    detectedTitle: state.detectedTitle,
  };
}
