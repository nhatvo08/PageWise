import { createRequire } from "node:module";
import type Database from "better-sqlite3";

export interface VecExtensionState {
  available: boolean;
  version: string | null;
  error: string | null;
}

const VEC_DIM_SETTING_KEY = "vec_embedding_dim";
const VEC_MODEL_SETTING_KEY = "vec_embedding_model";
const VEC_TABLE_NAME = "vec_document_chunks";

function hasTable(sqlite: Database.Database, name: string): boolean {
  const row = sqlite
    .prepare(
      "SELECT name FROM sqlite_master WHERE type = 'table' AND name = ?"
    )
    .get(name) as { name: string } | undefined;
  return Boolean(row);
}

function getStoredVecDim(sqlite: Database.Database): number {
  if (!hasTable(sqlite, "app_settings")) return 0;
  const row = sqlite
    .prepare("SELECT value FROM app_settings WHERE key = ?")
    .get(VEC_DIM_SETTING_KEY) as { value: string } | undefined;
  const parsed = Number(row?.value || 0);
  return Number.isInteger(parsed) && parsed > 0 ? parsed : 0;
}

function setStoredVecDim(sqlite: Database.Database, dim: number): void {
  if (!hasTable(sqlite, "app_settings")) return;
  sqlite
    .prepare(
      `INSERT INTO app_settings (key, value, updated_at)
       VALUES (?, ?, ?)
       ON CONFLICT(key) DO UPDATE SET value = excluded.value, updated_at = excluded.updated_at`
    )
    .run(VEC_DIM_SETTING_KEY, String(dim), Date.now());
}

function getStoredVecModel(sqlite: Database.Database): string {
  if (!hasTable(sqlite, "app_settings")) return "";
  const row = sqlite
    .prepare("SELECT value FROM app_settings WHERE key = ?")
    .get(VEC_MODEL_SETTING_KEY) as { value: string } | undefined;
  return row?.value || "";
}

function setStoredVecModel(sqlite: Database.Database, model: string): void {
  if (!hasTable(sqlite, "app_settings")) return;
  sqlite
    .prepare(
      `INSERT INTO app_settings (key, value, updated_at)
       VALUES (?, ?, ?)
       ON CONFLICT(key) DO UPDATE SET value = excluded.value, updated_at = excluded.updated_at`
    )
    .run(VEC_MODEL_SETTING_KEY, model, Date.now());
}

/**
 * Attempts to dynamically load `sqlite-vec` into the active `better-sqlite3` connection.
 * Never throws: if unavailable on the host OS/runtime (or disabled via env for tests),
 * returns `{ available: false }` so vector retrieval transparently falls back to JS BLOB scan.
 */
export function tryLoadSqliteVec(sqlite: Database.Database): VecExtensionState {
  if (process.env.PAGEWISE_DISABLE_SQLITE_VEC === "1") {
    return {
      available: false,
      version: null,
      error: "Disabled via PAGEWISE_DISABLE_SQLITE_VEC=1",
    };
  }

  try {
    const nodeRequire = createRequire(import.meta.url);
    const sqliteVec = nodeRequire("sqlite-vec") as {
      load: (db: Database.Database) => void;
    };
    sqliteVec.load(sqlite);
    const row = sqlite.prepare("SELECT vec_version() AS version").get() as
      | { version?: string }
      | undefined;
    return {
      available: true,
      version: row?.version || "unknown",
      error: null,
    };
  } catch (err) {
    const message = err instanceof Error ? err.message : String(err);
    return {
      available: false,
      version: null,
      error: message,
    };
  }
}

/**
 * Ensures the `vec_document_chunks` virtual table exists with the requested embedding dimension.
 * If the user switches embedding models to a different dimension, drops and recreates the table cleanly.
 */
