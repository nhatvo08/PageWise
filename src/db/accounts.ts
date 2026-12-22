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
  if (enabled && (process.env.PAGEWISE_SECRET?.trim().length ?? 0) < 32) {
    throw new Error("Cloud storage requires PAGEWISE_SECRET (at least 32 characters)");
  }
  return enabled;
}

export function pool() {
  if (!cloudEnabled()) throw new Error("PostgreSQL not configured");
  if (!shared.pwPool) {
    const url = new URL(databaseUrl()!);
    if (!["localhost", "127.0.0.1", "[::1]"].includes(url.hostname) && url.searchParams.get("sslmode") !== "verify-full") {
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
    db.pragma("foreign_keys = OFF");
    migrate(drizzle(db), { migrationsFolder: path.join(process.cwd(), "drizzle", "accounts") });
    db.pragma("foreign_keys = ON");
    shared.pwAccounts = { file, db };
    return db;
  } catch (error) {
    db.close();
    throw error;
  }
}

// Both account schemas use the same parameterized SQL subset.
export type AccountSqlValue = string | number | null;

function prepareLocal(sql: string, values: AccountSqlValue[]) {
  const args: AccountSqlValue[] = [];
  const statement = localAccounts().prepare(sql.replace(/\$(\d+)/g, (_, n) => {
    args.push(values[Number(n) - 1]);
    return "?";
  }));
  return { statement, args };
}

export async function accountQuery<T>(sql: string, values: AccountSqlValue[] = []): Promise<T | undefined> {
  if (cloudEnabled()) return (await pool().query(sql, values)).rows[0];
  const { statement, args } = prepareLocal(sql, values);
  if (statement.reader) return statement.get(...args) as T | undefined;
  statement.run(...args);
}

export async function accountQueryAll<T>(sql: string, values: AccountSqlValue[] = []): Promise<T[]> {
  if (cloudEnabled()) return (await pool().query(sql, values)).rows;
  const { statement, args } = prepareLocal(sql, values);
  if (statement.reader) return statement.all(...args) as T[];
  statement.run(...args);
  return [];
}

interface AccountWrite {
  sql: string;
  values: AccountSqlValue[];
  required?: boolean;
}

class WriteConflict extends Error {
  constructor(readonly index: number) { super("Account write conflict"); }
}

// Keep SQLite transactions synchronous. A required write that affects no rows
// rolls back every step, including an invite redemption or credential change.
export async function writeAccountBatch(steps: AccountWrite[]): Promise<number | null> {
  try {
    if (!cloudEnabled()) {
      localAccounts().transaction(() => {
        steps.forEach(({ sql, values, required }, index) => {
          const { statement, args } = prepareLocal(sql, values);
          const result = statement.run(...args);
          if (required && !result.changes) throw new WriteConflict(index);
        });
      }).immediate();
    } else {
      const client = await pool().connect();
      try {
        await client.query("BEGIN");
        for (const [index, step] of steps.entries()) {
          const result = await client.query(step.sql, step.values);
          if (step.required && !result.rowCount) throw new WriteConflict(index);
        }
        await client.query("COMMIT");
      } catch (error) {
        await client.query("ROLLBACK");
        throw error;
      } finally {
        client.release();
      }
    }
    return null;
  } catch (error) {
    if (error instanceof WriteConflict) return error.index;
    throw error;
  }
}
