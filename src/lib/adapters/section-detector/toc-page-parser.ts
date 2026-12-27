import { cleanHeadingTitle, matchHeadingPattern } from "./patterns";
import type { ParsedTocEntry, TocPageParseResult } from "./types";

const TOC_HEADER_RE =
  /^(?:mục\s+lục|table\s+of\s+contents|contents|danh\s+mục(?:\s+nội\s+dung)?|bảng\s+mục\s+lục)$/i;

// Matches: "1.2 Some Title ....... 24" or "Chương 1: Giới thiệu    12"
const TOC_LINE_DOTS_RE = /^(.+?)\s*(?:[.·•…_]{2,}|\s{2,})\s*(\d{1,4})\s*$/;
// Matches single-space separated page number at end when title has structural prefix
const TOC_LINE_SPACE_RE = /^(.{3,115}?)\s+(\d{1,4})\s*$/;

function inferTocEntryLevel(title: string, indentLevel = 0): number {
  const match = matchHeadingPattern(title);
  if (match.matched) {
    return Math.min(4, Math.max(1, match.rank));
  }
  if (indentLevel > 0) {
    return Math.min(4, 1 + indentLevel);
  }
  return 1;
}

function normalizeForMatch(text: string): string {
  return text
    .toLowerCase()
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .replace(/[^\p{L}\p{N}\s]/gu, " ")
    .replace(/\s+/g, " ")
    .trim();
}

/**
 * Calibrates logical page numbers printed in a TOC against actual 1-based physical pages
 * by searching candidate pages near each logical page for the entry's heading text.
 */
export function calibratePageOffset(
  entries: ParsedTocEntry[],
  pageTexts: string[],
  tocPages: number[]
): { offset: number; matchRatio: number } {
  const totalPages = pageTexts.length;
  if (entries.length === 0 || totalPages === 0) {
    return { offset: 0, matchRatio: 0 };
  }

  const tocPageSet = new Set(tocPages);
  const normalizedPages = pageTexts.map((t) => normalizeForMatch(t).slice(0, 2200));

  // Sample up to 12 distinct entries with meaningful titles
  const sampleEntries = entries
    .filter((e) => normalizeForMatch(e.title).length >= 5)
    .slice(0, 12);

  if (sampleEntries.length === 0) {
    return { offset: 0, matchRatio: 0 };
  }

  const offsetVotes = new Map<number, number>();
  const maxOffset = Math.min(40, Math.max(15, Math.floor(totalPages * 0.25)));

  for (const entry of sampleEntries) {
    const normTitle = normalizeForMatch(entry.title);
    const titleWords = normTitle.split(" ");
    const needle = titleWords.slice(0, 5).join(" ");
    if (needle.length < 4) continue;

    for (let offset = -5; offset <= maxOffset; offset++) {
      const physical = entry.logicalPage + offset;
      if (physical < 1 || physical > totalPages) continue;
      if (tocPageSet.has(physical)) continue;

      const pageNorm = normalizedPages[physical - 1];
      if (pageNorm.includes(needle)) {
        offsetVotes.set(offset, (offsetVotes.get(offset) || 0) + 1);
      }
    }
  }

  let bestOffset = 0;
  let bestVotes = 0;
  for (const [offset, votes] of offsetVotes.entries()) {
    if (
      votes > bestVotes ||
      (votes === bestVotes && Math.abs(offset) < Math.abs(bestOffset))
    ) {
      bestVotes = votes;
      bestOffset = offset;
    }
  }

  const matchRatio = bestVotes / sampleEntries.length;
  return { offset: bestOffset, matchRatio };
}

function findTocStartPage(pageLines: string[][], totalPages: number): number {
  const scanLimit = Math.min(pageLines.length, Math.max(12, Math.ceil(totalPages * 0.15)));
  for (let i = 0; i < scanLimit; i++) {
    const topLines = pageLines[i].slice(0, 8);
    if (topLines.some((line) => TOC_HEADER_RE.test(line.trim()))) {
      return i + 1;
    }
  }
  return -1;
}

function isValidTocPageNumber(logicalPage: number, totalPages: number): boolean {
  if (logicalPage < 1 || logicalPage > totalPages + 20) return false;
  // Guard against years (e.g. 2024) on short documents
  return !(logicalPage >= 1900 && logicalPage <= 2100 && totalPages < 500);
}

