import fs from "node:fs";
import path from "node:path";
import Database from "better-sqlite3";
import { drizzle } from "drizzle-orm/better-sqlite3";
import { migrate } from "drizzle-orm/better-sqlite3/migrator";
import { Pool } from "pg";
import { dataRoot } from "./data-dir";
import { databaseUrl } from "./cloud-url.mjs";

const shared = globalThis as typeof globalThis & {
  pwAccounts?: { file: string; db: Database.Database };
  pwPool?: Pool;
};

export function cloudEnabled() {
  const enabled = Boolean(databaseUrl());
  if (process.env.VERCEL && !enabled) throw new Error("PAGEWISE_DATABASE_URL is required");
  if (enabled && (process.env.PAGEWISE_SECRET?.trim().length ?? 0) < 32) {
    throw new Error("Cloud storage requires PAGEWISE_SECRET (at least 32 characters)");
  }
  return enabled;
}

export function pool() {
  if (!cloudEnabled()) throw new Error("PostgreSQL not configured");
  if (!shared.pwPool) {
    const url = new URL(databaseUrl()!);
    if (process.env.VERCEL && url.searchParams.get("sslmode") !== "verify-full") {
      throw new Error("Set sslmode=verify-full on the managed PostgreSQL URL");
    }
    shared.pwPool = new Pool({
      connectionString: url.href, max: 6, idleTimeoutMillis: 5000, connectionTimeoutMillis: 10000,
    });
    shared.pwPool.on("error", err => console.error("Idle PostgreSQL connection lost", err.message));
  }
  return shared.pwPool;
}

export function closeLocalAccounts() {
  shared.pwAccounts?.db.close();
  shared.pwAccounts = undefined;
}

function localAccounts() {
  const file = path.join(dataRoot(), "accounts.db");
  if (shared.pwAccounts?.file === file) return shared.pwAccounts.db;
  closeLocalAccounts();
  fs.mkdirSync(path.dirname(file), { recursive: true });
  const db = new Database(file);
  try {
    db.pragma("journal_mode = WAL");
    db.pragma("foreign_keys = ON");
    migrate(drizzle(db), { migrationsFolder: path.join(process.cwd(), "drizzle", "accounts") });
    shared.pwAccounts = { file, db };
    return db;
  } catch (error) {
    db.close();
    throw error;
  }
}

// Both account schemas use the same parameterized SQL subset.
export async function accountQuery<T>(sql: string, values: (string | number)[] = []): Promise<T | undefined> {
  if (cloudEnabled()) return (await pool().query(sql, values)).rows[0];
  const args: (string | number)[] = [];
  const statement = localAccounts().prepare(sql.replace(/\$(\d+)/g, (_, n) => {
    args.push(values[Number(n) - 1]);
    return "?";
  }));
  if (statement.reader) return statement.get(...args) as T | undefined;
  statement.run(...args);
}
