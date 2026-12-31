import Database from "better-sqlite3";
import {
  drizzle,
  type BetterSQLite3Database,
} from "drizzle-orm/better-sqlite3";
import { migrate } from "drizzle-orm/better-sqlite3/migrator";
import crypto from "crypto";
import fs from "fs";
import path from "path";
import * as schema from "./schema";
import { tryLoadSqliteVec, type VecExtensionState } from "./vec";
import { getDataDir } from "./data-dir";

export { getDataDir };

export function getUploadsDir(): string {
  const dir = path.join(getDataDir(), "uploads");
  fs.mkdirSync(dir, { recursive: true });
  return dir;
}

export function getNoteAssetsDir(): string {
  const dir = path.join(getDataDir(), "note-assets");
  fs.mkdirSync(dir, { recursive: true });
  return dir;
}

export function getNoteAttachmentsDir(): string {
  const dir = path.join(getDataDir(), "note-attachments");
  fs.mkdirSync(dir, { recursive: true });
  return dir;
}

export function getCourseAudioDir(): string {
  const dir = path.join(getDataDir(), "course-audio");
  fs.mkdirSync(dir, { recursive: true });
  return dir;
}

/**
 * Resolves a stored document `file_path` to an existing file on disk.
 * Supports portable relative filenames (`doc_xxx.pdf`), current-OS absolute paths,
 * and legacy cross-OS absolute paths (e.g. migrating between WSL/Linux, Docker, and Windows).
 */
export function resolveUploadFilePath(
  storedPath: string | null | undefined
): string | null {
  if (!storedPath) return null;

  const trimmed = storedPath.trim();
  if (!trimmed) return null;

  const uploadsDir = getUploadsDir();
  const normalized = trimmed.replace(/\\/g, "/");
  const baseName = path.posix.basename(normalized);

  if (baseName && baseName !== "." && baseName !== "..") {
    const inUploads = path.join(uploadsDir, baseName);
    try {
      if (fs.statSync(inUploads).isFile()) {
        return inUploads;
      }
    } catch {
      // not found
    }
  }

  try {
    if (fs.statSync(trimmed).isFile()) {
      return trimmed;
    }
  } catch {
    // not found
  }

  return null;
}

interface DbContainer {
  sqlite: Database.Database;
  db: BetterSQLite3Database<typeof schema>;
  dataDir: string;
  vecState: VecExtensionState;
}

const globalForDb = globalThis as unknown as {
  __pagewiseDb?: DbContainer;
};

function resolveMigrationsFolder(): string {
  const candidates = [
    path.join(process.cwd(), "drizzle"),
    path.resolve(__dirname, "../../drizzle"),
    path.resolve(__dirname, "../../../drizzle"),
  ];
  for (const dir of candidates) {
    if (fs.existsSync(path.join(dir, "meta", "_journal.json"))) {
      return dir;
    }
  }
  throw new Error(
    `Could not locate Drizzle migrations folder (meta/_journal.json). Checked: ${candidates.join(", ")}`
  );
}

function tableExists(sqlite: Database.Database, name: string): boolean {
  const row = sqlite
    .prepare(
      "SELECT name FROM sqlite_master WHERE (type='table' OR type='view') AND name = ?"
    )
    .get(name) as { name: string } | undefined;
  return Boolean(row);
}

function ensureColumn(
  sqlite: Database.Database,
  table: string,
  col: string,
  def: string
): void {
  const cols = sqlite
    .prepare(`PRAGMA table_info(${table})`)
    .all() as Array<{ name: string }>;
  if (!cols.some((c) => c.name === col)) {
    sqlite.exec(`ALTER TABLE ${table} ADD COLUMN ${col} ${def}`);
  }
}

/**
 * Safely adopts an existing pre-Drizzle PageWise SQLite database so that
 * `0000_baseline` is recorded without failing on already-created tables,
 * while ensuring historical incremental columns/tables are present before
 * subsequent Drizzle migrations run.
 */
