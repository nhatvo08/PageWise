import {
  findFuzzyTextOffsets,
  normalizeTextWithIndexMap,
  parseHighlightLocator,
} from "./highlight-locator";
import type { HighlightItem } from "./types";

interface TextSegment {
  node: Text;
  start: number;
  end: number;
}

const SKIP_ANCESTOR_SELECTOR =
  "script, style, svg, .katex, .mermaid-svg-host, pre, code, [data-pw-no-decorate], button, input, textarea";

/**
 * Given multiple candidate `{ start, end }` offsets in `fullText`, picks the one
 * whose surrounding prefix/suffix best matches the captured locator context.
 */
export function pickBestOffsetWithContext(
  fullText: string,
  offsets: Array<{ start: number; end: number }>,
  prefix?: string,
  suffix?: string
): { start: number; end: number } | null {
  if (offsets.length === 0) return null;
  if (offsets.length === 1 || (!prefix && !suffix)) return offsets[0];

  const cleanPrefix = (prefix || "").replace(/\s+/g, " ").trim().toLowerCase();
  const cleanSuffix = (suffix || "").replace(/\s+/g, " ").trim().toLowerCase();

  let best = offsets[0];
  let bestScore = -1;

  for (const cand of offsets) {
    let score = 0;

    if (cleanPrefix) {
      const before = fullText
        .slice(Math.max(0, cand.start - Math.max(48, cleanPrefix.length + 12)), cand.start)
        .replace(/\s+/g, " ")
        .trim()
        .toLowerCase();
      if (before.endsWith(cleanPrefix)) {
        score += 100 + cleanPrefix.length;
      } else {
        // Count longest matching suffix overlap
        const maxLen = Math.min(before.length, cleanPrefix.length);
        for (let k = maxLen; k >= 4; k--) {
          if (before.endsWith(cleanPrefix.slice(-k))) {
            score += k * 2;
            break;
          }
        }
      }
    }

    if (cleanSuffix) {
      const after = fullText
        .slice(cand.end, cand.end + Math.max(48, cleanSuffix.length + 12))
        .replace(/\s+/g, " ")
        .trim()
        .toLowerCase();
      if (after.startsWith(cleanSuffix)) {
        score += 100 + cleanSuffix.length;
      } else {
        const maxLen = Math.min(after.length, cleanSuffix.length);
        for (let k = maxLen; k >= 4; k--) {
          if (after.startsWith(cleanSuffix.slice(0, k))) {
            score += k * 2;
            break;
          }
        }
      }
    }

    if (score > bestScore) {
      bestScore = score;
      best = cand;
    }
  }

  return best;
}

/**
 * Safely unwraps all `<mark data-pw-managed="...">` elements inside `container`
 * and merges adjacent text nodes back to their clean state.
 */
export function unwrapManagedMarks(container: HTMLElement): void {
  const marks = Array.from(
    container.querySelectorAll<HTMLElement>("mark[data-pw-managed]")
  );
  if (marks.length === 0) return;

  for (let i = marks.length - 1; i >= 0; i--) {
    const mark = marks[i];
    const parent = mark.parentNode;
    if (!parent) continue;
    while (mark.firstChild) {
      parent.insertBefore(mark.firstChild, mark);
    }
    parent.removeChild(mark);
  }
  container.normalize();
}

function collectTextSegments(
  container: HTMLElement,
  skipExistingManagedKind?: "hl" | "search"
): { fullText: string; segments: TextSegment[] } {
  const doc = container.ownerDocument;
  if (!doc) return { fullText: "", segments: [] };

  const walker = doc.createTreeWalker(container, NodeFilter.SHOW_TEXT, {
    acceptNode(node) {
      const parent = node.parentElement;
      if (!parent) return NodeFilter.FILTER_REJECT;
      if (parent.closest(SKIP_ANCESTOR_SELECTOR)) {
        return NodeFilter.FILTER_REJECT;
      }
      if (
        skipExistingManagedKind &&
        parent.closest(`mark[data-pw-managed="${skipExistingManagedKind}"]`)
      ) {
        return NodeFilter.FILTER_REJECT;
      }
      return (node.nodeValue || "").length > 0
        ? NodeFilter.FILTER_ACCEPT
        : NodeFilter.FILTER_REJECT;
    },
  });

  const segments: TextSegment[] = [];
  let fullText = "";
  let current = walker.nextNode();
  while (current) {
    const textNode = current as Text;
    const val = textNode.nodeValue || "";
    const start = fullText.length;
    fullText += val;
    segments.push({ node: textNode, start, end: fullText.length });
    current = walker.nextNode();
  }

  return { fullText, segments };
}

/**
 * Non-destructively wraps `[start, end)` character offsets across one or more
 * text nodes without breaking inline element boundaries (`<strong>`, `<em>`, `<a>`).
 */
function wrapSegmentsRange(
  doc: Document,
  segments: TextSegment[],
  start: number,
  end: number,
  createMark: () => HTMLElement
): HTMLElement | null {
  const overlapping = segments.filter((s) => s.end > start && s.start < end);
  if (overlapping.length === 0) return null;

  let firstMark: HTMLElement | null = null;

  // Wrap in reverse document order so splitText offsets stay valid
  for (let i = overlapping.length - 1; i >= 0; i--) {
    const seg = overlapping[i];
    const node = seg.node;
    if (!node.isConnected) continue;

    const localStart = Math.max(0, start - seg.start);
    const localEnd = Math.min(node.data.length, end - seg.start);
    if (localEnd <= localStart) continue;

    let targetNode = node;
    if (localEnd < targetNode.data.length) {
      targetNode.splitText(localEnd);
    }
    if (localStart > 0) {
      targetNode = targetNode.splitText(localStart);
    }

    const parent = targetNode.parentNode;
    if (!parent) continue;

    const mark = createMark();
    parent.insertBefore(mark, targetNode);
    mark.appendChild(targetNode);
    firstMark = mark;
  }

  return firstMark;
}

