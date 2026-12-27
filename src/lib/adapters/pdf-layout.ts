import {
  buildNormalizedToc,
  cleanHeadingTitle,
  detectRepeatedHeadersFooters,
  isAllCapsHeading,
  isLikelyFalsePositive,
  matchHeadingPattern,
  normalizeEdgeLineKey,
  parsePrintedTocPages,
  type HeadingCandidate,
} from "./section-detector";
import type { TocItem } from "./types";

export interface PdfVisualLine {
  pageNum: number;
  text: string;
  fontSize: number;
  isBold: boolean;
  x: number;
  y: number;
  width: number;
  pageWidth: number;
  gapBefore: number;
}

export interface PdfPageLayout {
  pageNum: number;
  lines: PdfVisualLine[];
  plainLines: string[];
}

interface RawTextItem {
  str: string;
  transform?: number[];
  width?: number;
  height?: number;
  fontName?: string;
}

const BOLD_FONT_RE = /bold|black|heavy|demi|semi|medi|extra|bd\b|bx\b/i;

/**
 * Reconstructs visual lines with typography metadata (font size, bold, coordinates, gaps)
 * from a PDF.js `page.getTextContent()` result.
 */
export function buildPageVisualLines(
  pageNum: number,
  items: unknown[],
  styles: Record<string, { fontFamily?: string }> | undefined,
  pageWidth = 612
): PdfPageLayout {
  const validItems: Array<{
    str: string;
    x: number;
    y: number;
    width: number;
    fontSize: number;
    isBold: boolean;
  }> = [];

  for (const raw of items) {
    if (!raw || typeof raw !== "object" || !("str" in raw)) continue;
    const item = raw as RawTextItem;
    const str = String(item.str || "");
    if (!str.trim()) continue;

    const tr = Array.isArray(item.transform) ? item.transform : [12, 0, 0, 12, 0, 0];
    const scaleSize = Math.hypot(tr[0] || 0, tr[1] || 0);
    const fontSize =
      Math.round(Math.max(4, scaleSize || item.height || 10) * 10) / 10;
    const x = tr[4] || 0;
    const y = tr[5] || 0;
    const width = typeof item.width === "number" ? item.width : str.length * fontSize * 0.5;
    const fontName = item.fontName || "";
    const fontFamily = styles?.[fontName]?.fontFamily || "";
    const isBold = BOLD_FONT_RE.test(fontName) || BOLD_FONT_RE.test(fontFamily);

    validItems.push({ str, x, y, width, fontSize, isBold });
  }

  // Sort strictly top-to-bottom (higher y first in PDF coordinates), then left-to-right.
  // A transitive comparator prevents TimSort from inverting line order on subscripts/tight lines;
  // horizontal line grouping immediately below re-sorts each visual line by x.
  validItems.sort((a, b) => {
    if (b.y !== a.y) return b.y - a.y;
    return a.x - b.x;
  });

  // Group into horizontal visual lines
  const grouped: Array<typeof validItems> = [];
  for (const item of validItems) {
    const lastGroup = grouped[grouped.length - 1];
    if (lastGroup) {
      const ref = lastGroup[0];
      const tol = Math.max(2.5, Math.min(ref.fontSize, item.fontSize) * 0.4);
      if (Math.abs(ref.y - item.y) <= tol) {
        lastGroup.push(item);
        continue;
      }
    }
    grouped.push([item]);
  }

  const lines: PdfVisualLine[] = [];
  let prevY: number | null = null;

  for (const grp of grouped) {
    grp.sort((a, b) => a.x - b.x);
    let text = "";
    let charTotal = 0;
    let boldChars = 0;
    let weightedFontSize = 0;

    for (let i = 0; i < grp.length; i++) {
      const cur = grp[i];
      if (i > 0) {
        const prev = grp[i - 1];
        const gap = cur.x - (prev.x + prev.width);
        if (gap > cur.fontSize * 1.8) {
          text += "  "; // Preserve column/TOC separation for toc-page-parser
        } else if (gap > cur.fontSize * 0.14 && !text.endsWith(" ") && !cur.str.startsWith(" ")) {
          text += " ";
        }
      }
      text += cur.str;
      const len = cur.str.trim().length;
      charTotal += len;
      if (cur.isBold) boldChars += len;
      weightedFontSize += cur.fontSize * len;
    }

    const trimmed = text.trim();
    if (!trimmed || charTotal === 0) continue;

    const avgFontSize = Math.round((weightedFontSize / charTotal) * 10) / 10;
    const minX = grp[0].x;
    const last = grp[grp.length - 1];
    const lineWidth = Math.max(0, last.x + last.width - minX);
    const y = grp[0].y;
    const gapBefore = prevY !== null ? Math.max(0, prevY - y) : 0;
    prevY = y;

    lines.push({
      pageNum,
      text: trimmed,
      fontSize: avgFontSize,
      isBold: boldChars / charTotal >= 0.65,
      x: minX,
      y,
      width: lineWidth,
      pageWidth,
      gapBefore,
    });
  }

  return {
    pageNum,
    lines,
    plainLines: lines.map((l) => l.text),
  };
}