function adoptLegacyDatabaseIfNeeded(
  sqlite: Database.Database,
  migrationsFolder: string
): void {
  const hasDocumentsTable = tableExists(sqlite, "documents");
  const hasMigrationsTable = tableExists(sqlite, "__drizzle_migrations");
  if (!hasDocumentsTable || hasMigrationsTable) {
    return;
  }

  // Ensure any columns added during the pre-Drizzle era exist
  if (tableExists(sqlite, "ai_providers")) {
    ensureColumn(sqlite, "ai_providers", "is_default_fast", "INTEGER NOT NULL DEFAULT 0");
  }
  if (tableExists(sqlite, "flashcards")) {
    ensureColumn(sqlite, "flashcards", "card_type", "TEXT NOT NULL DEFAULT 'qa'");
  }
  if (tableExists(sqlite, "summaries")) {
    ensureColumn(sqlite, "summaries", "format", "TEXT NOT NULL DEFAULT 'overview'");
  }
  if (!tableExists(sqlite, "feynman_checks")) {
    sqlite.exec(`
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
  }

  const journalPath = path.join(migrationsFolder, "meta", "_journal.json");
  const journal = JSON.parse(fs.readFileSync(journalPath, "utf8")) as {
    entries: Array<{ idx: number; tag: string; when: number }>;
  };
  const baseline = journal.entries.find((e) => e.tag.startsWith("0000_"));
  if (!baseline) return;

  const baselineSql = fs.readFileSync(
    path.join(migrationsFolder, `${baseline.tag}.sql`),
    "utf8"
  );
  // Ensure all baseline tables/indexes exist in partial/legacy databases
  const idempotentBaseline = baselineSql
    .replace(/CREATE TABLE `/g, "CREATE TABLE IF NOT EXISTS `")
    .replace(/CREATE INDEX `/g, "CREATE INDEX IF NOT EXISTS `");
  for (const stmt of idempotentBaseline.split("--> statement-breakpoint")) {
    const trimmed = stmt.trim();
    if (trimmed) {
      sqlite.exec(trimmed);
    }
  }

  const baselineHash = crypto
    .createHash("sha256")
    .update(baselineSql)
    .digest("hex");

  sqlite.exec(`
    CREATE TABLE IF NOT EXISTS "__drizzle_migrations" (
      id SERIAL PRIMARY KEY,
      hash text NOT NULL,
      created_at numeric
    );
  `);
  sqlite
    .prepare(
      `INSERT INTO "__drizzle_migrations" ("hash", "created_at") VALUES (?, ?)`
    )
    .run(baselineHash, baseline.when);
}

function configurePragmas(sqlite: Database.Database): void {
  sqlite.exec(`
    PRAGMA journal_mode = WAL;
    PRAGMA busy_timeout = 5000;
    PRAGMA synchronous = NORMAL;
    PRAGMA cache_size = -32000;
    PRAGMA temp_store = MEMORY;
    PRAGMA mmap_size = 268435456;
    PRAGMA foreign_keys = ON;
  `);
}

function initDb(): DbContainer {
  const dataDir = getDataDir();
  if (globalForDb.__pagewiseDb?.dataDir === dataDir) {
    return globalForDb.__pagewiseDb;
  }

  if (globalForDb.__pagewiseDb) {
    try {
      globalForDb.__pagewiseDb.sqlite.close();
    } catch {
      // ignore
    }
    globalForDb.__pagewiseDb = undefined;
  }

  fs.mkdirSync(dataDir, { recursive: true });
  fs.mkdirSync(path.join(dataDir, "uploads"), { recursive: true });
  const dbPath = path.join(dataDir, "pagewise.db");
  const sqlite = new Database(dbPath);
  try {
    configurePragmas(sqlite);
    const vecState = tryLoadSqliteVec(sqlite);

    const migrationsFolder = resolveMigrationsFolder();
    sqlite.transaction(adoptLegacyDatabaseIfNeeded)(sqlite, migrationsFolder);

    const db = drizzle(sqlite, { schema });
    // SQLite ignores PRAGMA foreign_keys = OFF inside a transaction, so toggle around Drizzle's transactional migrator
    sqlite.pragma("foreign_keys = OFF");
    migrate(db, { migrationsFolder });
    sqlite.pragma("foreign_keys = ON");

    const container: DbContainer = { sqlite, db, dataDir, vecState };
    globalForDb.__pagewiseDb = container;
    return container;
  } catch (err) {
    sqlite.close();
    throw err;
  }
}

export function getDb() {
  return initDb().db;
}

export function getSqlite() {
  return initDb().sqlite;
}

export function getVecExtensionState(): VecExtensionState {
  return initDb().vecState;
}

export function closeDbConnection() {
  const sqlite = globalForDb.__pagewiseDb?.sqlite;
  if (!sqlite) return;
  const [checkpoint] = sqlite.pragma("wal_checkpoint(TRUNCATE)") as { busy: number }[];
  if (checkpoint.busy) throw new Error("Database is busy");
  sqlite.close();
  globalForDb.__pagewiseDb = undefined;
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
  const compatCache = (
    globalThis as { __pwEndpointCompatCache?: Map<string, unknown> }
  ).__pwEndpointCompatCache;
  compatCache?.clear();
}

export { schema };
