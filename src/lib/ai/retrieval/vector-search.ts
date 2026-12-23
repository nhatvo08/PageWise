import { resolveAiTaskRuntime } from "@/features/settings/server";
import { embed } from "ai";
import { inArray } from "drizzle-orm";
import { getDb, getSqlite, getVecExtensionState, schema } from "@/db";
import { queryVecChunks } from "@/db/vec";
import {
  createEmbeddingModelFromConfig, type ResolvedProviderConfig,
} from "../provider-factory";
import type { RetrievedChunk } from "./types";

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

export function getEmbeddingProviderOptions(
  cfg: ResolvedProviderConfig,
  taskType: "RETRIEVAL_QUERY" | "RETRIEVAL_DOCUMENT"
) {
  if (cfg.providerType === "google") {
    return { google: { taskType } };
  }
  return undefined;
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
  limit = 12,courseId?:string
): Promise<RetrievedChunk[]> {
  if (documentIds.length === 0) return [];
  const embedCfg = resolveAiTaskRuntime("embedding",{courseId,documentId:documentIds.length===1?documentIds[0]:undefined}).config;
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
      maxRetries: 0,
      model: embedModel,
      value: query.slice(0, 4000),
      providerOptions: getEmbeddingProviderOptions(embedCfg, "RETRIEVAL_QUERY"),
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