/**
 * Estimates the dominant body font size (weighted by character length) across all pages.
 */
export function computeBodyFontSize(pages: PdfPageLayout[]): number {
  const histogram = new Map<number, number>();
  for (const page of pages) {
    for (const line of page.lines) {
      const bucket = Math.round(line.fontSize * 2) / 2; // 0.5pt precision
      histogram.set(bucket, (histogram.get(bucket) || 0) + line.text.length);
    }
  }
  let bestSize = 11;
  let bestCount = -1;
  for (const [size, count] of histogram.entries()) {
    if (count > bestCount) {
      bestCount = count;
      bestSize = size;
    }
  }
  return Math.max(6, bestSize);
}

function stripEdgeHeadersFooters(
  pages: PdfPageLayout[],
  repeatedEdges: Set<string>
): PdfPageLayout[] {
  return pages.map((page) => {
    const total = page.lines.length;
    const kept = page.lines.filter((line, idx) => {
      const isEdge = idx < 2 || idx >= total - 2;
      if (!isEdge) return true;
      return !repeatedEdges.has(normalizeEdgeLineKey(line.text));
    });
    return { ...page, lines: kept, plainLines: kept.map((l) => l.text) };
  });
}

function mergeWrappedHeadingLine(
  lines: PdfVisualLine[],
  index: number,
  initialText: string,
  isLargerFont: boolean
): { text: string; nextIndex: number } {
  const line = lines[index];
  if (
    (!isLargerFont && !line.isBold) ||
    index + 1 >= lines.length ||
    initialText.length >= 75 ||
    initialText.endsWith(".")
  ) {
    return { text: initialText, nextIndex: index };
  }

  const next = lines[index + 1];
  const sameStyle =
    Math.abs(next.fontSize - line.fontSize) <= 0.6 &&
    next.isBold === line.isBold &&
    next.gapBefore <= line.fontSize * 1.75;
  const nextClean = cleanHeadingTitle(next.text);
  const nextPat = matchHeadingPattern(nextClean);
  if (
    sameStyle &&
    nextClean.length >= 2 &&
    initialText.length + nextClean.length + 1 <= 125 &&
    !nextPat.matched
  ) {
    return { text: `${initialText} ${nextClean}`, nextIndex: index + 1 };
  }
  return { text: initialText, nextIndex: index };
}

function resolveHeadingRawLevel(
  sizeRatio: number,
  isBold: boolean,
  patternRank?: number
): number {
  if (patternRank !== undefined) return patternRank;
  if (sizeRatio >= 1.55) return 1;
  if (sizeRatio >= 1.3) return 2;
  if (sizeRatio >= 1.15) return 3;
  return isBold ? 3 : 4;
}

function scorePdfHeadingCandidate(
  line: PdfVisualLine,
  text: string,
  bodySize: number,
  isFirstOnPage: boolean
): HeadingCandidate | null {
  const sizeRatio = line.fontSize / bodySize;
  const isLargerFont = sizeRatio >= 1.15;
  const isMuchLargerFont = sizeRatio >= 1.35;
  const hasVerticalGap = isFirstOnPage || line.gapBefore >= line.fontSize * 1.45;
  const isCentered =
    line.pageWidth > 0 &&
    line.width < line.pageWidth * 0.72 &&
    Math.abs(line.x + line.width / 2 - line.pageWidth / 2) < line.pageWidth * 0.14;
  const hasStrongVisual =
    isMuchLargerFont ||
    (isLargerFont && (line.isBold || hasVerticalGap || isCentered));

  if (isLikelyFalsePositive(text, { allowLegalArticle: true, hasStrongVisual })) {
    return null;
  }

  const pattern = matchHeadingPattern(text, {
    hasStrongVisual,
    allowAllCaps: hasStrongVisual || line.isBold || hasVerticalGap,
    allowStandaloneRoman: isCentered && hasVerticalGap,
  });

  let score = 0;
  if (isMuchLargerFont) score += 0.62;
  else if (isLargerFont) score += 0.42;
  if (line.isBold && text.length <= 100) score += 0.24;
  if (hasVerticalGap) score += 0.12;
  if (isCentered && text.length <= 80) score += 0.12;
  if (isAllCapsHeading(text) && (line.isBold || isLargerFont || isCentered)) score += 0.18;
  if (pattern.matched) score += pattern.confidence * 0.58;

  const accepted =
    score >= 0.68 ||
    (pattern.matched &&
      pattern.confidence >= 0.85 &&
      (line.isBold || hasVerticalGap || sizeRatio >= 1.05));
  if (!accepted) return null;

  return {
    title: text,
    unitIndex: line.pageNum,
    rawLevel: resolveHeadingRawLevel(sizeRatio, line.isBold, pattern.matched ? pattern.rank : undefined),
    visualScore: score,
    pattern: pattern.matched ? pattern : undefined,
    source: "structure",
  };
}

