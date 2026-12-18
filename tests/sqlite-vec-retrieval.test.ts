import { describe, it, expect, beforeEach, afterEach } from "vitest";
import fs from "fs";
import os from "os";
import path from "path";
import Database from "better-sqlite3";
import { eq } from "drizzle-orm";
import { getDb, getSqlite, getVecExtensionState, resetDbForTests, schema } from "@/db";
import {
  deleteVecChunksForDocument,
  ensureVecChunksTable,
  tryLoadSqliteVec,
  upsertVecChunks,
} from "@/db/vec";
import { ingestDocument } from "@/lib/adapters";
import {
  getDocumentEmbeddingStats,
  searchChunksByVectorBuffer,
} from "@/lib/ai/retrieval";

// Determine native availability without touching the app DB so the suite still
// runs cleanly on platforms where sqlite-vec cannot be loaded.
const nativeVecAvailable = (() => {
  if (process.env.PAGEWISE_DISABLE_SQLITE_VEC === "1") return false;
  try {
    const probe = new Database(":memory:");
    const state = tryLoadSqliteVec(probe);
    probe.close();
    return state.available;
  } catch {
    return false;
  }
})();

function toBuf(arr: number[]): Buffer {
  const f32 = new Float32Array(arr);
  return Buffer.from(f32.buffer, f32.byteOffset, f32.byteLength);
}

