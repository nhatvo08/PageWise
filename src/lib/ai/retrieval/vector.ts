import { embed, embedMany } from "ai";
import { and, asc, eq, inArray } from "drizzle-orm";
import { getDb, getSqlite, getVecExtensionState, schema } from "@/db";
import {
  deleteVecChunksForDocument,
  queryVecChunks,
  upsertVecChunks,
} from "@/db/vec";
import {
  createEmbeddingModelFromConfig,
  getActiveEmbeddingProvider,
  type ResolvedProviderConfig,
} from "../provider-factory";
import type { EmbeddingStats, RetrievedChunk } from "./types";

const activeReindexJobs = new Map<
  string,
  {
    promise: Promise<EmbeddingStats & { newlyEmbedded: number }>;
    missingOnly: boolean;
  }
>();

/**
 * Safely decodes a SQLite BLOB Buffer into a Float32Array even when Node's Buffer
 * pool hands out a slice whose byteOffset is not a multiple of 4.
 */
export function bufferToFloat32Array(buf: Buffer | Uint8Array): Float32Array {
  const count = Math.floor(buf.byteLength / 4);
  if (count <= 0) return new Float32Array(0);
  if (buf.byteOffset % 4 === 0) {
    return new Float32Array(buf.buffer, buf.byteOffset, count);
  }
  const aligned = new Uint8Array(count * 4);
  aligned.set(buf.subarray(0, count * 4));
  return new Float32Array(aligned.buffer);
}

