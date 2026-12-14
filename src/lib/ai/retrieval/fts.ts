import { getSqlite } from "@/db";
import type { RetrievedChunk } from "./types";

function buildFtsQuery(rawQuery: string): string {
  const tokens = rawQuery
    .replace(/[^\p{L}\p{N}\s]+/gu, " ")
    .split(/\s+/)
    .map((t) => t.trim())
    .filter((t) => t.length >= 2)
    .slice(0, 14);

  if (tokens.length === 0) return "";
  return tokens.map((t) => `"${t.replace(/"/g, "")}"*`).join(" OR ");
}

export function searchChunksFts(
  documentId: string,
  query: string,
  limit = 6
): RetrievedChunk[] {
  const ftsQuery = buildFtsQuery(query);
  if (!ftsQuery) return [];

  const sqlite = getSqlite();
  try {
    const rows = sqlite
      .prepare(
        `
        SELECT
          c.id,
          c.chunk_index AS chunkIndex,
          c.unit_index AS unitIndex,
          c.unit_label AS unitLabel,
          c.heading,
          c.content,
          bm25(document_chunks_fts) AS rank
        FROM document_chunks_fts f
        JOIN document_chunks c ON c.id = f.rowid
        WHERE document_chunks_fts MATCH ?
          AND c.document_id = ?
        ORDER BY rank ASC
        LIMIT ?
      `
      )
      .all(ftsQuery, documentId, limit) as Array<{
      id: number;
      chunkIndex: number;
      unitIndex: number;
      unitLabel: string;
      heading: string;
      content: string;
      rank: number;
    }>;

    return rows.map((r, idx) => ({
      id: r.id,
      chunkIndex: r.chunkIndex,
      unitIndex: r.unitIndex,
      unitLabel: r.unitLabel,
      heading: r.heading,
      content: r.content,
      score: 1 / (1 + idx * 0.25 + Math.max(0, r.rank + 10) * 0.01),
      source: "fts",
    }));
  } catch {
    return [];
  }
}
