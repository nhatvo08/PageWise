import type { HighlightLocator, NormalizedRect } from "./types";

function clamp01(n: number): number {
  if (!Number.isFinite(n)) return 0;
  return Math.max(0, Math.min(1, Number(n.toFixed(5))));
}

/**
 * Merges adjacent or overlapping normalized rectangles that sit on the same visual line
 * so multi-span PDF text selections render as clean continuous highlight bars.
 */
export function mergeAdjacentNormalizedRects(
  rects: NormalizedRect[]
): NormalizedRect[] {
  const valid = rects
    .map((r) => ({
      x: clamp01(r.x),
      y: clamp01(r.y),
      w: clamp01(r.w),
      h: clamp01(r.h),
    }))
    .filter((r) => r.w > 0.001 && r.h > 0.001)
    .sort((a, b) => (Math.abs(a.y - b.y) > 0.008 ? a.y - b.y : a.x - b.x));

  if (valid.length <= 1) return valid;

  const merged: NormalizedRect[] = [valid[0]];
  for (let i = 1; i < valid.length; i++) {
    const prev = merged[merged.length - 1];
    const cur = valid[i];
    const sameLine =
      Math.abs(prev.y - cur.y) <= Math.max(0.008, prev.h * 0.45) &&
      Math.abs(prev.h - cur.h) <= Math.max(0.012, prev.h * 0.6);
    const closeHorizontally = cur.x <= prev.x + prev.w + 0.015;

    if (sameLine && closeHorizontally) {
      const minX = Math.min(prev.x, cur.x);
      const minY = Math.min(prev.y, cur.y);
      const maxX = Math.max(prev.x + prev.w, cur.x + cur.w);
      const maxY = Math.max(prev.y + prev.h, cur.y + cur.h);
      merged[merged.length - 1] = {
        x: clamp01(minX),
        y: clamp01(minY),
        w: clamp01(maxX - minX),
        h: clamp01(maxY - minY),
      };
    } else {
      merged.push(cur);
    }
  }

  return merged;
}

export function parseHighlightLocator(
  locatorJson: string | null | undefined
): HighlightLocator | null {
  if (!locatorJson || locatorJson === "{}") return null;
  try {
    const parsed = JSON.parse(locatorJson) as Partial<HighlightLocator>;
    if (!parsed || typeof parsed !== "object") return null;
    if (parsed.kind !== "text" && parsed.kind !== "area") return null;

    const rects = Array.isArray(parsed.rects)
      ? parsed.rects
          .filter(
            (r): r is NormalizedRect =>
              Boolean(r) &&
              typeof r.x === "number" &&
              typeof r.y === "number" &&
              typeof r.w === "number" &&
              typeof r.h === "number"
          )
          .map((r) => ({
            x: clamp01(r.x),
            y: clamp01(r.y),
            w: clamp01(r.w),
            h: clamp01(r.h),
          }))
          .filter((r) => r.w > 0 && r.h > 0)
      : undefined;

    return {
      version: 1,
      kind: parsed.kind,
      rects: rects && rects.length > 0 ? rects : undefined,
      quote:
        parsed.quote && typeof parsed.quote.exact === "string"
          ? {
              exact: parsed.quote.exact,
              prefix:
                typeof parsed.quote.prefix === "string"
                  ? parsed.quote.prefix
                  : undefined,
              suffix:
                typeof parsed.quote.suffix === "string"
                  ? parsed.quote.suffix
                  : undefined,
            }
          : undefined,
      imageAssetUrl:
        typeof parsed.imageAssetUrl === "string"
          ? parsed.imageAssetUrl
          : undefined,
    };
  } catch {
    return null;
  }
}

/**
 * Normalizes whitespace and lowercases text while maintaining an exact index map
 * back to the original string so DOM Ranges can be reconstructed accurately.
 */
export function normalizeTextWithIndexMap(raw: string): {
  normalized: string;
  indexMap: number[];
} {
  let normalized = "";
  const indexMap: number[] = [];
  let lastWasSpace = true;

  for (let i = 0; i < raw.length; i++) {
    const ch = raw[i];
    if (/\s/.test(ch)) {
      if (!lastWasSpace) {
        normalized += " ";
        indexMap.push(i);
        lastWasSpace = true;
      }
    } else {
      normalized += ch.toLowerCase();
      indexMap.push(i);
      lastWasSpace = false;
    }
  }

  if (normalized.endsWith(" ")) {
    normalized = normalized.slice(0, -1);
    indexMap.pop();
  }

  return { normalized, indexMap };
}

/**
 * Finds start/end character offsets in `haystack` matching `needle`, tolerating
 * whitespace/line-break differences (common across PDF text layers) and falling back
 * to core sub-phrases when long snippets have minor PDF hyphenation artifacts.
 */
