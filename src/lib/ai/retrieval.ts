import { embed, embedMany, generateText, type LanguageModel } from "ai";
import { eq, and, asc } from "drizzle-orm";
import { getDb, getSqlite, schema } from "@/db";
import { safeJsonParse } from "@/lib/utils";
import {
  createEmbeddingModelFromConfig,
  createLanguageModelFromConfig,
  getActiveEmbeddingProvider,
  getActiveFastProvider,
} from "./provider-factory";

export interface RetrievedChunk {
  id: number;
  chunkIndex?: number;
  unitIndex: number;
  unitLabel: string;
  heading: string;
  content: string;
  score: number;
  source: "fts" | "vector" | "hybrid" | "unit" | "neighbor";
}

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

function cosineSimilarity(a: Float32Array, b: Float32Array): number {
  if (a.length !== b.length || a.length === 0) return 0;
  let dot = 0;
  let magA = 0;
  let magB = 0;
  for (let i = 0; i < a.length; i++) {
    dot += a[i] * b[i];
    magA += a[i] * a[i];
    magB += b[i] * b[i];
  }
  const denom = Math.sqrt(magA) * Math.sqrt(magB);
  return denom === 0 ? 0 : dot / denom;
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

export function getChunksForUnitRange(
  documentId: string,
  startUnit: number,
  endUnit: number,
  maxChunks = 14
): RetrievedChunk[] {
  const db = getDb();
  const lo = Math.min(startUnit, endUnit);
  const hi = Math.max(startUnit, endUnit);
  const filtered = db
    .select()
    .from(schema.documentChunks)
    .where(eq(schema.documentChunks.documentId, documentId))
    .orderBy(asc(schema.documentChunks.chunkIndex))
    .all()
    .filter((c) => c.unitIndex >= lo && c.unitIndex <= hi);

  // If more chunks than maxChunks, sample evenly across the selected range
  const rows =
    filtered.length <= maxChunks
      ? filtered
      : sampleEvenly(filtered, maxChunks);

  return rows.map((r) => ({
    id: r.id,
    chunkIndex: r.chunkIndex,
    unitIndex: r.unitIndex,
    unitLabel: r.unitLabel,
    heading: r.heading,
    content: r.content,
    score: 1,
    source: "unit",
  }));
}

export function getChunksForUnit(
  documentId: string,
  unitIndex: number
): RetrievedChunk[] {
  const db = getDb();
  const rows = db
    .select()
    .from(schema.documentChunks)
    .where(
      and(
        eq(schema.documentChunks.documentId, documentId),
        eq(schema.documentChunks.unitIndex, unitIndex)
      )
    )
    .orderBy(asc(schema.documentChunks.chunkIndex))
    .all();

  return rows.map((r) => ({
    id: r.id,
    chunkIndex: r.chunkIndex,
    unitIndex: r.unitIndex,
    unitLabel: r.unitLabel,
    heading: r.heading,
    content: r.content,
    score: 1,
    source: "unit",
  }));
}

function sampleEvenly<T>(items: T[], count: number): T[] {
  if (items.length <= count) return items;
  if (count <= 1) return [items[0]];
  const result: T[] = [];
  const step = (items.length - 1) / (count - 1);
  const used = new Set<number>();
  for (let i = 0; i < count; i++) {
    const idx = Math.round(i * step);
    if (!used.has(idx) && items[idx] !== undefined) {
      used.add(idx);
      result.push(items[idx]);
    }
  }
  return result;
}

/**
 * Stratified whole-document sampling: guarantees even coverage across units
 * from beginning to end of a document instead of biasing toward early title matches.
 */
export function getStratifiedDocumentChunks(
  documentId: string,
  maxChunks = 16
): RetrievedChunk[] {
  const db = getDb();
  const all = db
    .select()
    .from(schema.documentChunks)
    .where(eq(schema.documentChunks.documentId, documentId))
    .orderBy(asc(schema.documentChunks.chunkIndex))
    .all();

  if (all.length === 0) return [];
  const sampled = sampleEvenly(all, maxChunks);

  return sampled.map((r) => ({
    id: r.id,
    chunkIndex: r.chunkIndex,
    unitIndex: r.unitIndex,
    unitLabel: r.unitLabel,
    heading: r.heading,
    content: r.content,
    score: 0.9,
    source: "unit",
  }));
}

/**
 * Expands top retrieved chunks with immediate neighbor chunks (±1 chunkIndex in same unit)
 * so explanations aren't truncated across chunk boundaries.
 */
export function expandWithNeighborChunks(
  documentId: string,
  chunks: RetrievedChunk[],
  maxTotal = 10
): RetrievedChunk[] {
  if (chunks.length === 0) return [];
  const db = getDb();
  const all = db
    .select({
      id: schema.documentChunks.id,
      chunkIndex: schema.documentChunks.chunkIndex,
      unitIndex: schema.documentChunks.unitIndex,
      unitLabel: schema.documentChunks.unitLabel,
      heading: schema.documentChunks.heading,
      content: schema.documentChunks.content,
    })
    .from(schema.documentChunks)
    .where(eq(schema.documentChunks.documentId, documentId))
    .orderBy(asc(schema.documentChunks.chunkIndex))
    .all();

  const byChunkIndex = new Map(all.map((r) => [r.chunkIndex, r]));
  const resultMap = new Map<number, RetrievedChunk>();

  for (const c of chunks) {
    resultMap.set(c.id, c);
  }

  // Only expand neighbors for top 3 highest-scoring chunks to stay within context budget
  for (const seed of chunks.slice(0, 3)) {
    if (resultMap.size >= maxTotal) break;
    const baseIdx =
      seed.chunkIndex ?? all.find((r) => r.id === seed.id)?.chunkIndex;
    if (baseIdx === undefined) continue;

    for (const delta of [-1, 1]) {
      if (resultMap.size >= maxTotal) break;
      const neighbor = byChunkIndex.get(baseIdx + delta);
      if (
        neighbor &&
        neighbor.unitIndex === seed.unitIndex &&
        !resultMap.has(neighbor.id)
      ) {
        resultMap.set(neighbor.id, {
          id: neighbor.id,
          chunkIndex: neighbor.chunkIndex,
          unitIndex: neighbor.unitIndex,
          unitLabel: neighbor.unitLabel,
          heading: neighbor.heading,
          content: neighbor.content,
          score: seed.score * 0.75,
          source: "neighbor",
        });
      }
    }
  }

  return Array.from(resultMap.values())
    .sort((a, b) => (a.chunkIndex ?? a.id) - (b.chunkIndex ?? b.id))
    .slice(0, maxTotal);
}

/**
 * Formats document Table of Contents into a compact structural outline for system prompts.
 */
export function formatTocOutline(tocJson: string, maxItems = 24): string {
  const items = safeJsonParse<
    Array<{ title?: string; unitIndex?: number; level?: number }>
  >(tocJson, []);
  if (!Array.isArray(items) || items.length === 0) return "";
  const sampled = sampleEvenly(
    items.filter((it) => it && it.title),
    maxItems
  );
  return sampled
    .map((it) => {
      const indent = it.level && it.level > 1 ? "  ".repeat(Math.min(2, it.level - 1)) : "";
      return `${indent}- [Mục ${it.unitIndex ?? 1}] ${String(it.title).trim().slice(0, 90)}`;
    })
    .join("\n");
}

/**
 * Rewrites a follow-up question into a standalone document search query
 * using recent conversation history and the Fast AI model.
 */
export async function rewriteQueryWithHistory(opts: {
  message: string;
  history: Array<{ role: "user" | "assistant"; content: string }>;
  documentTitle: string;
  locale: "vi" | "en";
  providerId?: string;
}): Promise<string> {
  const { message, history, documentTitle, providerId } = opts;
  if (history.length < 2) return message;

  // Heuristic: rewrite when message is relatively short or references prior context
  const lower = message.toLowerCase();
  const looksFollowUp =
    message.length < 130 ||
    /\b(nó|cái đó|cái này|ý trên|ví dụ đó|đoạn đó|kỹ hơn|rõ hơn|tiếp|tại sao vậy|it|that|this|above|more|why|how so|elaborate)\b/i.test(
      lower
    );
  if (!looksFollowUp) return message;

  const fastCfg = getActiveFastProvider(providerId);
  if (!fastCfg) return message;

  try {
    const model = createLanguageModelFromConfig(fastCfg);
    const recent = history
      .slice(-4)
      .map((m) => `${m.role === "user" ? "User" : "Tutor"}: ${m.content.slice(0, 350)}`)
      .join("\n");

    const res = await generateText({
      model,
      temperature: 0.1,
      maxOutputTokens: 120,
      prompt: `Rewrite the latest user message into a concise standalone search query (keywords & key concepts) for retrieving relevant passages from "${documentTitle}".
Preserve the original language (and key technical terms). Return ONLY the rewritten query text, nothing else.

RECENT CONVERSATION:
${recent}

LATEST USER MESSAGE:
${message}`,
    });

    const rewritten = res.text.replace(/^["']|["']$/g, "").trim();
    if (rewritten.length >= 3 && rewritten.length <= 350) {
      return rewritten;
    }
    return message;
  } catch {
    return message;
  }
}

/**
 * Hybrid retrieval: combines SQLite FTS5 BM25 (always available) + optional
 * Vector Cosine similarity (when Embedding Provider is enabled & chunks have vectors).
 */
export async function hybridRetrieve(
  documentId: string,
  query: string,
  limit = 6,
  options?: { expandNeighbors?: boolean; maxWithNeighbors?: number }
): Promise<RetrievedChunk[]> {
  const ftsResults = searchChunksFts(documentId, query, limit * 2);
  const merged = new Map<number, RetrievedChunk>();

  for (const item of ftsResults) {
    merged.set(item.id, { ...item });
  }

  // Optional vector retrieval
  const embedCfg = getActiveEmbeddingProvider();
  if (embedCfg) {
    try {
      const embedModel = createEmbeddingModelFromConfig(embedCfg);
      if (embedModel) {
        const db = getDb();
        const embeddedChunks = db
          .select()
          .from(schema.documentChunks)
          .where(eq(schema.documentChunks.documentId, documentId))
          .all()
          .filter((c) => c.embedding && c.embedding.byteLength > 0);

        if (embeddedChunks.length > 0) {
          const { embedding } = await embed({
            model: embedModel,
            value: query.slice(0, 4000),
          });
          const queryVec = new Float32Array(embedding);

          const scored = embeddedChunks
            .map((c) => {
              const buf = c.embedding as Buffer;
              const vec = new Float32Array(
                buf.buffer,
                buf.byteOffset,
                Math.floor(buf.byteLength / 4)
              );
              return {
                chunk: c,
                sim: cosineSimilarity(queryVec, vec),
              };
            })
            .sort((a, b) => b.sim - a.sim)
            .slice(0, limit * 2);

          for (const { chunk, sim } of scored) {
            if (sim <= 0.1) continue;
            const existing = merged.get(chunk.id);
            if (existing) {
              existing.score = existing.score * 0.5 + sim * 0.5 + 0.15;
              existing.source = "hybrid";
            } else {
              merged.set(chunk.id, {
                id: chunk.id,
                chunkIndex: chunk.chunkIndex,
                unitIndex: chunk.unitIndex,
                unitLabel: chunk.unitLabel,
                heading: chunk.heading,
                content: chunk.content,
                score: sim,
                source: "vector",
              });
            }
          }
        }
      }
    } catch {
      // Gracefully fall back to FTS5 results
    }
  }

  const ranked = Array.from(merged.values())
    .sort((a, b) => b.score - a.score)
    .slice(0, limit);

  if (ranked.length === 0) {
    return getStratifiedDocumentChunks(documentId, limit);
  }

  if (options?.expandNeighbors) {
    return expandWithNeighborChunks(
      documentId,
      ranked,
      options.maxWithNeighbors ?? limit + 3
    );
  }

  return ranked;
}

/**
 * Builds comprehensive whole-document context:
 * - For short/medium documents: returns stratified chunks directly.
 * - For long documents (>22k chars): runs parallel map-reduce compression across 3-5
 *   contiguous section clusters using the fast model so whole-book summaries/quizzes
 *   cover the entire document accurately while preserving [[unit:N|Label]] references.
 */
export async function buildWholeDocumentContext(opts: {
  documentId: string;
  documentTitle: string;
  mapModel?: LanguageModel;
  locale: "vi" | "en";
}): Promise<{ contextText: string; usedMapReduce: boolean; chunkCount: number }> {
  const db = getDb();
  const all = db
    .select()
    .from(schema.documentChunks)
    .where(eq(schema.documentChunks.documentId, opts.documentId))
    .orderBy(asc(schema.documentChunks.chunkIndex))
    .all();

  if (all.length === 0) {
    return { contextText: "", usedMapReduce: false, chunkCount: 0 };
  }

  const totalChars = all.reduce((sum, c) => sum + c.content.length, 0);

  // Small/medium doc: take stratified chunks up to ~16k chars directly
  if (totalChars <= 22000 || !opts.mapModel || all.length <= 16) {
    const sampled = sampleEvenly(all, Math.min(all.length, 18));
    const contextText = sampled
      .map(
        (c) =>
          `[${c.unitLabel} | unitIndex=${c.unitIndex}${c.heading ? ` | ${c.heading}` : ""}]\n${c.content}`
      )
      .join("\n\n")
      .slice(0, 16500);
    return {
      contextText,
      usedMapReduce: false,
      chunkCount: sampled.length,
    };
  }

  // Long document: split into 4 contiguous clusters and compress each cluster in parallel
  const clusterCount = Math.min(4, Math.max(3, Math.ceil(all.length / 18)));
  const clusters: Array<typeof all> = [];
  const perCluster = Math.ceil(all.length / clusterCount);
  for (let i = 0; i < all.length; i += perCluster) {
    clusters.push(all.slice(i, i + perCluster));
  }

  const lang = opts.locale === "vi" ? "Vietnamese (Tiếng Việt)" : "English";

  try {
    const clusterSummaries = await Promise.all(
      clusters.map(async (cluster, idx) => {
        const sampled = sampleEvenly(cluster, Math.min(cluster.length, 8));
        const excerpt = sampled
          .map(
            (c) =>
              `[${c.unitLabel} | unitIndex=${c.unitIndex}${c.heading ? ` | ${c.heading}` : ""}]\n${c.content}`
          )
          .join("\n\n")
          .slice(0, 9000);

        const startLabel = cluster[0].unitLabel;
        const endLabel = cluster[cluster.length - 1].unitLabel;
        const res = await generateText({
          model: opts.mapModel!,
          temperature: 0.2,
          maxOutputTokens: 700,
          prompt: `Compress this section range (${startLabel} – ${endLabel}) of "${opts.documentTitle}" in ${lang} into dense, high-signal study bullet points preserving key concepts, definitions, arguments, formulas, and exact [[unit:NUMBER|LABEL]] tags for each point.

EXCERPTS:
${excerpt}`,
        });
        return `=== PART ${idx + 1}: ${startLabel} → ${endLabel} ===\n${res.text.trim()}`;
      })
    );

    return {
      contextText: clusterSummaries.join("\n\n").slice(0, 16500),
      usedMapReduce: true,
      chunkCount: all.length,
    };
  } catch {
    const sampled = sampleEvenly(all, 18);
    const contextText = sampled
      .map(
        (c) =>
          `[${c.unitLabel} | unitIndex=${c.unitIndex}${c.heading ? ` | ${c.heading}` : ""}]\n${c.content}`
      )
      .join("\n\n")
      .slice(0, 16500);
    return {
      contextText,
      usedMapReduce: false,
      chunkCount: sampled.length,
    };
  }
}

export interface EmbeddingStats {
  totalChunks: number;
  embeddedChunks: number;
  hasEmbeddingProvider: boolean;
  providerName: string;
  embeddingModel: string;
}

export function getDocumentEmbeddingStats(documentId: string): EmbeddingStats {
  const sqlite = getSqlite();
  const row = sqlite
    .prepare(
      `SELECT
        COUNT(*) AS total,
        SUM(CASE WHEN embedding IS NOT NULL AND length(embedding) > 0 THEN 1 ELSE 0 END) AS embedded
       FROM document_chunks
       WHERE document_id = ?`
    )
    .get(documentId) as { total: number; embedded: number | null } | undefined;

  const embedProvider = getActiveEmbeddingProvider();
  return {
    totalChunks: row?.total || 0,
    embeddedChunks: row?.embedded || 0,
    hasEmbeddingProvider: Boolean(embedProvider),
    providerName: embedProvider?.name || "",
    embeddingModel: embedProvider?.embeddingModel || "",
  };
}

export async function reindexDocumentEmbeddings(
  documentId: string,
  options?: { missingOnly?: boolean }
): Promise<EmbeddingStats & { newlyEmbedded: number }> {
  const embedProvider = getActiveEmbeddingProvider();
  if (!embedProvider) {
    throw new Error(
      "Chưa cấu hình Embedding Provider. Vào Cài đặt và bật 'Dùng làm Embedding RAG' cho một provider có Embedding Model."
    );
  }
  const model = createEmbeddingModelFromConfig(embedProvider);
  if (!model) {
    throw new Error("Provider hiện tại không hỗ trợ Embedding Model.");
  }

  const db = getDb();
  const allChunks = db
    .select()
    .from(schema.documentChunks)
    .where(eq(schema.documentChunks.documentId, documentId))
    .orderBy(asc(schema.documentChunks.chunkIndex))
    .all();

  const targetChunks = options?.missingOnly
    ? allChunks.filter((c) => !c.embedding || c.embedding.byteLength === 0)
    : allChunks;

  let newlyEmbedded = 0;
  const batchSize = 24;
  for (let i = 0; i < targetChunks.length; i += batchSize) {
    const slice = targetChunks.slice(i, i + batchSize);
    const { embeddings } = await embedMany({
      model,
      values: slice.map((c) => `${c.heading}\n${c.content}`.slice(0, 6000)),
    });
    for (let j = 0; j < slice.length; j++) {
      const vec = new Float32Array(embeddings[j]);
      const buf = Buffer.from(vec.buffer);
      db.update(schema.documentChunks)
        .set({ embedding: buf })
        .where(eq(schema.documentChunks.id, slice[j].id))
        .run();
      newlyEmbedded++;
    }
  }

  return {
    ...getDocumentEmbeddingStats(documentId),
    newlyEmbedded,
  };
}
