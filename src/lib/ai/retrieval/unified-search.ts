import { getSqlite } from "@/db";
import { resolveSetting } from "@/features/settings/server";
import {
  parseHighlightSemantics,
  type HighlightColor,
  type HighlightSemanticRole,
} from "@/contracts";
import { extractBestMatchingSnippet } from "./rerank";

export type UnifiedEntityType =
  | "chunk"
  | "highlight"
  | "note"
  | "flashcard"
  | "concept";

export interface UnifiedSearchInput {
  query: string;
  documentId?: string;
  courseId?: string;
  entityTypes?: UnifiedEntityType[];
  highlightRole?: HighlightSemanticRole;
  limit?: number;
}

export interface UnifiedSearchHit {
  id: string;
  entityType: UnifiedEntityType;
  documentId: string | null;
  documentTitle: string;
  title: string;
  snippet: string;
  unitIndex: number | null;
  unitLabel: string;
  score: number;
  meta?: {
    color?: HighlightColor;
    highlightRole?: HighlightSemanticRole;
    cardType?: string;
    masteryTier?: string;
    noteId?: string;
  };
}

export interface UnifiedSearchResult {
  hits: UnifiedSearchHit[];
  elapsedMs: number;
  countsByType: Record<UnifiedEntityType, number>;
}

const ALL_TYPES: readonly UnifiedEntityType[] = [
  "chunk",
  "highlight",
  "note",
  "flashcard",
  "concept",
];

function stripDiacritics(input: string): string {
  return input
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .replace(/đ/g, "d")
    .replace(/Đ/g, "D");
}

