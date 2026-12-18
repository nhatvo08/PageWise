import type { TocItem, TocSource } from "../types";
import { cleanHeadingTitle } from "./patterns";
import type { DocumentGenre, HeadingCandidate } from "./types";

/**
 * Infers the dominant document genre from matched heading patterns so level mapping
 * reflects domain conventions (e.g., VN legal Phần > Chương > Mục > Điều).
 */
export function inferDocumentGenre(candidates: HeadingCandidate[]): DocumentGenre {
  const scores: Record<DocumentGenre, number> = {
    academic: 0,
    legal_vn: 0,
    technical: 0,
    literary: 0,
    general: 0,
  };

  for (const c of candidates) {
    const hint = c.pattern?.genreHint;
    if (hint) {
      scores[hint] += c.pattern?.confidence || 0.5;
    }
  }

  // Legal VN has distinctive keywords; prioritize if clearly present
  if (scores.legal_vn >= 1.5) return "legal_vn";

  let best: DocumentGenre = "general";
  let bestScore = 0;
  for (const [genre, score] of Object.entries(scores) as [DocumentGenre, number][]) {
    if (genre !== "general" && score > bestScore) {
      best = genre;
      bestScore = score;
    }
  }
  return bestScore >= 1.0 ? best : "general";
}

/**
 * Adjusts raw heading levels based on genre rules (e.g., VN Legal: Phần=1, Chương=2 if Phần exists,
 * Mục=3, Tiểu mục/Điều=4; or Chương=1, Mục=2, Điều=3 if no Phần).
 */
export function applyGenreLevels(
  candidates: HeadingCandidate[],
  genre: DocumentGenre
): HeadingCandidate[] {
  if (genre !== "legal_vn") return candidates;

  const hasPart = candidates.some((c) => c.pattern?.category === "legal_part");
  const hasChapter = candidates.some((c) => c.pattern?.category === "legal_chapter");
  const hasSection = candidates.some((c) => c.pattern?.category === "legal_section");

  return candidates.map((c) => {
    const cat = c.pattern?.category;
    if (!cat) return c;
    let level = c.rawLevel;
    if (cat === "legal_part") {
      level = 1;
    } else if (cat === "legal_chapter") {
      level = hasPart ? 2 : 1;
    } else if (cat === "legal_section") {
      level = (hasPart ? 1 : 0) + (hasChapter ? 1 : 0) + 1;
    } else if (cat === "legal_subsection") {
      level = (hasPart ? 1 : 0) + (hasChapter ? 1 : 0) + (hasSection ? 1 : 0) + 1;
    } else if (cat === "legal_article") {
      const base = (hasPart ? 1 : 0) + (hasChapter ? 1 : 0) + (hasSection ? 1 : 0);
      level = Math.min(4, Math.max(1, base + 1));
    } else if (cat === "appendix") {
      level = 1;
    }
    return { ...c, rawLevel: Math.min(4, Math.max(1, level)) };
  });
}

/**
 * Compresses skipped heading levels (e.g., [1, 4] -> [1, 2], [2, 3, 5] -> [1, 2, 3])
 * while keeping levels strictly within 1..4 and preventing illegal jumps > +1.
 */
export function normalizeTocLevels(items: TocItem[]): TocItem[] {
  if (items.length === 0) return [];

  const distinctLevels = Array.from(new Set(items.map((i) => i.level))).sort(
    (a, b) => a - b
  );
  const levelMap = new Map<number, number>();
  distinctLevels.forEach((rawLvl, idx) => {
    levelMap.set(rawLvl, Math.min(4, idx + 1));
  });

  const normalized: TocItem[] = [];
  let prevLevel = 0;

  for (const item of items) {
    let mapped = levelMap.get(item.level) ?? Math.min(4, Math.max(1, item.level));
    // Never jump deeper than prevLevel + 1 (keeps tree hierarchy well-formed)
    if (prevLevel > 0 && mapped > prevLevel + 1) {
      mapped = Math.min(4, prevLevel + 1);
    }
    if (prevLevel === 0 && mapped > 1) {
      mapped = 1;
    }
    prevLevel = mapped;
    normalized.push({
      ...item,
      level: mapped,
    });
  }

  return normalized;
}

/**
 * Converts heading candidates into a deduplicated, normalized TocItem[] list (level 1..4).
 */
