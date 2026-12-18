import { asc, eq } from "drizzle-orm";
import { getDb, schema } from "@/db";

export interface ExactSearchUnitHit {
  unitIndex: number;
  unitLabel: string;
  heading: string;
  matchCount: number;
  snippets: string[];
}

export interface ExactSearchResponse {
  mode: "exact";
  query: string;
  totalMatches: number;
  truncated: boolean;
  hits: ExactSearchUnitHit[];
}

const MAX_TOTAL_MATCHES = 500;
const MAX_SNIPPETS_PER_UNIT = 20;

/**
 * Joins consecutive chunks belonging to the same unit while trimming overlapping
 * boundary text introduced by sliding-window chunking so matches are not double-counted.
 */
export function mergeOverlappingUnitChunks(chunks: string[]): string {
  if (chunks.length === 0) return "";
  let combined = chunks[0];

  for (let i = 1; i < chunks.length; i++) {
    const next = chunks[i];
    if (!next) continue;

    const maxOverlap = Math.min(260, combined.length, next.length);
    let overlap = 0;

    // Look for longest suffix of `combined` matching prefix of `next` (min 12 chars to avoid accidental tiny overlap)
    for (let len = maxOverlap; len >= 12; len--) {
      if (combined.endsWith(next.slice(0, len))) {
        overlap = len;
        break;
      }
    }

    if (overlap > 0) {
      combined += next.slice(overlap);
    } else {
      combined += "\n" + next;
    }
  }

  return combined;
}

/**
 * Finds all normalized-whitespace, case-insensitive substring occurrences in `text`
 * and extracts readable context snippets around each hit.
 */
export function findExactMatchesInText(
  text: string,
  query: string,
  maxMatches = 60
): { count: number; snippets: string[] } {
  const cleanNeedle = query.replace(/\s+/g, " ").trim().toLowerCase();
  if (!cleanNeedle || !text) return { count: 0, snippets: [] };

  const normalized = text.replace(/\s+/g, " ").trim();
  const lower = normalized.toLowerCase();

  let count = 0;
  const snippets: string[] = [];
  let from = 0;

  while (count < maxMatches) {
    const idx = lower.indexOf(cleanNeedle, from);
    if (idx === -1) break;
    count += 1;

    if (snippets.length < MAX_SNIPPETS_PER_UNIT) {
      const start = Math.max(0, idx - 48);
      const end = Math.min(normalized.length, idx + cleanNeedle.length + 72);
      const prefix = start > 0 ? "…" : "";
      const suffix = end < normalized.length ? "…" : "";
      snippets.push(`${prefix}${normalized.slice(start, end)}${suffix}`);
    }

    from = idx + Math.max(1, cleanNeedle.length);
  }

  return { count, snippets };
}

export function searchDocumentExact(
  documentId: string,
  query: string,
  maxTotalMatches = MAX_TOTAL_MATCHES
): ExactSearchResponse {
  const cleanQuery = query.replace(/\s+/g, " ").trim();
  if (!cleanQuery) {
    return {
      mode: "exact",
      query: "",
      totalMatches: 0,
      truncated: false,
      hits: [],
    };
  }

  const db = getDb();
  const rows = db
    .select({
      unitIndex: schema.documentChunks.unitIndex,
      unitLabel: schema.documentChunks.unitLabel,
      heading: schema.documentChunks.heading,
      content: schema.documentChunks.content,
    })
    .from(schema.documentChunks)
    .where(eq(schema.documentChunks.documentId, documentId))
    .orderBy(
      asc(schema.documentChunks.unitIndex),
      asc(schema.documentChunks.chunkIndex)
    )
    .all();

  // Group chunks by unitIndex in ascending order
  const unitGroups = new Map<
    number,
    { unitLabel: string; heading: string; chunks: string[] }
  >();

  for (const row of rows) {
    const existing = unitGroups.get(row.unitIndex);
    if (existing) {
      existing.chunks.push(row.content);
      if (!existing.heading && row.heading) existing.heading = row.heading;
    } else {
      unitGroups.set(row.unitIndex, {
        unitLabel: row.unitLabel || `Mục ${row.unitIndex}`,
        heading: row.heading || "",
        chunks: [row.content],
      });
    }
  }

  const hits: ExactSearchUnitHit[] = [];
  let totalMatches = 0;
  let truncated = false;

  for (const [unitIndex, group] of unitGroups.entries()) {
    if (truncated) break;
    const remaining = Math.max(0, maxTotalMatches - totalMatches);

    const mergedText = mergeOverlappingUnitChunks(group.chunks);
    const { count, snippets } = findExactMatchesInText(
      mergedText,
      cleanQuery,
      remaining + 1
    );

    if (count > remaining) truncated = true;
    if (count > 0 && remaining > 0) {
      const capped = Math.min(count, remaining);
      totalMatches += capped;
      hits.push({
        unitIndex,
        unitLabel: group.unitLabel,
        heading: group.heading,
        matchCount: capped,
        snippets: snippets.slice(0, capped),
      });
    }
  }

  return {
    mode: "exact",
    query: cleanQuery,
    totalMatches,
    truncated,
    hits,
  };
}