function buildFtsMatch(rawQuery: string): string {
  const tokens = rawQuery
    .toLowerCase()
    .replace(/[^\p{L}\p{N}\s]+/gu, " ")
    .split(/\s+/)
    .map((t) => t.trim())
    .filter((t) => t.length >= 2)
    .slice(0, 10);

  if (tokens.length === 0) return "";
  return tokens
    .map((tok) => {
      const safe = tok.replace(/"/g, "");
      if (safe.startsWith("d") && !safe.startsWith("đ")) {
        return `("${safe}"* OR "đ${safe.slice(1)}"*)`;
      }
      return `"${safe}"*`;
    })
    .join(" OR ");
}

function lexicalScore(haystack: string, queryTokens: string[], rawQueryLower: string): number {
  const lower = haystack.toLowerCase();
  const norm = stripDiacritics(lower);
  let score = 0;

  if (lower.includes(rawQueryLower)) {
    score += 3.0;
  } else if (norm.includes(stripDiacritics(rawQueryLower))) {
    score += 2.2;
  }

  let matched = 0;
  for (const tok of queryTokens) {
    if (lower.includes(tok)) {
      matched += 1;
      score += 0.9;
    } else if (norm.includes(stripDiacritics(tok))) {
      matched += 1;
      score += 0.65;
    }
  }
  if (queryTokens.length > 0 && matched === queryTokens.length) {
    score += 1.2;
  }
  return score;
}

function resolveScopedDocumentIds(
  sqlite: ReturnType<typeof getSqlite>,
  documentId?: string,
  courseId?: string
): string[] | null {
  if (documentId) return [documentId];
  if (!courseId) return null;
  const rows = sqlite
    .prepare(`SELECT document_id AS documentId FROM course_documents WHERE course_id = ?`)
    .all(courseId) as Array<{ documentId: string }>;
  return rows.map((r) => r.documentId);
}

/**
 * Synchronous, 0-AI unified search across Document Chunks (FTS5), Highlights,
 * Notes, Flashcards, and Concepts. Designed to complete in < 50ms.
 */
export function unifiedOfflineSearch(input: UnifiedSearchInput): UnifiedSearchResult {
  const started = performance.now();
  const sqlite = getSqlite();
  const rawQuery = input.query.trim();
  const limit = Math.max(1, Math.min(50, input.limit ?? 20));
  const enabledTypes = new Set<UnifiedEntityType>(
    input.entityTypes?.length ? input.entityTypes : ALL_TYPES
  );

  const countsByType: Record<UnifiedEntityType, number> = {
    chunk: 0,
    highlight: 0,
    note: 0,
    flashcard: 0,
    concept: 0,
  };

  if (!rawQuery && !input.highlightRole) {
    return { hits: [], elapsedMs: 0, countsByType };
  }

  const scopedDocIds = resolveScopedDocumentIds(sqlite, input.documentId, input.courseId);
  if (scopedDocIds && scopedDocIds.length === 0) {
    return { hits: [], elapsedMs: Math.round(performance.now() - started), countsByType };
  }

  const docRows = sqlite
    .prepare(`SELECT id, title FROM documents`)
    .all() as Array<{ id: string; title: string }>;
  const docTitleById = new Map(docRows.map((d) => [d.id, d.title]));

  const rawQueryLower = rawQuery.toLowerCase();
  const queryTokens = rawQueryLower
    .replace(/[^\p{L}\p{N}\s]+/gu, " ")
    .split(/\s+/)
    .filter((t) => t.length >= 2)
    .slice(0, 10);
  const likePattern = `%${rawQueryLower}%`;
  const perEntityCap = Math.max(6, Math.min(20, limit));
  const hits: UnifiedSearchHit[] = [];

  const docInClause = (col: string) =>
    scopedDocIds
      ? ` AND ${col} IN (${scopedDocIds.map(() => "?").join(", ")})`
      : "";
  const docParams = scopedDocIds ?? [];

  const ctx = {
    input, sqlite, docTitleById, rawQuery, rawQueryLower, queryTokens, likePattern,
    perEntityCap, docInClause, docParams, hits, countsByType,
  };
  if (enabledTypes.has("chunk") && rawQuery) searchChunks(ctx);
  if (enabledTypes.has("highlight")) searchHighlights(ctx);
  if (enabledTypes.has("note") && rawQuery) searchNotes(ctx);
  if (enabledTypes.has("flashcard") && rawQuery) searchFlashcards(ctx);
  if (enabledTypes.has("concept") && rawQuery) searchConcepts(ctx);

  hits.sort((a, b) => b.score - a.score);
  const elapsedMs = Math.round((performance.now() - started) * 100) / 100;

  return {
    hits: hits.slice(0, limit),
    elapsedMs,
    countsByType,
  };
}

interface SearchContext {
  input: UnifiedSearchInput;
  sqlite: ReturnType<typeof getSqlite>;
  docTitleById: Map<string, string>;
  rawQuery: string;
  rawQueryLower: string;
  queryTokens: string[];
  likePattern: string;
  perEntityCap: number;
  docInClause: (column: string) => string;
  docParams: string[];
  hits: UnifiedSearchHit[];
  countsByType: UnifiedSearchResult["countsByType"];
}

function searchChunks(ctx: SearchContext) {
  const { sqlite, docTitleById, rawQuery, perEntityCap, docInClause, docParams, hits, countsByType } = ctx;
  const ftsMatch = buildFtsMatch(rawQuery);
  if (ftsMatch) {
    try {
      const chunkRows = sqlite
        .prepare(
          `SELECT c.id, c.document_id AS documentId, c.unit_index AS unitIndex,
                  c.unit_label AS unitLabel, c.heading, c.content,
                  bm25(document_chunks_fts, 2.0, 1.0) AS rank
           FROM document_chunks_fts f
           JOIN document_chunks c ON c.id = f.rowid
           WHERE document_chunks_fts MATCH ?${docInClause("c.document_id")}
           ORDER BY rank ASC
           LIMIT ?`
        )
        .all(ftsMatch, ...docParams, perEntityCap) as Array<{
        id: number;
        documentId: string;
        unitIndex: number;
        unitLabel: string;
        heading: string;
        content: string;
        rank: number;
      }>;

      for (let i = 0; i < chunkRows.length; i++) {
        const r = chunkRows[i];
        const score = 3.2 / (1 + i * 0.2 + Math.max(0, r.rank + 10) * 0.01);
        hits.push({
          id: `chunk-${r.id}`,
          entityType: "chunk",
          documentId: r.documentId,
          documentTitle: docTitleById.get(r.documentId) || "",
          title: r.heading || r.unitLabel || `Unit ${r.unitIndex}`,
          snippet:
            extractBestMatchingSnippet(r.content, rawQuery, 180) ||
            r.content.slice(0, 180),
          unitIndex: r.unitIndex,
          unitLabel: r.unitLabel || `#${r.unitIndex}`,
          score,
        });
        countsByType.chunk++;
      }
    } catch {
      // Ignore FTS parse edge cases
    }
  }
}

function searchHighlights(ctx: SearchContext) {
  const { input, sqlite, docTitleById, rawQuery, rawQueryLower, queryTokens, docInClause, docParams, hits, countsByType } = ctx;
  const semantics = parseHighlightSemantics(
    resolveSetting("highlightSemanticsJson", { documentId: input.documentId }).value
  );
  const matchingColors = input.highlightRole
    ? (Object.keys(semantics) as HighlightColor[]).filter(
        (c) => semantics[c].role === input.highlightRole
      )
    : null;

  const colorClause =
    matchingColors && matchingColors.length > 0
      ? ` AND color IN (${matchingColors.map(() => "?").join(", ")})`
      : "";
  const colorParams = matchingColors ?? [];

  const hlRows = sqlite
    .prepare(
      `SELECT id, document_id AS documentId, color, selected_text AS selectedText,
              note, unit_index AS unitIndex, unit_label AS unitLabel
       FROM highlights
       WHERE 1=1${docInClause("document_id")}${colorClause}
       ORDER BY updated_at DESC
       LIMIT 200`
    )
    .all(...docParams, ...colorParams) as Array<{
    id: string;
    documentId: string;
    color: HighlightColor;
    selectedText: string;
    note: string;
    unitIndex: number;
    unitLabel: string;
  }>;

  for (const h of hlRows) {
    const combined = `${h.selectedText} ${h.note}`;
    const score = rawQuery
      ? lexicalScore(combined, queryTokens, rawQueryLower)
      : 2.0;
    if (score <= 0) continue;
    hits.push({
      id: `hl-${h.id}`,
      entityType: "highlight",
      documentId: h.documentId,
      documentTitle: docTitleById.get(h.documentId) || "",
      title: h.note.trim() || h.selectedText.slice(0, 80),
      snippet: h.selectedText.slice(0, 180),
      unitIndex: h.unitIndex,
      unitLabel: h.unitLabel || `#${h.unitIndex}`,
      score: score + 0.35,
      meta: {
        color: h.color,
        highlightRole: semantics[h.color]?.role ?? "key_point",
      },
    });
    countsByType.highlight++;
  }
}

function searchNotes(ctx: SearchContext) {
  const { sqlite, docTitleById, rawQuery, rawQueryLower, queryTokens, likePattern, perEntityCap, docInClause, docParams, hits, countsByType } = ctx;
  const noteRows = sqlite
    .prepare(
      `SELECT id, document_id AS documentId, title, content, tags_json AS tagsJson,
              unit_index AS unitIndex, unit_label AS unitLabel
       FROM notes
       WHERE (LOWER(title) LIKE ? OR LOWER(content) LIKE ? OR LOWER(tags_json) LIKE ?)${docInClause("document_id")}
       ORDER BY updated_at DESC
       LIMIT ?`
    )
    .all(likePattern, likePattern, likePattern, ...docParams, perEntityCap) as Array<{
    id: string;
    documentId: string | null;
    title: string;
    content: string;
    tagsJson: string;
    unitIndex: number | null;
    unitLabel: string;
  }>;

  for (const n of noteRows) {
    const score = lexicalScore(`${n.title} ${n.tagsJson} ${n.content}`, queryTokens, rawQueryLower);
    if (score <= 0) continue;
    hits.push({
      id: `note-${n.id}`,
      entityType: "note",
      documentId: n.documentId,
      documentTitle: n.documentId ? docTitleById.get(n.documentId) || "" : "Vault",
      title: n.title || "Untitled Note",
      snippet:
        extractBestMatchingSnippet(n.content, rawQuery, 180) ||
        n.content.slice(0, 180),
      unitIndex: n.unitIndex,
      unitLabel: n.unitLabel || "",
      score: score + 0.4,
      meta: { noteId: n.id },
    });
    countsByType.note++;
  }
}

function searchFlashcards(ctx: SearchContext) {
  const { sqlite, docTitleById, rawQueryLower, queryTokens, likePattern, perEntityCap, docInClause, docParams, hits, countsByType } = ctx;
  const cardRows = sqlite
    .prepare(
      `SELECT id, document_id AS documentId, front, back, card_type AS cardType,
              unit_index AS unitIndex, unit_label AS unitLabel
       FROM flashcards
       WHERE (LOWER(front) LIKE ? OR LOWER(back) LIKE ?)${docInClause("document_id")}
       ORDER BY created_at DESC
       LIMIT ?`
    )
    .all(likePattern, likePattern, ...docParams, perEntityCap) as Array<{
    id: string;
    documentId: string;
    front: string;
    back: string;
    cardType: string;
    unitIndex: number;
    unitLabel: string;
  }>;

  for (const c of cardRows) {
    const score = lexicalScore(`${c.front} ${c.back}`, queryTokens, rawQueryLower);
    if (score <= 0) continue;
    hits.push({
      id: `card-${c.id}`,
      entityType: "flashcard",
      documentId: c.documentId,
      documentTitle: docTitleById.get(c.documentId) || "",
      title: c.front.slice(0, 96),
      snippet: c.back.slice(0, 180),
      unitIndex: c.unitIndex,
      unitLabel: c.unitLabel || `#${c.unitIndex}`,
      score: score + 0.25,
      meta: { cardType: c.cardType },
    });
    countsByType.flashcard++;
  }
}

function searchConcepts(ctx: SearchContext) {
  const { sqlite, docTitleById, rawQueryLower, queryTokens, likePattern, perEntityCap, docInClause, docParams, hits, countsByType } = ctx;
  const conceptRows = sqlite
    .prepare(
      `SELECT id, document_id AS documentId, title, short_definition AS shortDefinition,
              source_quote AS sourceQuote, mastery_tier AS masteryTier,
              unit_index AS unitIndex, unit_label AS unitLabel
       FROM concepts
       WHERE (LOWER(title) LIKE ? OR LOWER(short_definition) LIKE ? OR LOWER(source_quote) LIKE ?)${docInClause("document_id")}
       ORDER BY updated_at DESC
       LIMIT ?`
    )
    .all(likePattern, likePattern, likePattern, ...docParams, perEntityCap) as Array<{
    id: string;
    documentId: string;
    title: string;
    shortDefinition: string;
    sourceQuote: string;
    masteryTier: string;
    unitIndex: number;
    unitLabel: string;
  }>;

  for (const cp of conceptRows) {
    const score = lexicalScore(
      `${cp.title} ${cp.shortDefinition} ${cp.sourceQuote}`,
      queryTokens,
      rawQueryLower
    );
    if (score <= 0) continue;
    hits.push({
      id: `concept-${cp.id}`,
      entityType: "concept",
      documentId: cp.documentId,
      documentTitle: docTitleById.get(cp.documentId) || "",
      title: cp.title,
      snippet: (cp.shortDefinition || cp.sourceQuote).slice(0, 180),
      unitIndex: cp.unitIndex,
      unitLabel: cp.unitLabel || `#${cp.unitIndex}`,
      score: score + 0.45,
      meta: { masteryTier: cp.masteryTier },
    });
    countsByType.concept++;
  }
}