export function buildNormalizedToc(
  candidates: HeadingCandidate[],
  idPrefix: string,
  defaultSource: TocSource = "structure"
): TocItem[] {
  if (candidates.length === 0) return [];

  const genre = inferDocumentGenre(candidates);
  const leveled = applyGenreLevels(candidates, genre);

  const deduped: TocItem[] = [];
  const seenOnUnit = new Set<string>();

  for (const c of leveled) {
    const title = cleanHeadingTitle(c.title).slice(0, 140);
    if (!title) continue;

    const dedupeKey = `${c.unitIndex}::${title.toLowerCase()}`;
    if (seenOnUnit.has(dedupeKey)) continue;
    seenOnUnit.add(dedupeKey);

    deduped.push({
      id: `${idPrefix}-${deduped.length + 1}`,
      title,
      unitIndex: Math.max(1, c.unitIndex),
      level: Math.min(4, Math.max(1, c.rawLevel)),
      source: c.source || defaultSource,
      ...(c.anchor ? { anchor: c.anchor } : {}),
    });
  }

  return normalizeTocLevels(deduped);
}

/**
 * Detects repeated running headers/footers across pages of a paginated document (e.g., PDF).
 * Lines appearing in the top 2 or bottom 2 lines of >= 30% of pages (at least 3 pages) are flagged.
 */
export function detectRepeatedHeadersFooters(pageLines: string[][]): Set<string> {
  const repeated = new Set<string>();
  const totalPages = pageLines.length;
  if (totalPages < 4) return repeated;

  const counts = new Map<string, number>();
  const normalizeEdge = (line: string) =>
    line
      .replace(/\d+/g, "#")
      .replace(/\s+/g, " ")
      .trim()
      .toLowerCase();

  for (const lines of pageLines) {
    if (lines.length === 0) continue;
    const edgeSet = new Set<string>();
    const top = lines.slice(0, 2);
    const bottom = lines.slice(-2);
    for (const l of [...top, ...bottom]) {
      const key = normalizeEdge(l);
      if (key.length >= 3 && key.length <= 120) {
        edgeSet.add(key);
      }
    }
    for (const key of edgeSet) {
      counts.set(key, (counts.get(key) || 0) + 1);
    }
  }

  const threshold = Math.max(3, Math.ceil(totalPages * 0.3));
  for (const [key, count] of counts.entries()) {
    if (count >= threshold) {
      repeated.add(key);
    }
  }

  return repeated;
}

export function normalizeEdgeLineKey(line: string): string {
  return line
    .replace(/\d+/g, "#")
    .replace(/\s+/g, " ")
    .trim()
    .toLowerCase();
}

/**
 * Builds a hierarchical active heading path for every unitIndex 1..totalUnits
 * (e.g. "Chương 2: Học sâu › 2.1 Lan truyền ngược") so chunks, search, and AI Studio
 * always receive rich structural context.
 */
export function buildActiveHeadingPaths(
  totalUnits: number,
  toc: TocItem[]
): Map<number, string> {
  const paths = new Map<number, string>();
  const total = Math.max(1, totalUnits);
  if (toc.length === 0) return paths;

  const byUnit = new Map<number, TocItem[]>();
  for (const item of toc) {
    // Skip synthetic fallback labels like "Trang 5" or "Page 5"
    if (/^(?:trang|page)\s+\d+$/i.test(item.title.trim())) continue;
    const list = byUnit.get(item.unitIndex);
    if (list) list.push(item);
    else byUnit.set(item.unitIndex, [item]);
  }

  // Stack of active headings by level (1..4)
  const stack: Array<{ level: number; title: string }> = [];

  for (let u = 1; u <= total; u++) {
    const unitItems = byUnit.get(u);
    if (unitItems && unitItems.length > 0) {
      for (const item of unitItems) {
        const cleanTitle = item.title
          .replace(/^(?:trang|page)\s+\d+\s*[·:-]\s*/i, "")
          .trim();
        if (!cleanTitle) continue;
        while (stack.length > 0 && stack[stack.length - 1].level >= item.level) {
          stack.pop();
        }
        stack.push({ level: item.level, title: cleanTitle });
      }
    }

    if (stack.length > 0) {
      // Keep last 2 levels to stay concise for chunk headers
      const tail = stack.slice(-2).map((s) => s.title);
      paths.set(u, tail.join(" › ").slice(0, 180));
    }
  }

  return paths;
}