describe("sqlite-vec vector retrieval & graceful JS BLOB fallback", () => {
  let tmpDir: string;
  const origDisable = process.env.PAGEWISE_DISABLE_SQLITE_VEC;

  beforeEach(() => {
    tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), "pagewise-vec-"));
    process.env.PAGEWISE_DATA_DIR = tmpDir;
    delete process.env.PAGEWISE_DISABLE_SQLITE_VEC;
    resetDbForTests();
  });

  afterEach(() => {
    if (origDisable === undefined) {
      delete process.env.PAGEWISE_DISABLE_SQLITE_VEC;
    } else {
      process.env.PAGEWISE_DISABLE_SQLITE_VEC = origDisable;
    }
    resetDbForTests();
    fs.rmSync(tmpDir, { recursive: true, force: true });
  });

  it.skipIf(!nativeVecAvailable)("indexes and queries single-doc & cross-doc KNN via sqlite-vec (with automatic backfill & dim switching)", async () => {
    const docA = await ingestDocument({
      buffer: Buffer.from(
        "# Doc A\n\n## Section 1\nNeural networks learn hierarchical features.\n\n## Section 2\nSpaced repetition strengthens long-term memory.",
        "utf8"
      ),
      fileName: "doc_a.md",
    });
    const docB = await ingestDocument({
      buffer: Buffer.from(
        "# Doc B\n\n## Section 1\nBackpropagation computes gradients through the chain rule.",
        "utf8"
      ),
      fileName: "doc_b.md",
    });

    const vecState = getVecExtensionState();
    expect(vecState.available).toBe(true);
    expect(vecState.version).toBeTruthy();

    const db = getDb();
    const sqlite = getSqlite();

    const chunksA = db
      .select()
      .from(schema.documentChunks)
      .where(eq(schema.documentChunks.documentId, docA.id))
      .all();
    const chunksB = db
      .select()
      .from(schema.documentChunks)
      .where(eq(schema.documentChunks.documentId, docB.id))
      .all();

    expect(chunksA.length).toBeGreaterThanOrEqual(2);
    expect(chunksB.length).toBeGreaterThanOrEqual(1);

    // Store BLOBs only (simulating upgrade from pre-sqlite-vec DB) to test automatic backfill
    db.update(schema.documentChunks)
      .set({
        embedding: toBuf([1, 0, 0, 0]),
        embeddingModel: "test-embed-v1",
        embeddingDim: 4,
        embeddingStale: 0,
      })
      .where(eq(schema.documentChunks.id, chunksA[0].id))
      .run();

    db.update(schema.documentChunks)
      .set({
        embedding: toBuf([0, 1, 0, 0]),
        embeddingModel: "test-embed-v1",
        embeddingDim: 4,
        embeddingStale: 0,
      })
      .where(eq(schema.documentChunks.id, chunksA[1].id))
      .run();

    db.update(schema.documentChunks)
      .set({
        embedding: toBuf([0.92, 0.39, 0, 0]),
        embeddingModel: "test-embed-v1",
        embeddingDim: 4,
        embeddingStale: 0,
      })
      .where(eq(schema.documentChunks.id, chunksB[0].id))
      .run();

    // 1. Single-doc KNN via sqlite-vec
    const singleHits = searchChunksByVectorBuffer(
      [docA.id],
      new Float32Array([0.98, 0.05, 0, 0]),
      5,
      "test-embed-v1"
    );
    expect(singleHits.length).toBeGreaterThanOrEqual(1);
    expect(singleHits[0].id).toBe(chunksA[0].id);
    expect(singleHits[0].score).toBeGreaterThan(0.95);

    // 2. Cross-doc KNN via sqlite-vec partition key IN (...)
    const crossHits = searchChunksByVectorBuffer(
      [docA.id, docB.id],
      new Float32Array([1, 0, 0, 0]),
      5,
      "test-embed-v1"
    );
    expect(crossHits.map((h) => h.documentId)).toContain(docA.id);
    expect(crossHits.map((h) => h.documentId)).toContain(docB.id);

    // 3. Embedding stats reports sqlite-vec backend
    const stats = getDocumentEmbeddingStats(docA.id);
    expect(stats.vectorBackend).toBe("sqlite-vec");

    // 4. Dimension switch cleanly recreates vec_document_chunks
    expect(ensureVecChunksTable(sqlite, 8)).toBe(true);
    expect(
      upsertVecChunks(sqlite, [
        {
          chunkId: chunksA[0].id,
          documentId: docA.id,
          embedding: toBuf([1, 0, 0, 0, 0, 0, 0, 0]),
          dim: 8,
        },
      ])
    ).toBe(true);

    // 5. Document deletion cleanup
    deleteVecChunksForDocument(sqlite, docA.id);
    const remaining = sqlite
      .prepare("SELECT COUNT(*) AS cnt FROM vec_document_chunks WHERE document_id = ?")
      .get(docA.id) as { cnt: number };
    expect(remaining.cnt).toBe(0);
  });

  it("falls back transparently to JS Float32 BLOB scan when sqlite-vec is disabled", async () => {
    process.env.PAGEWISE_DISABLE_SQLITE_VEC = "1";
    resetDbForTests();

    const doc = await ingestDocument({
      buffer: Buffer.from(
        "# Fallback Test\n\n## Alpha\nQuantum entanglement links particle states.\n\n## Beta\nPhotosynthesis converts sunlight into chemical energy.",
        "utf8"
      ),
      fileName: "fallback.md",
    });

    expect(getVecExtensionState().available).toBe(false);
    expect(getDocumentEmbeddingStats(doc.id).vectorBackend).toBe("js-blob");

    const db = getDb();
    const chunks = db
      .select()
      .from(schema.documentChunks)
      .where(eq(schema.documentChunks.documentId, doc.id))
      .all();

    db.update(schema.documentChunks)
      .set({
        embedding: toBuf([0, 0, 1, 0]),
        embeddingModel: "fallback-model",
        embeddingDim: 4,
        embeddingStale: 0,
      })
      .where(eq(schema.documentChunks.id, chunks[0].id))
      .run();

    db.update(schema.documentChunks)
      .set({
        embedding: toBuf([0, 0, 0, 1]),
        embeddingModel: "fallback-model",
        embeddingDim: 4,
        embeddingStale: 0,
      })
      .where(eq(schema.documentChunks.id, chunks[1].id))
      .run();

    const hits = searchChunksByVectorBuffer(
      [doc.id],
      new Float32Array([0, 0, 0.99, 0.01]),
      5,
      "fallback-model"
    );
    expect(hits).toHaveLength(1);
    expect(hits[0].id).toBe(chunks[0].id);
  });

  it.skipIf(!nativeVecAvailable)("drops stale sqlite-vec rows when the embedding model changes with the same dimension", async () => {
    const doc = await ingestDocument({
      buffer: Buffer.from(
        "# Model Switch\n\n## Alpha\nFirst indexed section for model switch testing.\n\n## Beta\nSecond indexed section.",
        "utf8"
      ),
      fileName: "model-switch.md",
    });
    const db = getDb();
    const sqlite = getSqlite();
    const chunks = db
      .select()
      .from(schema.documentChunks)
      .where(eq(schema.documentChunks.documentId, doc.id))
      .all();
    expect(chunks.length).toBeGreaterThanOrEqual(2);

    db.update(schema.documentChunks)
      .set({
        embedding: toBuf([1, 0, 0, 0]),
        embeddingModel: "model-v1",
        embeddingDim: 4,
        embeddingStale: 0,
      })
      .where(eq(schema.documentChunks.id, chunks[0].id))
      .run();

    const v1Hits = searchChunksByVectorBuffer(
      [doc.id],
      new Float32Array([1, 0, 0, 0]),
      5,
      "model-v1"
    );
    expect(v1Hits[0]?.id).toBe(chunks[0].id);

    // Same dimension, different model: old vectors must not be reused.
    expect(ensureVecChunksTable(sqlite, 4, "model-v2")).toBe(true);
    expect(
      searchChunksByVectorBuffer(
        [doc.id],
        new Float32Array([1, 0, 0, 0]),
        5,
        "model-v2"
      )
    ).toHaveLength(0);

    db.update(schema.documentChunks)
      .set({ embeddingModel: "model-v2" })
      .where(eq(schema.documentChunks.id, chunks[0].id))
      .run();
    const v2Hits = searchChunksByVectorBuffer(
      [doc.id],
      new Float32Array([1, 0, 0, 0]),
      5,
      "model-v2"
    );
    expect(v2Hits[0]?.id).toBe(chunks[0].id);
  });
});
