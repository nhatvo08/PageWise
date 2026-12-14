import { describe, it, expect, beforeEach, afterEach } from "vitest";
import Database from "better-sqlite3";
import fs from "fs";
import os from "os";
import path from "path";
import { eq } from "drizzle-orm";
import { getDb, getSqlite, resetDbForTests, schema } from "@/db";

describe("Drizzle migrations & legacy DB baseline adoption", () => {
  let tmpDir: string;

  beforeEach(() => {
    tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), "pagewise-mig-"));
    process.env.PAGEWISE_DATA_DIR = tmpDir;
    resetDbForTests();
  });

  afterEach(() => {
    resetDbForTests();
    fs.rmSync(tmpDir, { recursive: true, force: true });
  });

  it("bootstraps a brand-new SQLite database with all tables, FTS5, and Drizzle migration records", () => {
    const db = getDb();
    const sqlite = getSqlite();

    const tables = sqlite
      .prepare("SELECT name FROM sqlite_master WHERE type='table'")
      .all() as Array<{ name: string }>;
    const names = new Set(tables.map((t) => t.name));

    expect(names.has("__drizzle_migrations")).toBe(true);
    expect(names.has("documents")).toBe(true);
    expect(names.has("document_chunks")).toBe(true);
    expect(names.has("document_chunks_fts")).toBe(true);
    expect(names.has("notes")).toBe(true);
    expect(names.has("feynman_checks")).toBe(true);
    expect(names.has("flashcards")).toBe(true);
    expect(names.has("quizzes")).toBe(true);
    expect(names.has("ai_providers")).toBe(true);

    const migRows = sqlite
      .prepare('SELECT hash, created_at FROM "__drizzle_migrations"')
      .all();
    expect(migRows.length).toBeGreaterThanOrEqual(2);

    // Sanity check insert & FTS5 trigger sync
    const now = Date.now();
    db.insert(schema.documents)
      .values({
        id: "doc_fresh_1",
        title: "Fresh Doc",
        fileType: "md",
        fileName: "fresh.md",
        filePath: "fresh.md",
        createdAt: now,
        lastOpenedAt: now,
      })
      .run();
    db.insert(schema.documentChunks)
      .values({
        documentId: "doc_fresh_1",
        chunkIndex: 0,
        unitIndex: 1,
        unitLabel: "Section 1",
        heading: "Intro",
        content: "Spaced repetition with FSRS algorithm",
      })
      .run();

    const ftsHits = sqlite
      .prepare(
        "SELECT rowid FROM document_chunks_fts WHERE document_chunks_fts MATCH ?"
      )
      .all('"FSRS"*');
    expect(ftsHits.length).toBe(1);
  });

  it("safely adopts an existing pre-Drizzle legacy database without data loss", () => {
    const dbPath = path.join(tmpDir, "pagewise.db");
    const legacy = new Database(dbPath);
    // Simulate a legacy DB created before Drizzle migrations existed (missing optional columns too)
    legacy.exec(`
      CREATE TABLE documents (
        id TEXT PRIMARY KEY,
        title TEXT NOT NULL,
        author TEXT DEFAULT '',
        file_type TEXT NOT NULL,
        file_name TEXT NOT NULL,
        file_path TEXT NOT NULL,
        file_size INTEGER NOT NULL DEFAULT 0,
        source_url TEXT,
        total_units INTEGER NOT NULL DEFAULT 1,
        current_unit INTEGER NOT NULL DEFAULT 1,
        reading_progress REAL NOT NULL DEFAULT 0,
        toc_json TEXT NOT NULL DEFAULT '[]',
        rendered_json TEXT,
        tags_json TEXT NOT NULL DEFAULT '[]',
        folder TEXT NOT NULL DEFAULT '',
        created_at INTEGER NOT NULL,
        last_opened_at INTEGER NOT NULL
      );
      CREATE TABLE document_chunks (
        id INTEGER PRIMARY KEY AUTOINCREMENT,
        document_id TEXT NOT NULL REFERENCES documents(id) ON DELETE CASCADE,
        chunk_index INTEGER NOT NULL,
        unit_index INTEGER NOT NULL,
        unit_label TEXT NOT NULL,
        heading TEXT NOT NULL DEFAULT '',
        content TEXT NOT NULL,
        embedding BLOB
      );
      CREATE TABLE ai_providers (
        id TEXT PRIMARY KEY,
        name TEXT NOT NULL,
        provider_type TEXT NOT NULL,
        base_url TEXT NOT NULL DEFAULT '',
        api_key_encrypted TEXT NOT NULL DEFAULT '',
        api_key_masked TEXT NOT NULL DEFAULT '',
        model TEXT NOT NULL,
        embedding_model TEXT NOT NULL DEFAULT '',
        temperature REAL NOT NULL DEFAULT 0.4,
        max_tokens INTEGER NOT NULL DEFAULT 2048,
        is_default_chat INTEGER NOT NULL DEFAULT 0,
        is_default_embedding INTEGER NOT NULL DEFAULT 0,
        created_at INTEGER NOT NULL,
        updated_at INTEGER NOT NULL
      );
      CREATE TABLE flashcards (
        id TEXT PRIMARY KEY,
        document_id TEXT NOT NULL REFERENCES documents(id) ON DELETE CASCADE,
        highlight_id TEXT,
        front TEXT NOT NULL,
        back TEXT NOT NULL,
        unit_index INTEGER NOT NULL DEFAULT 1,
        unit_label TEXT NOT NULL DEFAULT '',
        stability REAL NOT NULL DEFAULT 0,
        difficulty REAL NOT NULL DEFAULT 0,
        scheduled_days INTEGER NOT NULL DEFAULT 0,
        reps INTEGER NOT NULL DEFAULT 0,
        lapses INTEGER NOT NULL DEFAULT 0,
        learning_steps INTEGER NOT NULL DEFAULT 0,
        state INTEGER NOT NULL DEFAULT 0,
        due_at INTEGER NOT NULL,
        last_review_at INTEGER,
        created_at INTEGER NOT NULL
      );
      CREATE TABLE summaries (
        id TEXT PRIMARY KEY,
        document_id TEXT NOT NULL REFERENCES documents(id) ON DELETE CASCADE,
        scope_key TEXT NOT NULL,
        scope_label TEXT NOT NULL,
        summary_markdown TEXT NOT NULL DEFAULT '',
        mermaid_code TEXT NOT NULL DEFAULT '',
        created_at INTEGER NOT NULL,
        updated_at INTEGER NOT NULL
      );
      INSERT INTO documents (id, title, file_type, file_name, file_path, created_at, last_opened_at)
      VALUES ('doc_legacy_1', 'Legacy Book', 'md', 'legacy.md', 'legacy.md', 1000, 1000);
    `);
    legacy.close();

    // Now open via PageWise getDb() — should adopt seamlessly
    const db = getDb();
    const sqlite = getSqlite();

    const doc = db
      .select()
      .from(schema.documents)
      .where(eq(schema.documents.id, "doc_legacy_1"))
      .get();
    expect(doc?.title).toBe("Legacy Book");

    const providerCols = (
      sqlite.prepare("PRAGMA table_info(ai_providers)").all() as Array<{ name: string }>
    ).map((c) => c.name);
    expect(providerCols).toContain("is_default_fast");

    const fcCols = (
      sqlite.prepare("PRAGMA table_info(flashcards)").all() as Array<{ name: string }>
    ).map((c) => c.name);
    expect(fcCols).toContain("card_type");

    const summaryCols = (
      sqlite.prepare("PRAGMA table_info(summaries)").all() as Array<{ name: string }>
    ).map((c) => c.name);
    expect(summaryCols).toContain("format");

    const tables = (
      sqlite.prepare("SELECT name FROM sqlite_master WHERE type='table'").all() as Array<{ name: string }>
    ).map((t) => t.name);
    expect(tables).toContain("feynman_checks");
    expect(tables).toContain("document_chunks_fts");
    expect(tables).toContain("__drizzle_migrations");
  });
});
