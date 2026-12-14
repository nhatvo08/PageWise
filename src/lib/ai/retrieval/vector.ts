import { embed, embedMany } from "ai";
import { asc, eq } from "drizzle-orm";
import { getDb, getSqlite, schema } from "@/db";
import {
  createEmbeddingModelFromConfig,
  getActiveEmbeddingProvider,
} from "../provider-factory";
import type { EmbeddingStats, RetrievedChunk } from "./types";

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

export async function searchChunksVector(
  documentId: string,
  query: string,
  limit = 12
): Promise<RetrievedChunk[]> {
  const embedCfg = getActiveEmbeddingProvider();
  if (!embedCfg) return [];

  try {
    const embedModel = createEmbeddingModelFromConfig(embedCfg);
    if (!embedModel) return [];

    const db = getDb();
    const embeddedChunks = db
      .select()
      .from(schema.documentChunks)
      .where(eq(schema.documentChunks.documentId, documentId))
      .all()
      .filter((c) => c.embedding && c.embedding.byteLength > 0);

    if (embeddedChunks.length === 0) return [];

    const { embedding } = await embed({
      model: embedModel,
      value: query.slice(0, 4000),
    });
    const queryVec = new Float32Array(embedding);

    return embeddedChunks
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
      .slice(0, limit)
      .filter(({ sim }) => sim > 0.1)
      .map(({ chunk, sim }) => ({
        id: chunk.id,
        chunkIndex: chunk.chunkIndex,
        unitIndex: chunk.unitIndex,
        unitLabel: chunk.unitLabel,
        heading: chunk.heading,
        content: chunk.content,
        score: sim,
        source: "vector" as const,
      }));
  } catch {
    return [];
  }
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
