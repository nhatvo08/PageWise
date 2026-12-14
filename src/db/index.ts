import Database from "better-sqlite3";
import { drizzle, type BetterSQLite3Database } from "drizzle-orm/better-sqlite3";
import fs from "fs";
import path from "path";
import * as schema from "./schema";

export function getDataDir(): string {
  return process.env.PAGEWISE_DATA_DIR || path.join(process.cwd(), "data");
}

export function getUploadsDir(): string {
  const dir = path.join(getDataDir(), "uploads");
  fs.mkdirSync(dir, { recursive: true });
  return dir;
}

interface DbContainer {
  sqlite: Database.Database;
  db: BetterSQLite3Database<typeof schema>;
  dataDir: string;
}

const globalForDb = globalThis as unknown as {
  __pagewiseDb?: DbContainer;
};

function bootstrapSchema(sqlite: Database.Database): void {
  sqlite.exec(`
    PRAGMA journal_mode = WAL;
    PRAGMA synchronous = NORMAL;
    PRAGMA cache_size = -32000;
    PRAGMA temp_store = MEMORY;
    PRAGMA foreign_keys = ON;

    CREATE TABLE IF NOT EXISTS documents (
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

    CREATE TABLE IF NOT EXISTS document_chunks (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      document_id TEXT NOT NULL REFERENCES documents(id) ON DELETE CASCADE,
      chunk_index INTEGER NOT NULL,
      unit_index INTEGER NOT NULL,
      unit_label TEXT NOT NULL,
      heading TEXT NOT NULL DEFAULT '',
      content TEXT NOT NULL,
      embedding BLOB
    );
    CREATE INDEX IF NOT EXISTS idx_chunks_doc ON document_chunks(document_id);
    CREATE INDEX IF NOT EXISTS idx_chunks_doc_unit ON document_chunks(document_id, unit_index);

    CREATE VIRTUAL TABLE IF NOT EXISTS document_chunks_fts USING fts5(
      heading,
      content,
      content='document_chunks',
      content_rowid='id',
      tokenize='unicode61 remove_diacritics 0'
    );

    CREATE TRIGGER IF NOT EXISTS document_chunks_ai AFTER INSERT ON document_chunks BEGIN
      INSERT INTO document_chunks_fts(rowid, heading, content)
      VALUES (new.id, new.heading, new.content);
    END;

    CREATE TRIGGER IF NOT EXISTS document_chunks_ad AFTER DELETE ON document_chunks BEGIN
      INSERT INTO document_chunks_fts(document_chunks_fts, rowid, heading, content)
      VALUES ('delete', old.id, old.heading, old.content);
    END;

    CREATE TRIGGER IF NOT EXISTS document_chunks_au AFTER UPDATE ON document_chunks BEGIN
      INSERT INTO document_chunks_fts(document_chunks_fts, rowid, heading, content)
      VALUES ('delete', old.id, old.heading, old.content);
      INSERT INTO document_chunks_fts(rowid, heading, content)
      VALUES (new.id, new.heading, new.content);
    END;

    CREATE TABLE IF NOT EXISTS highlights (
      id TEXT PRIMARY KEY,
      document_id TEXT NOT NULL REFERENCES documents(id) ON DELETE CASCADE,
      color TEXT NOT NULL DEFAULT 'yellow',
      selected_text TEXT NOT NULL,
      note TEXT NOT NULL DEFAULT '',
      unit_index INTEGER NOT NULL DEFAULT 1,
      unit_label TEXT NOT NULL DEFAULT '',
      locator_json TEXT NOT NULL DEFAULT '{}',
      created_at INTEGER NOT NULL,
      updated_at INTEGER NOT NULL
    );
    CREATE INDEX IF NOT EXISTS idx_highlights_doc ON highlights(document_id);

    CREATE TABLE IF NOT EXISTS notes (
      id TEXT PRIMARY KEY,
      document_id TEXT NOT NULL REFERENCES documents(id) ON DELETE CASCADE,
      title TEXT NOT NULL DEFAULT '',
      content TEXT NOT NULL DEFAULT '',
      category TEXT NOT NULL DEFAULT 'general',
      tags_json TEXT NOT NULL DEFAULT '[]',
      unit_index INTEGER,
      unit_label TEXT NOT NULL DEFAULT '',
      is_pinned INTEGER NOT NULL DEFAULT 0,
      source_type TEXT NOT NULL DEFAULT 'manual',
      created_at INTEGER NOT NULL,
      updated_at INTEGER NOT NULL
    );
    CREATE INDEX IF NOT EXISTS idx_notes_doc ON notes(document_id);
    CREATE INDEX IF NOT EXISTS idx_notes_doc_unit ON notes(document_id, unit_index);

    CREATE TABLE IF NOT EXISTS chat_sessions (
      id TEXT PRIMARY KEY,
      document_id TEXT NOT NULL REFERENCES documents(id) ON DELETE CASCADE,
      title TEXT NOT NULL,
      mode TEXT NOT NULL DEFAULT 'standard',
      created_at INTEGER NOT NULL,
      updated_at INTEGER NOT NULL
    );
    CREATE INDEX IF NOT EXISTS idx_chat_sessions_doc ON chat_sessions(document_id);

    CREATE TABLE IF NOT EXISTS chat_messages (
      id TEXT PRIMARY KEY,
      session_id TEXT NOT NULL REFERENCES chat_sessions(id) ON DELETE CASCADE,
      role TEXT NOT NULL,
      content TEXT NOT NULL,
      context_snippet TEXT,
      citations_json TEXT NOT NULL DEFAULT '[]',
      created_at INTEGER NOT NULL
    );
    CREATE INDEX IF NOT EXISTS idx_chat_messages_session ON chat_messages(session_id);

    CREATE TABLE IF NOT EXISTS flashcards (
      id TEXT PRIMARY KEY,
      document_id TEXT NOT NULL REFERENCES documents(id) ON DELETE CASCADE,
      highlight_id TEXT,
      front TEXT NOT NULL,
      back TEXT NOT NULL,
      card_type TEXT NOT NULL DEFAULT 'qa',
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
    CREATE INDEX IF NOT EXISTS idx_flashcards_doc ON flashcards(document_id);
    CREATE INDEX IF NOT EXISTS idx_flashcards_due ON flashcards(due_at);

    CREATE TABLE IF NOT EXISTS quizzes (
      id TEXT PRIMARY KEY,
      document_id TEXT NOT NULL REFERENCES documents(id) ON DELETE CASCADE,
      title TEXT NOT NULL,
      scope_label TEXT NOT NULL DEFAULT '',
      questions_json TEXT NOT NULL,
      created_at INTEGER NOT NULL
    );
    CREATE INDEX IF NOT EXISTS idx_quizzes_doc ON quizzes(document_id);

    CREATE TABLE IF NOT EXISTS quiz_attempts (
      id TEXT PRIMARY KEY,
      quiz_id TEXT NOT NULL REFERENCES quizzes(id) ON DELETE CASCADE,
      answers_json TEXT NOT NULL,
      results_json TEXT NOT NULL,
      score REAL NOT NULL,
      max_score REAL NOT NULL,
      created_at INTEGER NOT NULL
    );
    CREATE INDEX IF NOT EXISTS idx_quiz_attempts_quiz ON quiz_attempts(quiz_id);

    CREATE TABLE IF NOT EXISTS summaries (
      id TEXT PRIMARY KEY,
      document_id TEXT NOT NULL REFERENCES documents(id) ON DELETE CASCADE,
      scope_key TEXT NOT NULL,
      scope_label TEXT NOT NULL,
      format TEXT NOT NULL DEFAULT 'overview',
      summary_markdown TEXT NOT NULL DEFAULT '',
      mermaid_code TEXT NOT NULL DEFAULT '',
      created_at INTEGER NOT NULL,
      updated_at INTEGER NOT NULL
    );
    CREATE INDEX IF NOT EXISTS idx_summaries_doc ON summaries(document_id);

    CREATE TABLE IF NOT EXISTS reading_logs (
      id TEXT PRIMARY KEY,
      date_key TEXT NOT NULL,
      document_id TEXT NOT NULL REFERENCES documents(id) ON DELETE CASCADE,
      duration_seconds INTEGER NOT NULL DEFAULT 0,
      units_read INTEGER NOT NULL DEFAULT 0,
      updated_at INTEGER NOT NULL
    );
    CREATE INDEX IF NOT EXISTS idx_reading_logs_date ON reading_logs(date_key);

    CREATE TABLE IF NOT EXISTS ai_providers (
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
      is_default_fast INTEGER NOT NULL DEFAULT 0,
      is_default_embedding INTEGER NOT NULL DEFAULT 0,
      created_at INTEGER NOT NULL,
      updated_at INTEGER NOT NULL
    );

    CREATE TABLE IF NOT EXISTS app_settings (
      key TEXT PRIMARY KEY,
      value TEXT NOT NULL,
      updated_at INTEGER NOT NULL
    );

    CREATE TABLE IF NOT EXISTS feynman_checks (
      id TEXT PRIMARY KEY,
      document_id TEXT NOT NULL REFERENCES documents(id) ON DELETE CASCADE,
      note_id TEXT,
      unit_index INTEGER,
      unit_label TEXT NOT NULL DEFAULT '',
      score INTEGER NOT NULL,
      verdict TEXT NOT NULL DEFAULT '',
      feedback_markdown TEXT NOT NULL DEFAULT '',
      created_at INTEGER NOT NULL
    );
    CREATE INDEX IF NOT EXISTS idx_feynman_doc ON feynman_checks(document_id);
  `);

  // Safe idempotent column migrations for existing databases
  const ensureColumn = (table: string, col: string, def: string) => {
    const cols = sqlite
      .prepare(`PRAGMA table_info(${table})`)
      .all() as Array<{ name: string }>;
    if (!cols.some((c) => c.name === col)) {
      sqlite.exec(`ALTER TABLE ${table} ADD COLUMN ${col} ${def}`);
    }
  };
  ensureColumn("ai_providers", "is_default_fast", "INTEGER NOT NULL DEFAULT 0");
  ensureColumn("flashcards", "card_type", "TEXT NOT NULL DEFAULT 'qa'");
  ensureColumn("summaries", "format", "TEXT NOT NULL DEFAULT 'overview'");
}

function initDb(): DbContainer {
  const dataDir = getDataDir();
  if (globalForDb.__pagewiseDb && globalForDb.__pagewiseDb.dataDir === dataDir) {
    return globalForDb.__pagewiseDb;
  }

  if (globalForDb.__pagewiseDb) {
    try {
      globalForDb.__pagewiseDb.sqlite.close();
    } catch {
      // ignore
    }
  }

  fs.mkdirSync(dataDir, { recursive: true });
  fs.mkdirSync(path.join(dataDir, "uploads"), { recursive: true });
  const dbPath = path.join(dataDir, "pagewise.db");
  const sqlite = new Database(dbPath);
  bootstrapSchema(sqlite);
  const db = drizzle(sqlite, { schema });

  const container: DbContainer = { sqlite, db, dataDir };
  globalForDb.__pagewiseDb = container;
  return container;
}

export function getDb() {
  return initDb().db;
}

export function getSqlite() {
  return initDb().sqlite;
}

export function resetDbForTests() {
  if (globalForDb.__pagewiseDb) {
    try {
      globalForDb.__pagewiseDb.sqlite.close();
    } catch {
      // ignore
    }
    globalForDb.__pagewiseDb = undefined;
  }
}

export { schema };