export function ensureVecChunksTable(
  sqlite: Database.Database,
  dim: number,
  expectedModel = ""
): boolean {
  const safeDim = Math.floor(dim);
  if (!Number.isInteger(safeDim) || safeDim <= 0 || safeDim > 8192) {
    return false;
  }

  const tableExists = hasTable(sqlite, VEC_TABLE_NAME);
  const currentDim = getStoredVecDim(sqlite);
  const currentModel = getStoredVecModel(sqlite);
  const modelCompatible =
    !expectedModel || currentModel === expectedModel;

  if (tableExists && currentDim === safeDim && modelCompatible) {
    return true;
  }

  try {
    if (tableExists) {
      sqlite.exec(`DROP TABLE IF EXISTS ${VEC_TABLE_NAME}`);
    }
    sqlite.exec(
      `CREATE VIRTUAL TABLE ${VEC_TABLE_NAME} USING vec0(
        chunk_id integer primary key,
        document_id text partition key,
        embedding float[${safeDim}] distance_metric=cosine
      )`
    );
    setStoredVecDim(sqlite, safeDim);
    setStoredVecModel(sqlite, expectedModel);
    return true;
  } catch (err) {
    console.warn(
      "[PageWise sqlite-vec] Failed to initialize vec_document_chunks:",
      err instanceof Error ? err.message : err
    );
    return false;
  }
}

export function upsertVecChunks(
  sqlite: Database.Database,
  items: Array<{ chunkId: number; documentId: string; embedding: Buffer; dim: number }>,
  expectedModel = ""
): boolean {
  if (items.length === 0) return true;
  const dim = items[0].dim;
  if (!ensureVecChunksTable(sqlite, dim, expectedModel)) return false;

  const delStmt = sqlite.prepare(
    `DELETE FROM ${VEC_TABLE_NAME} WHERE chunk_id = ?`
  );
  const insStmt = sqlite.prepare(
    `INSERT INTO ${VEC_TABLE_NAME} (chunk_id, document_id, embedding) VALUES (?, ?, ?)`
  );

  try {
    for (const item of items) {
      if (item.dim !== dim) continue;
      if (item.embedding.byteLength !== dim * 4) continue;
      const key = BigInt(item.chunkId);
      delStmt.run(key);
      insStmt.run(key, item.documentId, item.embedding);
    }
    return true;
  } catch (err) {
    console.warn(
      "[PageWise sqlite-vec] Failed to upsert vectors:",
      err instanceof Error ? err.message : err
    );
    return false;
  }
}

export function deleteVecChunksForDocument(
  sqlite: Database.Database,
  documentId: string
): void {
  if (!hasTable(sqlite, VEC_TABLE_NAME)) return;
  try {
    sqlite
      .prepare(`DELETE FROM ${VEC_TABLE_NAME} WHERE document_id = ?`)
      .run(documentId);
  } catch {
    // Non-fatal: virtual table may be unavailable when fallback is active
  }
}

export function deleteVecChunksByIds(
  sqlite: Database.Database,
  chunkIds: number[]
): void {
  if (chunkIds.length === 0 || !hasTable(sqlite, VEC_TABLE_NAME)) return;
  try {
    const delStmt = sqlite.prepare(
      `DELETE FROM ${VEC_TABLE_NAME} WHERE chunk_id = ?`
    );
    for (const id of chunkIds) {
      delStmt.run(BigInt(id));
    }
  } catch {
    // Non-fatal
  }
}

/**
 * Ensures existing BLOB embeddings for the requested document(s) are mirrored into `vec_document_chunks`.
 * Keeps upgrades from pre-sqlite-vec databases completely seamless.
 */
