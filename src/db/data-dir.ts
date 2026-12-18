import type { PoolClient } from "pg";
import { AsyncLocalStorage } from "node:async_hooks";
import path from "node:path";

type Context = {
  owner: string;
  dir: string;
  transaction?: PoolClient;
  closed?: boolean;
  close?: () => void;
};

const shared = globalThis as typeof globalThis & { pwScope?: AsyncLocalStorage<Context> };
export const workspaceScope = shared.pwScope ??= new AsyncLocalStorage<Context>();

export function dataRoot() {
  if (process.env.VERCEL) throw new Error("Local data storage unavailable on Vercel");
  return process.env.PAGEWISE_DATA_DIR?.trim() || path.join(process.cwd(), "data");
}

export function getDataDir() {
  const ctx = workspaceScope.getStore();
  if (ctx?.closed) throw new Error("Workspace request already completed");
  if (ctx) return ctx.dir;
  if (process.env.PAGEWISE_DATABASE_URL) throw new Error("Workspace scope required");
  return dataRoot();
}