export function cosineSimilarity(a: Float32Array, b: Float32Array): number {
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

function getEmbeddingProviderOptions(
  cfg: ResolvedProviderConfig,
  taskType: "RETRIEVAL_QUERY" | "RETRIEVAL_DOCUMENT"
) {
  if (cfg.providerType === "google") {
    return { google: { taskType } };
  }
  return undefined;
}

async function withRetry<T>(fn: () => Promise<T>, maxRetries = 2): Promise<T> {
  let lastErr: unknown;
  for (let attempt = 0; attempt <= maxRetries; attempt++) {
    try {
      return await fn();
    } catch (err) {
      lastErr = err;
      const msg = err instanceof Error ? err.message : String(err);
      const isTransient = /\b(429|500|502|503|504|rate.?limit|timeout|ECONNRESET)\b/i.test(
        msg
      );
      if (!isTransient || attempt === maxRetries) {
        throw err;
      }
      await new Promise((r) => setTimeout(r, 400 * Math.pow(2, attempt)));
    }
  }
  throw lastErr;
}

/**
 * Performs vector KNN search against one or more documents using `sqlite-vec` when available,
 * transparently falling back to an in-process Float32 cosine scan when the native extension is unavailable.
 */
export function searchChunksByVectorBuffer(
  documentIds: string[],
  queryVec: Float32Array,
  limit = 12,
  expectedModel = ""
): RetrievedChunk[] {
  if (documentIds.length === 0 || queryVec.length === 0 || limit <= 0) {
    return [];
  }

  const db = getDb();
  const sqlite = getSqlite();
  const vecState = getVecExtensionState();

  if (vecState.available) {
    const queryBuf = Buffer.from(
      queryVec.buffer,
      queryVec.byteOffset,
      queryVec.byteLength
    );
    const vecHits = queryVecChunks(sqlite, {
      documentIds,
      queryBuffer: queryBuf,
      dim: queryVec.length,
      limit,
      expectedModel,
    });

    if (vecHits !== null) {
      const filteredHits = vecHits.filter((h) => h.similarity > 0.12);
      if (filteredHits.length === 0) return [];

      const hitIds = filteredHits.map((h) => h.chunkId);
      const rows = db
        .select({
          id: schema.documentChunks.id,
          documentId: schema.documentChunks.documentId,
          chunkIndex: schema.documentChunks.chunkIndex,
          unitIndex: schema.documentChunks.unitIndex,
          unitLabel: schema.documentChunks.unitLabel,
          heading: schema.documentChunks.heading,
          content: schema.documentChunks.content,
          embeddingModel: schema.documentChunks.embeddingModel,
          embeddingStale: schema.documentChunks.embeddingStale,
        })
        .from(schema.documentChunks)
        .where(inArray(schema.documentChunks.id, hitIds))
        .all();

      const rowMap = new Map(rows.map((r) => [r.id, r]));
      const results: RetrievedChunk[] = [];
      for (const hit of filteredHits) {
        const chunk = rowMap.get(hit.chunkId);
        if (!chunk) continue;
        if (chunk.embeddingStale === 1) continue;
        if (
          expectedModel &&
          chunk.embeddingModel &&
          chunk.embeddingModel !== expectedModel
        ) {
          continue;
        }
        results.push({
          id: chunk.id,
          documentId: chunk.documentId,
          chunkIndex: chunk.chunkIndex,
          unitIndex: chunk.unitIndex,
          unitLabel: chunk.unitLabel,
          heading: chunk.heading,
          content: chunk.content,
          score: hit.similarity,
          source: "vector",
        });
      }
      return results;
    }
  }

  // Fallback: in-process Float32 BLOB cosine scan
  const embeddedChunks = db
    .select({
      id: schema.documentChunks.id,
      documentId: schema.documentChunks.documentId,
      chunkIndex: schema.documentChunks.chunkIndex,
      unitIndex: schema.documentChunks.unitIndex,
      unitLabel: schema.documentChunks.unitLabel,
      heading: schema.documentChunks.heading,
      content: schema.documentChunks.content,
      embedding: schema.documentChunks.embedding,
      embeddingModel: schema.documentChunks.embeddingModel,
      embeddingDim: schema.documentChunks.embeddingDim,
      embeddingStale: schema.documentChunks.embeddingStale,
    })
    .from(schema.documentChunks)
    .where(inArray(schema.documentChunks.documentId, documentIds))
    .all()
    .filter((c) => {
      if (!c.embedding || c.embedding.byteLength === 0) return false;
      if (c.embeddingStale === 1) return false;
      if (expectedModel && c.embeddingModel && c.embeddingModel !== expectedModel) {
        return false;
      }
      return true;
    });

  if (embeddedChunks.length === 0) return [];

  return embeddedChunks
    .map((c) => {
      const vec = bufferToFloat32Array(c.embedding as Buffer);
      if (vec.length !== queryVec.length) {
        return { chunk: c, sim: 0 };
      }
      return {
        chunk: c,
        sim: cosineSimilarity(queryVec, vec),
      };
    })
    .sort((a, b) => b.sim - a.sim)
    .slice(0, limit)
    .filter(({ sim }) => sim > 0.12)
    .map(({ chunk, sim }) => ({
      id: chunk.id,
      documentId: chunk.documentId,
      chunkIndex: chunk.chunkIndex,
      unitIndex: chunk.unitIndex,
      unitLabel: chunk.unitLabel,
      heading: chunk.heading,
      content: chunk.content,
      score: sim,
      source: "vector" as const,
    }));
}

export async function searchChunksVectorAcrossDocs(
  documentIds: string[],
  query: string,
  limit = 12
): Promise<RetrievedChunk[]> {
  if (documentIds.length === 0) return [];
  const embedCfg = getActiveEmbeddingProvider();
  if (!embedCfg) return [];

  try {
    const embedModel = createEmbeddingModelFromConfig(embedCfg);
    if (!embedModel) return [];

    const sqlite = getSqlite();
    const placeholders = documentIds.map(() => "?").join(", ");
    const countRow = sqlite
      .prepare(
        `SELECT COUNT(*) AS cnt
         FROM document_chunks
         WHERE document_id IN (${placeholders})
           AND embedding IS NOT NULL
           AND length(embedding) > 0
           AND embedding_stale = 0
           AND (? = '' OR embedding_model = '' OR embedding_model = ?)`
      )
      .get(
        ...documentIds,
        embedCfg.embeddingModel,
        embedCfg.embeddingModel
      ) as { cnt: number } | undefined;

    if (!countRow || countRow.cnt === 0) return [];

    const { embedding } = await embed({
      model: embedModel,
      value: query.slice(0, 4000),
      providerOptions: getEmbeddingProviderOptions(embedCfg, "RETRIEVAL_QUERY"),
      abortSignal: AbortSignal.timeout(15_000),
    });

    const queryVec = new Float32Array(embedding);
    return searchChunksByVectorBuffer(
      documentIds,
      queryVec,
      limit,
      embedCfg.embeddingModel
    );
  } catch (err) {
    console.warn("[PageWise Vector Search]", err instanceof Error ? err.message : err);
    return [];
  }
}

export async function searchChunksVector(
  documentId: string,
  query: string,
  limit = 12
): Promise<RetrievedChunk[]> {
  return searchChunksVectorAcrossDocs([documentId], query, limit);
}

export function getDocumentEmbeddingStats(documentId: string): EmbeddingStats {
  const sqlite = getSqlite();
  const embedProvider = getActiveEmbeddingProvider();
  const activeModel = embedProvider?.embeddingModel || "";

  const row = sqlite
    .prepare(
      `SELECT
        COUNT(*) AS total,
        SUM(
          CASE
            WHEN embedding IS NOT NULL AND length(embedding) > 0
              AND embedding_stale = 0
              AND (? = '' OR embedding_model = '' OR embedding_model = ?)
            THEN 1 ELSE 0
          END
        ) AS embedded,
        SUM(
          CASE
            WHEN embedding IS NOT NULL AND length(embedding) > 0
              AND (
                embedding_stale = 1
                OR (? != '' AND embedding_model != '' AND embedding_model != ?)
              )
            THEN 1 ELSE 0
          END
        ) AS stale
       FROM document_chunks
       WHERE document_id = ?`
    )
    .get(activeModel, activeModel, activeModel, activeModel, documentId) as
    | { total: number; embedded: number | null; stale: number | null }
    | undefined;

  const vecState = getVecExtensionState();
  return {
    totalChunks: row?.total || 0,
    embeddedChunks: row?.embedded || 0,
    staleChunks: row?.stale || 0,
    hasEmbeddingProvider: Boolean(embedProvider),
    providerName: embedProvider?.name || "",
    embeddingModel: activeModel,
    vectorBackend: vecState.available ? "sqlite-vec" : "js-blob",
    sqliteVecVersion: vecState.version,
  };
}

export function markDocumentEmbeddingsStale(documentId: string): void {
  const db = getDb();
  const sqlite = getSqlite();
  db.update(schema.documentChunks)
    .set({ embeddingStale: 1 })
    .where(eq(schema.documentChunks.documentId, documentId))
    .run();
  deleteVecChunksForDocument(sqlite, documentId);
}

async function runReindexDocumentEmbeddings(
  documentId: string,
  options?: { missingOnly?: boolean }
): Promise<EmbeddingStats & { newlyEmbedded: number }> {
  const embedProvider = getActiveEmbeddingProvider();
  if (!embedProvider) {
    throw new Error(
      "No active embedding provider configured. Enable 'Use for Embedding RAG' on a provider with an embedding model in Settings."
    );
  }
  const model = createEmbeddingModelFromConfig(embedProvider);
  if (!model) {
    throw new Error("The active provider does not support embeddings.");
  }

  const db = getDb();
  const sqlite = getSqlite();
  const allChunks = db
    .select({
      id: schema.documentChunks.id,
      heading: schema.documentChunks.heading,
      content: schema.documentChunks.content,
      embedding: schema.documentChunks.embedding,
      embeddingModel: schema.documentChunks.embeddingModel,
      embeddingStale: schema.documentChunks.embeddingStale,
    })
    .from(schema.documentChunks)
    .where(eq(schema.documentChunks.documentId, documentId))
    .orderBy(asc(schema.documentChunks.chunkIndex))
    .all();

  const targetChunks = options?.missingOnly
    ? allChunks.filter(
        (c) =>
          !c.embedding ||
          c.embedding.byteLength === 0 ||
          c.embeddingStale === 1 ||
          (c.embeddingModel !== "" &&
            c.embeddingModel !== embedProvider.embeddingModel)
      )
    : allChunks;

  let newlyEmbedded = 0;
  const batchSize = 24;
  const vecAvailable = getVecExtensionState().available;
  const writeBatch = sqlite.transaction(
    (
      items: Array<{ id: number; buf: Buffer; dim: number; now: number }>,
      original: typeof targetChunks
    ): number => {
      const updatedItems: Array<{ id: number; buf: Buffer; dim: number; now: number }> = [];
      for (const [index, item] of items.entries()) {
        const res = db
          .update(schema.documentChunks)
          .set({
            embedding: item.buf,
            embeddingModel: embedProvider.embeddingModel,
            embeddingDim: item.dim,
            embeddingUpdatedAt: item.now,
            embeddingStale: 0,
          })
          .where(and(
            eq(schema.documentChunks.id, item.id),
            eq(schema.documentChunks.heading, original[index].heading),
            eq(schema.documentChunks.content, original[index].content)
          ))
          .run();
        if (res.changes > 0) {
          updatedItems.push(item);
        }
      }
      if (vecAvailable && updatedItems.length > 0) {
        upsertVecChunks(
          sqlite,
          updatedItems.map((item) => ({
            chunkId: item.id,
            documentId,
            embedding: item.buf,
            dim: item.dim,
          })),
          embedProvider.embeddingModel
        );
      }
      return updatedItems.length;
    }
  );

  for (let i = 0; i < targetChunks.length; i += batchSize) {
    const slice = targetChunks.slice(i, i + batchSize);
    const { embeddings } = await withRetry(() =>
      embedMany({
        model,
        values: slice.map((c) => `${c.heading}\n${c.content}`.slice(0, 6000)),
        providerOptions: getEmbeddingProviderOptions(
          embedProvider,
          "RETRIEVAL_DOCUMENT"
        ),
        abortSignal: AbortSignal.timeout(30_000),
      })
    );

    if (!Array.isArray(embeddings) || embeddings.length !== slice.length) {
      throw new Error(
        `Embedding provider returned ${Array.isArray(embeddings) ? embeddings.length : 0} vectors for ${slice.length} chunks`
      );
    }

    const now = Date.now();
    const updates: Array<{ id: number; buf: Buffer; dim: number; now: number }> = [];
    for (let j = 0; j < slice.length; j++) {
      const rawVec = embeddings[j];
      if (!Array.isArray(rawVec) || rawVec.length === 0) {
        throw new Error("Embedding provider returned an empty vector");
      }
      const vec = new Float32Array(rawVec.length);
      for (let k = 0; k < rawVec.length; k++) {
        const val = Number(rawVec[k]);
        if (!Number.isFinite(val)) {
          throw new Error("Embedding provider returned non-finite vector values");
        }
        vec[k] = val;
      }
      updates.push({
        id: slice[j].id,
        buf: Buffer.from(vec.buffer, vec.byteOffset, vec.byteLength),
        dim: vec.length,
        now,
      });
    }

    const written = writeBatch(updates, slice);
    newlyEmbedded += written;
    // Document was deleted mid-reindex; stop immediately instead of issuing more upstream calls.
    if (written === 0) {
      break;
    }
  }

  return {
    ...getDocumentEmbeddingStats(documentId),
    newlyEmbedded,
  };
}

export async function reindexDocumentEmbeddings(
  documentId: string,
  options?: { missingOnly?: boolean }
): Promise<EmbeddingStats & { newlyEmbedded: number }> {
  const missingOnly = Boolean(options?.missingOnly);
  const existing = activeReindexJobs.get(documentId);
  if (existing) {
    if (!missingOnly && existing.missingOnly) {
      // Wait for the in-flight partial job, then run a full reindex
      await existing.promise.catch(() => {});
      return reindexDocumentEmbeddings(documentId, { missingOnly: false });
    }
    return existing.promise;
  }

  const job = runReindexDocumentEmbeddings(documentId, options).finally(() => {
    const cur = activeReindexJobs.get(documentId);
    if (cur && cur.promise === job) {
      activeReindexJobs.delete(documentId);
    }
  });
  activeReindexJobs.set(documentId, { promise: job, missingOnly });
  return job;
}