/**
 * Detects headings & TOC from structured PDF visual pages using:
 * 1. Printed Table of Contents page parsing (with calibrated page offset)
 * 2. Typography (font-size ratio, bold, whitespace gap) + multi-genre structural patterns
 */
export function detectPdfStructureToc(
  pages: PdfPageLayout[],
  pageTexts: string[]
): TocItem[] {
  if (pages.length === 0) return [];

  const repeatedEdges = detectRepeatedHeadersFooters(pages.map((p) => p.plainLines));
  const filteredPages = stripEdgeHeadersFooters(pages, repeatedEdges);

  // Priority A: Printed TOC page detection
  const printedToc = parsePrintedTocPages(
    filteredPages.map((p) => p.plainLines),
    pageTexts
  );
  if (printedToc && printedToc.entries.length >= 3) {
    const candidates: HeadingCandidate[] = printedToc.entries.map((entry) => ({
      title: entry.title,
      unitIndex: entry.logicalPage,
      rawLevel: entry.level,
      pattern: matchHeadingPattern(entry.title),
      source: "structure",
    }));
    return buildNormalizedToc(candidates, "pdf-toc", "structure");
  }

  // Priority B: Typography + Multi-Genre Structural Heading Detection
  const bodySize = computeBodyFontSize(filteredPages);
  const tocPageSet = new Set(printedToc?.tocPageNumbers || []);
  const mergedCandidates: HeadingCandidate[] = [];

  for (const page of filteredPages) {
    if (tocPageSet.has(page.pageNum)) continue;
    const lines = page.lines;

    for (let i = 0; i < lines.length; i++) {
      const line = lines[i];
      const cleaned = cleanHeadingTitle(line.text);
      if (!cleaned) continue;

      const { text, nextIndex } = mergeWrappedHeadingLine(
        lines,
        i,
        cleaned,
        line.fontSize / bodySize >= 1.15
      );
      const isFirstOnPage = i === 0;
      i = nextIndex;

      const candidate = scorePdfHeadingCandidate(line, text, bodySize, isFirstOnPage);
      if (candidate) mergedCandidates.push(candidate);
    }
  }

  // Guard against overly noisy output (e.g., > 4 headings per page on average on short docs)
  if (mergedCandidates.length > Math.max(25, pages.length * 4)) {
    const pruned = mergedCandidates.filter(
      (c) => (c.visualScore || 0) >= 0.85 || (c.pattern?.confidence || 0) >= 0.88
    );
    return buildNormalizedToc(pruned, "pdf-sec", "structure");
  }

  return buildNormalizedToc(mergedCandidates, "pdf-sec", "structure");
}

/**
 * Picks a clean representative snippet from a PDF page for fallback TOC,
 * skipping repeated headers/footers and bare page numbers.
 */
export function pickCleanPdfPageSnippet(
  lines: string[],
  repeatedEdges: Set<string>
): string {
  for (let i = 0; i < lines.length; i++) {
    const line = lines[i].trim();
    if (!line) continue;
    if (i < 2 && repeatedEdges.has(normalizeEdgeLineKey(line))) continue;
    if (/^(?:trang|page|p\.?)?\s*\d+(?:\s*\/\s*\d+)?$/i.test(line)) continue;
    const cleaned = cleanHeadingTitle(line);
    if (cleaned.length >= 3) {
      return cleaned.slice(0, 65);
    }
  }
  return "";
}