export function findFuzzyTextOffsets(
  haystack: string,
  needle: string,
  maxMatches = 10,
  precomputed?: { normalized: string; indexMap: number[] }
): Array<{ start: number; end: number }> {
  const cleanNeedle = needle.replace(/\s+/g, " ").trim().toLowerCase();
  if (cleanNeedle.length < 2 || !haystack) return [];

  const { normalized, indexMap } = precomputed ?? normalizeTextWithIndexMap(haystack);
  if (!normalized) return [];

  const collectOffsets = (pattern: string): Array<{ start: number; end: number }> => {
    const hits: Array<{ start: number; end: number }> = [];
    let from = 0;
    while (hits.length < maxMatches) {
      const idx = normalized.indexOf(pattern, from);
      if (idx === -1) break;
      const origStart = indexMap[idx];
      const origEnd = (indexMap[idx + pattern.length - 1] ?? origStart) + 1;
      hits.push({ start: origStart, end: origEnd });
      from = idx + Math.max(1, pattern.length);
    }
    return hits;
  };

  // 1. Exact normalized match
  const exactHits = collectOffsets(cleanNeedle);
  if (exactHits.length > 0) return exactHits;

  // 2. Fallback: strip punctuation edge noise or match core sub-phrases for long citation snippets
  if (cleanNeedle.length >= 28) {
    const candidates: string[] = [];
    const words = cleanNeedle.split(" ").filter(Boolean);
    if (words.length >= 6) {
      candidates.push(words.slice(0, 8).join(" "));
      const mid = Math.floor(words.length / 2);
      candidates.push(words.slice(Math.max(0, mid - 3), mid + 4).join(" "));
      candidates.push(words.slice(-7).join(" "));
    } else {
      candidates.push(cleanNeedle.slice(0, 36));
      candidates.push(cleanNeedle.slice(-36));
    }

    for (const cand of candidates) {
      if (cand.length < 10) continue;
      const subHits = collectOffsets(cand);
      if (subHits.length > 0) {
        return subHits.slice(0, Math.min(2, maxMatches));
      }
    }
  }

  return [];
}

/**
 * Captures a resilient `HighlightLocator` from a live browser `Range` inside a unit container.
 */
export function captureSelectionLocator(
  range: Range,
  unitEl: HTMLElement | null,
  selectedText: string
): HighlightLocator {
  const quoteText = selectedText.slice(0, 1000);
  let rects: NormalizedRect[] | undefined;
  let prefix: string | undefined;
  let suffix: string | undefined;

  if (unitEl) {
    const containerRect = unitEl.getBoundingClientRect();
    if (containerRect.width > 0 && containerRect.height > 0) {
      const clientRects = Array.from(range.getClientRects());
      const normalizedRects: NormalizedRect[] = [];
      for (const r of clientRects) {
        if (r.width < 1 || r.height < 1) continue;
        normalizedRects.push({
          x: (r.left - containerRect.left) / containerRect.width,
          y: (r.top - containerRect.top) / containerRect.height,
          w: r.width / containerRect.width,
          h: r.height / containerRect.height,
        });
      }
      const merged = mergeAdjacentNormalizedRects(normalizedRects);
      if (merged.length > 0) {
        rects = merged;
      }
    }

    let anchoredByRange = false;
    const ownerDoc = unitEl.ownerDocument;
    if (
      ownerDoc &&
      unitEl.contains(range.startContainer) &&
      unitEl.contains(range.endContainer)
    ) {
      try {
        const prefixRange = ownerDoc.createRange();
        prefixRange.selectNodeContents(unitEl);
        prefixRange.setEnd(range.startContainer, range.startOffset);
        prefix = prefixRange.toString().slice(-36).trim() || undefined;

        const suffixRange = ownerDoc.createRange();
        suffixRange.selectNodeContents(unitEl);
        suffixRange.setStart(range.endContainer, range.endOffset);
        suffix = suffixRange.toString().slice(0, 36).trim() || undefined;

        anchoredByRange = true;
      } catch {
        anchoredByRange = false;
      }
    }

    if (!anchoredByRange) {
      const fullText = unitEl.textContent || "";
      const offsets = findFuzzyTextOffsets(fullText, quoteText, 1);
      if (offsets.length > 0) {
        const { start, end } = offsets[0];
        prefix =
          fullText.slice(Math.max(0, start - 36), start).trim() || undefined;
        suffix = fullText.slice(end, end + 36).trim() || undefined;
      }
    }
  }

  return {
    version: 1,
    kind: "text",
    rects,
    quote: {
      exact: quoteText,
      prefix,
      suffix,
    },
  };
}

/**
 * Resolves DOM `Range` objects inside `container` matching `needle` across multiple text nodes/spans.
 */