function extractTocEntriesFromPage(
  lines: string[],
  totalPages: number
): { entries: ParsedTocEntry[]; matchedOnPage: number } {
  const entries: ParsedTocEntry[] = [];
  let matchedOnPage = 0;
  let pendingTitle = "";

  for (const rawLine of lines) {
    const trimmed = rawLine.trim();
    if (!trimmed || TOC_HEADER_RE.test(trimmed)) continue;

    const dotMatch = TOC_LINE_DOTS_RE.exec(trimmed);
    const spaceMatch = !dotMatch ? TOC_LINE_SPACE_RE.exec(trimmed) : null;
    const hit = dotMatch || spaceMatch;

    if (hit) {
      const rawTitle = (pendingTitle ? `${pendingTitle} ${hit[1]}` : hit[1]).trim();
      const logicalPage = parseInt(hit[2], 10);
      pendingTitle = "";

      if (isValidTocPageNumber(logicalPage, totalPages)) {
        const title = cleanHeadingTitle(rawTitle);
        if (title.length >= 2 && title.length <= 130 && /\p{L}/u.test(title)) {
          // For spaceMatch without dot leaders, require either structural pattern or existing TOC density
          const pat = matchHeadingPattern(title);
          if (dotMatch || pat.matched || matchedOnPage >= 2) {
            const leadingSpaces = rawLine.length - rawLine.trimStart().length;
            const indentLevel = leadingSpaces >= 6 ? 2 : leadingSpaces >= 2 ? 1 : 0;
            entries.push({
              title,
              logicalPage,
              level: inferTocEntryLevel(title, indentLevel),
            });
            matchedOnPage++;
          }
        }
      }
    } else if (
      trimmed.length >= 3 &&
      trimmed.length <= 90 &&
      !/^\d+$/.test(trimmed) &&
      !trimmed.endsWith(".")
    ) {
      // Possibly a wrapped TOC title whose page number is on the next line
      pendingTitle = pendingTitle ? "" : trimmed;
    } else {
      pendingTitle = "";
    }
  }

  return { entries, matchedOnPage };
}

function hasMonotonicLogicalPages(entries: ParsedTocEntry[]): boolean {
  if (entries.length <= 4) return true;
  let monotonicPairs = 0;
  for (let i = 1; i < entries.length; i++) {
    if (entries[i].logicalPage >= entries[i - 1].logicalPage) {
      monotonicPairs++;
    }
  }
  return monotonicPairs / (entries.length - 1) >= 0.7;
}

/**
 * Scans the opening pages of a multi-page document (e.g. PDF) for a printed Table of Contents,
 * extracts hierarchical entries, and calibrates their physical page numbers.
 */
export function parsePrintedTocPages(
  pageLines: string[][],
  pageTexts: string[]
): TocPageParseResult | null {
  const totalPages = Math.max(pageLines.length, pageTexts.length);
  if (totalPages < 3) return null;

  const tocStartPage = findTocStartPage(pageLines, totalPages);
  if (tocStartPage === -1) return null;

  const tocPageNumbers: number[] = [];
  const rawEntries: ParsedTocEntry[] = [];
  const maxTocSpan = Math.min(totalPages, tocStartPage + 6);

  for (let p = tocStartPage; p <= maxTocSpan; p++) {
    const { entries, matchedOnPage } = extractTocEntriesFromPage(
      pageLines[p - 1] || [],
      totalPages
    );
    rawEntries.push(...entries);

    if (matchedOnPage >= 2) {
      tocPageNumbers.push(p);
    } else if (tocPageNumbers.length > 0) {
      break;
    }
  }

  if (rawEntries.length < 3 || !hasMonotonicLogicalPages(rawEntries)) {
    return null;
  }

  const { offset, matchRatio } = calibratePageOffset(
    rawEntries,
    pageTexts,
    tocPageNumbers
  );

  // Require at least some confirmation if offset != 0, or reasonable confirmation overall
  if (matchRatio < 0.25 && rawEntries.length < 5) {
    return null;
  }

  const calibratedEntries = rawEntries.map((entry) => ({
    ...entry,
    logicalPage: Math.max(1, Math.min(totalPages, entry.logicalPage + offset)),
  }));

  return {
    tocPageNumbers,
    entries: calibratedEntries,
    calibratedOffset: offset,
    matchRatio,
  };
}