export interface UnitDomDecorationOptions {
  highlights?: HighlightItem[];
  activeHighlightId?: string | null;
  searchQuery?: string;
  activeSearchIndexInUnit?: number;
}

export interface UnitDomDecorationResult {
  activeSearchEl: HTMLElement | null;
  searchMatchCount: number;
}

/**
 * Applies persistent highlight marks and active in-document search marks
 * to a rendered unit container (Markdown, HTML, EPUB, DOCX, PPTX).
 */
export function applyUnitDomDecorations(
  container: HTMLElement,
  options: UnitDomDecorationOptions
): UnitDomDecorationResult {
  unwrapManagedMarks(container);
  const doc = container.ownerDocument;
  if (!doc) return { activeSearchEl: null, searchMatchCount: 0 };

  const highlights = options.highlights || [];
  if (highlights.length > 0) {
    // Apply oldest-first so newer highlights sit deterministically if non-overlapping
    const ordered = [...highlights].sort((a, b) => a.createdAt - b.createdAt);
    const initial = collectTextSegments(container, "hl");
    if (initial.fullText) {
      const precomputed = normalizeTextWithIndexMap(initial.fullText);
      const resolved: Array<{ hl: HighlightItem; start: number; end: number }> = [];
      let hasOverlap = false;
      for (const hl of ordered) {
        const parsed = parseHighlightLocator(hl.locatorJson);
        const needle = (parsed?.quote?.exact || hl.selectedText || "").trim();
        if (needle.length < 2 || needle.length > 1200) continue;
        const offsets = findFuzzyTextOffsets(initial.fullText, needle, 12, precomputed);
        const chosen = pickBestOffsetWithContext(
          initial.fullText,
          offsets,
          parsed?.quote?.prefix,
          parsed?.quote?.suffix
        );
        if (!chosen) continue;
        if (!hasOverlap && resolved.some((r) => r.start < chosen.end && chosen.start < r.end)) {
          hasOverlap = true;
        }
        resolved.push({ hl, start: chosen.start, end: chosen.end });
      }

      const makeHighlightMark = (hl: HighlightItem) => {
        const hasNote = hl.note.trim().length > 0;
        const isActive = options.activeHighlightId === hl.id;
        const titleText = hasNote
          ? `${hl.selectedText.slice(0, 80)} — ${hl.note.slice(0, 120)}`
          : hl.selectedText.slice(0, 120);
        return () => {
          const mark = doc.createElement("mark");
          mark.className = `pw-hl-${hl.color}`;
          mark.setAttribute("data-pw-managed", "hl");
          mark.setAttribute("data-hl-id", hl.id);
          if (hasNote) mark.setAttribute("data-has-note", "true");
          if (isActive) mark.setAttribute("data-hl-active", "true");
          mark.title = titleText;
          return mark;
        };
      };

      if (!hasOverlap) {
        // Wrap in reverse document order on a single TreeWalker pass (O(N) instead of O(H*N))
        resolved.sort((a, b) => b.start - a.start);
        for (const item of resolved) {
          wrapSegmentsRange(doc, initial.segments, item.start, item.end, makeHighlightMark(item.hl));
        }
      } else {
        for (const hl of ordered) {
          const parsed = parseHighlightLocator(hl.locatorJson);
          const needle = (parsed?.quote?.exact || hl.selectedText || "").trim();
          if (needle.length < 2 || needle.length > 1200) continue;
          const { fullText, segments } = collectTextSegments(container, "hl");
          if (!fullText) break;
          const offsets = findFuzzyTextOffsets(fullText, needle, 12);
          const chosen = pickBestOffsetWithContext(
            fullText,
            offsets,
            parsed?.quote?.prefix,
            parsed?.quote?.suffix
          );
          if (!chosen) continue;
          wrapSegmentsRange(doc, segments, chosen.start, chosen.end, makeHighlightMark(hl));
        }
      }
    }
  }

  let activeSearchEl: HTMLElement | null = null;
  let searchMatchCount = 0;
  const cleanSearch = (options.searchQuery || "").trim();

  if (cleanSearch.length >= 2) {
    const { fullText, segments } = collectTextSegments(container, "search");
    if (fullText) {
      const offsets = findFuzzyTextOffsets(fullText, cleanSearch, 60);
      searchMatchCount = offsets.length;
      const activeIdx = options.activeSearchIndexInUnit ?? -1;

      // Wrap from last match to first match so earlier text segments stay intact
      for (let idx = offsets.length - 1; idx >= 0; idx--) {
        const { start, end } = offsets[idx];
        const isCurrent = idx === activeIdx;
        const firstEl = wrapSegmentsRange(doc, segments, start, end, () => {
          const mark = doc.createElement("mark");
          mark.className = "pw-search-match";
          mark.setAttribute("data-pw-managed", "search");
          mark.setAttribute("data-search-idx", String(idx));
          if (isCurrent) mark.setAttribute("data-search-active", "true");
          return mark;
        });
        if (isCurrent && firstEl) {
          activeSearchEl = firstEl;
        }
      }
    }
  }

  return { activeSearchEl, searchMatchCount };
}
