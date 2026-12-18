import { getSqlite } from "@/db";
import type { RetrievedChunk } from "./types";

const STOPWORDS = new Set([
  // English common stopwords
  "the", "and", "for", "with", "that", "this", "from", "are", "was", "were",
  "have", "has", "had", "not", "but", "what", "which", "who", "whom", "when",
  "where", "why", "how", "can", "could", "would", "should", "will", "shall",
  "into", "onto", "upon", "about", "above", "below", "between", "through",
  "does", "did", "doing", "done", "been", "being", "than", "then", "there",
  "their", "they", "them", "these", "those", "your", "ours", "ourselves",
  "also", "just", "only", "very", "more", "most", "some", "such", "each",
  // Vietnamese common stopwords (both accented and unaccented)
  "của", "cua", "và", "va", "là", "la", "các", "cac", "những", "nhung",
  "một", "mot", "được", "duoc", "trong", "cho", "với", "voi", "này", "nay",
  "đó", "do", "khi", "như", "nhu", "từ", "tu", "về", "ve", "tại", "tai",
  "theo", "trên", "tren", "dưới", "duoi", "cũng", "cung", "đã", "da",
  "đang", "dang", "sẽ", "se", "không", "khong", "có", "co", "hay", "hoặc",
  "hoac", "nhưng", "nhung", "nếu", "neu", "thì", "thi", "vì", "vi", "nên",
  "nen", "để", "de", "rằng", "rang", "gì", "gi", "nào", "nao", "sao",
  "thế", "the", "bằng", "bang", "hơn", "hon", "rất", "rat", "mà", "ma",
  "tôi", "toi", "bạn", "ban", "hãy", "hay", "giải", "giai", "thích", "thich",
]);

function expandVietnameseDToken(token: string): string {
  const safe = token.replace(/"/g, "");
  // SQLite unicode61 remove_diacritics 2 strips vowel accents, but 'đ' does not decompose to 'd'.
  // Expand leading ASCII 'd' tokens so unaccented Vietnamese queries match 'đ' words too.
  if (safe.startsWith("d") && !safe.startsWith("đ")) {
    return `("${safe}"* OR "đ${safe.slice(1)}"*)`;
  }
  return `"${safe}"*`;
}

export function buildFtsQuery(rawQuery: string): string {
  const allTokens = rawQuery
    .toLowerCase()
    .replace(/[^\p{L}\p{N}\s]+/gu, " ")
    .split(/\s+/)
    .map((t) => t.trim())
    .filter((t) => t.length >= 2);

  if (allTokens.length === 0) return "";

  const unique: string[] = [];
  const seen = new Set<string>();
  for (const t of allTokens) {
    if (!seen.has(t)) {
      seen.add(t);
      unique.push(t);
    }
  }

  const meaningful = unique.filter((t) => !STOPWORDS.has(t));
  const selected = (meaningful.length > 0 ? meaningful : unique).slice(0, 14);

  return selected.map(expandVietnameseDToken).join(" OR ");
}

export function searchChunksFtsAcrossDocs(
  documentIds: string[],
  query: string,
  limit = 12
): RetrievedChunk[] {
  if (documentIds.length === 0 || limit <= 0) return [];
  const ftsQuery = buildFtsQuery(query);
  if (!ftsQuery) return [];

  const sqlite = getSqlite();
  const placeholders = documentIds.map(() => "?").join(", ");
  try {
    const rows = sqlite
      .prepare(
        `
        SELECT
          c.id,
          c.document_id AS documentId,
          c.chunk_index AS chunkIndex,
          c.unit_index AS unitIndex,
          c.unit_label AS unitLabel,
          c.heading,
          c.content,
          bm25(document_chunks_fts, 2.0, 1.0) AS rank
        FROM document_chunks_fts f
        JOIN document_chunks c ON c.id = f.rowid
        WHERE document_chunks_fts MATCH ?
          AND c.document_id IN (${placeholders})
        ORDER BY rank ASC
        LIMIT ?
      `
      )
      .all(ftsQuery, ...documentIds, limit) as Array<{
      id: number;
      documentId: string;
      chunkIndex: number;
      unitIndex: number;
      unitLabel: string;
      heading: string;
      content: string;
      rank: number;
    }>;

    return rows.map((r, idx) => ({
      id: r.id,
      documentId: r.documentId,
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

export function searchChunksFts(
  documentId: string,
  query: string,
  limit = 6
): RetrievedChunk[] {
  return searchChunksFtsAcrossDocs([documentId], query, limit);
}
