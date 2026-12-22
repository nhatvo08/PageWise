import { embedMany } from "ai";
import { and, asc, eq } from "drizzle-orm";
import { getDb, getSqlite, getVecExtensionState, schema } from "@/db";
import { deleteVecChunksForDocument, upsertVecChunks } from "@/db/vec";
import { createEmbeddingModelFromConfig, getActiveEmbeddingProvider } from "../provider-factory";
import type { EmbeddingStats, RetrievedChunk } from "./types";
import { searchChunksVectorAcrossDocs, getEmbeddingProviderOptions } from "./vector-search";
export {
  bufferToFloat32Array, cosineSimilarity, searchChunksByVectorBuffer,
  searchChunksVectorAcrossDocs,
} from "./vector-search";

const activeReindexJobs = new Map<
  string,
  {
    promise: Promise<EmbeddingStats & { newlyEmbedded: number }>;
    missingOnly: boolean;
  }
>();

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