export function findTextRangesInContainer(
  container: HTMLElement,
  needle: string,
  maxMatches = 8
): Range[] {
  if (!container || !needle.trim()) return [];
  const doc = container.ownerDocument;
  if (!doc) return [];

  const walker = doc.createTreeWalker(container, NodeFilter.SHOW_TEXT);
  const segments: Array<{ node: Text; start: number; end: number }> = [];
  let fullText = "";
  let current = walker.nextNode();
  while (current) {
    const textNode = current as Text;
    const val = textNode.nodeValue || "";
    if (val.length > 0) {
      const start = fullText.length;
      fullText += val;
      segments.push({ node: textNode, start, end: fullText.length });
    }
    current = walker.nextNode();
  }

  if (!fullText || segments.length === 0) return [];
  const offsets = findFuzzyTextOffsets(fullText, needle, maxMatches);
  if (offsets.length === 0) return [];

  const ranges: Range[] = [];
  for (const { start, end } of offsets) {
    const startSeg = segments.find((s) => start >= s.start && start < s.end);
    const endSeg = segments.find((s) => end > s.start && end <= s.end);
    if (!startSeg || !endSeg) continue;
    try {
      const range = doc.createRange();
      range.setStart(startSeg.node, start - startSeg.start);
      range.setEnd(endSeg.node, end - endSeg.start);
      ranges.push(range);
    } catch {
      // Ignore stale range errors
    }
  }

  return ranges;
}

export function rangesToNormalizedRects(
  ranges: Range[],
  containerEl: HTMLElement
): NormalizedRect[] {
  const box = containerEl.getBoundingClientRect();
  if (box.width <= 0 || box.height <= 0) return [];

  const raw: NormalizedRect[] = [];
  for (const range of ranges) {
    for (const r of Array.from(range.getClientRects())) {
      if (r.width < 1 || r.height < 1) continue;
      raw.push({
        x: (r.left - box.left) / box.width,
        y: (r.top - box.top) / box.height,
        w: r.width / box.width,
        h: r.height / box.height,
      });
    }
  }

  return mergeAdjacentNormalizedRects(raw);
}

/**
 * Finds the DOM block matching `snippet` inside a unit element (Markdown/HTML/EPUB),
 * aligns it before the next paint and applies a brief accent pulse
 * without mutating React-managed DOM nodes.
 */
export function scrollAndFlashPassageInUnit(
  unitEl: HTMLElement,
  snippet?: string
): boolean {
  const needle = snippet?.trim();
  if (!needle || needle.length < 3) {
    unitEl.scrollIntoView({ behavior: "instant", block: "start" });
    return false;
  }

  let targetEl: HTMLElement | null = null;

  // 1. Prefer exact heading match when snippet comes from TOC anchor
  const lowerNeedle = needle.toLowerCase();
  const headings = Array.from(
    unitEl.querySelectorAll<HTMLElement>(
      "h1, h2, h3, h4, h5, h6, p > strong, p > b"
    )
  );
  const headingHit = headings.find((h) =>
    (h.textContent || "")
      .replace(/\s+/g, " ")
      .trim()
      .toLowerCase()
      .includes(lowerNeedle)
  );
  if (headingHit) {
    targetEl = headingHit;
  }

  // 2. General multi-node passage search for AI citation snippets
  if (!targetEl) {
    const ranges = findTextRangesInContainer(unitEl, needle, 1);
    if (ranges.length > 0) {
      const container = ranges[0].commonAncestorContainer;
      const baseEl =
        container.nodeType === Node.ELEMENT_NODE
          ? (container as HTMLElement)
          : container.parentElement;
      targetEl =
        (baseEl?.closest(
          "p, li, blockquote, pre, tr, h1, h2, h3, h4, h5, h6, div"
        ) as HTMLElement | null) || baseEl;
    }
  }

  if (!targetEl || targetEl === unitEl) {
    unitEl.scrollIntoView({ behavior: "instant", block: "start" });
    return false;
  }

  targetEl.scrollIntoView({ behavior: "instant", block: "center" });
  const prevOutline = targetEl.style.outline;
  const prevBg = targetEl.style.backgroundColor;
  const prevRadius = targetEl.style.borderRadius;
  const prevTransition = targetEl.style.transition;

  targetEl.style.transition = "background-color 250ms ease, outline 250ms ease";
  targetEl.style.outline = "2px solid var(--accent)";
  targetEl.style.backgroundColor = "var(--accent-soft)";
  targetEl.style.borderRadius = "6px";

  window.setTimeout(() => {
    targetEl.style.outline = prevOutline;
    targetEl.style.backgroundColor = prevBg;
    targetEl.style.borderRadius = prevRadius;
    targetEl.style.transition = prevTransition;
  }, 2400);

  return true;
}