export function backfillDocumentBlobsToVec(
  sqlite: Database.Database,
  documentIds: string[],
  dim: number,
  expectedModel?: string
): boolean {
  if (documentIds.length === 0) return false;
  if (!ensureVecChunksTable(sqlite, dim, expectedModel || "")) return false;

  const uniqueDocIds = Array.from(new Set(documentIds));
  const placeholders = uniqueDocIds.map(() => "?").join(", ");
  try {
    const expectedRows = sqlite
      .prepare(
        `SELECT document_id AS documentId, COUNT(*) AS cnt
         FROM document_chunks
         WHERE document_id IN (${placeholders})
           AND embedding IS NOT NULL
           AND length(embedding) = ?
           AND embedding_stale = 0
           AND (? = '' OR embedding_model = '' OR embedding_model = ?)
         GROUP BY document_id`
      )
      .all(...uniqueDocIds, dim * 4, expectedModel || "", expectedModel || "") as Array<{
      documentId: string;
      cnt: number;
    }>;

    const indexedRows = sqlite
      .prepare(
        `SELECT v.document_id AS documentId, COUNT(*) AS cnt,
                MAX(c.id IS NULL OR c.embedding IS NOT v.embedding) AS mismatch
         FROM ${VEC_TABLE_NAME} v
         LEFT JOIN document_chunks c ON c.id = v.chunk_id
           AND c.document_id = v.document_id
           AND c.embedding_stale = 0
           AND (? = '' OR c.embedding_model = '' OR c.embedding_model = ?)
         WHERE v.document_id IN (${placeholders})
         GROUP BY v.document_id`
      )
      .all(expectedModel || "", expectedModel || "", ...uniqueDocIds) as Array<{
      documentId: string;
      cnt: number;
      mismatch: number;
    }>;

    const expectedMap = new Map(expectedRows.map((r) => [r.documentId, Number(r.cnt || 0)]));
    const indexedMap = new Map(indexedRows.map((r) => [r.documentId, r]));

    const dirtyDocIds = uniqueDocIds.filter((docId) => {
      const indexed = indexedMap.get(docId);
      return indexed?.mismatch || (expectedMap.get(docId) || 0) !== (indexed?.cnt || 0);
    });
    if (dirtyDocIds.length === 0) {
      return true;
    }

    const dirtyPlaceholders = dirtyDocIds.map(() => "?").join(", ");
    const rows = sqlite
      .prepare(
        `SELECT id, document_id AS documentId, embedding, embedding_dim AS embeddingDim
         FROM document_chunks
         WHERE document_id IN (${dirtyPlaceholders})
           AND embedding IS NOT NULL
           AND length(embedding) = ?
           AND embedding_stale = 0
           AND (? = '' OR embedding_model = '' OR embedding_model = ?)`
      )
      .all(...dirtyDocIds, dim * 4, expectedModel || "", expectedModel || "") as Array<{
      id: number;
      documentId: string;
      embedding: Buffer;
      embeddingDim: number;
    }>;

    const tx = sqlite.transaction(() => {
      for (const docId of dirtyDocIds) {
        sqlite
          .prepare(`DELETE FROM ${VEC_TABLE_NAME} WHERE document_id = ?`)
          .run(docId);
      }
      if (rows.length > 0) {
        const upserted = upsertVecChunks(
          sqlite,
          rows.map((r) => ({
            chunkId: r.id,
            documentId: r.documentId,
            embedding: r.embedding,
            dim,
          })),
          expectedModel || ""
        );
        if (!upserted) {
          throw new Error("Failed to upsert vectors during backfill");
        }
      }
    });
    tx();
    return true;
  } catch (err) {
    console.warn(
      "[PageWise sqlite-vec] Backfill skipped:",
      err instanceof Error ? err.message : err
    );
    return false;
  }
}

export interface VecQueryHit {
  chunkId: number;
  documentId: string;
  similarity: number;
}

export function queryVecChunks(
  sqlite: Database.Database,
  opts: {
    documentIds: string[];
    queryBuffer: Buffer;
    dim: number;
    limit: number;
    expectedModel?: string;
  }
): VecQueryHit[] | null {
  const { documentIds, queryBuffer, dim, limit, expectedModel } = opts;
  if (documentIds.length === 0 || limit <= 0) return [];
  if (queryBuffer.byteLength !== dim * 4) return null;

  if (!backfillDocumentBlobsToVec(sqlite, documentIds, dim, expectedModel)) {
    return null;
  }

  try {
    const placeholders = documentIds.map(() => "?").join(", ");
    const rows = sqlite
      .prepare(
        `SELECT chunk_id AS chunkId, document_id AS documentId, distance
         FROM ${VEC_TABLE_NAME}
         WHERE embedding MATCH ?
           AND k = ?
           AND document_id IN (${placeholders})`
      )
      .all(queryBuffer, limit, ...documentIds) as Array<{
      chunkId: number;
      documentId: string;
      distance: number | null;
    }>;

    // Undefined cosine distance (e.g. a zero vector) requires the JS fallback.
    if (rows.some((r) => !Number.isFinite(r.distance))) return null;

    return rows.map((r) => ({
      chunkId: Number(r.chunkId),
      documentId: r.documentId,
      // Cosine distance in sqlite-vec is `1 - cosine_similarity` in [0, 2]
      similarity: Math.max(-1, Math.min(1, 1 - Number(r.distance))),
    }));
  } catch (err) {
    console.warn(
      "[PageWise sqlite-vec] KNN query failed, falling back to BLOB scan:",
      err instanceof Error ? err.message : err
    );
    return null;
  }
}
