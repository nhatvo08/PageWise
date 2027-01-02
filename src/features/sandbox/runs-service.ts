import { desc, eq } from "drizzle-orm";
import { getDb, schema } from "@/db";
import { resolveSetting } from "@/features/settings/server";
import { createId, safeJsonParse } from "@/lib/utils";
import { detectLocalPythonRuntime } from "./local-python-detect";
import { detectUvBinary } from "./python-env-detect";
import type {
  SandboxCapabilitiesStatus,
  SandboxNotebookCell,
  SandboxRunArtifacts,
  SandboxRunRecord,
  SandboxRuntimeKind,
} from "./schemas";

const MAX_RUNS_PER_SESSION = 50;

export function isLocalSandboxAllowedByEnv(): boolean {
  if (
    process.env.PAGEWISE_PUBLIC === "1" ||
    /^(true|1)$/i.test(process.env.PAGEWISE_CLOUD_MODE?.trim() ?? "")
  ) {
    return false;
  }
  return !/^(false|0)$/i.test(process.env.PAGEWISE_ENABLE_LOCAL_SANDBOX?.trim() ?? "");
}

function parseBoolSetting(key: string, fallback: boolean): boolean {
  const raw = resolveSetting(key).value?.trim().toLowerCase();
  if (raw === "true" || raw === "1") return true;
  if (raw === "false" || raw === "0") return false;
  return fallback;
}

export function getSandboxCapabilitiesStatus(): SandboxCapabilitiesStatus {
  const localRuntimeAllowedByEnv = isLocalSandboxAllowedByEnv();
  const enableLocalSetting = parseBoolSetting(
    "sandboxEnableLocalRuntime",
    localRuntimeAllowedByEnv
  );
  const defaultRuntimeRaw = resolveSetting("sandboxDefaultRuntime").value;
  const defaultRuntime =
    defaultRuntimeRaw === "browser"
      ? "browser"
      : localRuntimeAllowedByEnv
        ? "local"
        : "browser";
  const strictOffline = parseBoolSetting("sandboxStrictOffline", false);
  const localAllowNetwork = parseBoolSetting(
    "sandboxLocalAllowNetwork",
    localRuntimeAllowedByEnv
  );
  const rawTimeout = Number(resolveSetting("sandboxLocalTimeoutSec").value ?? 60);
  const localTimeoutSec = Number.isFinite(rawTimeout)
    ? Math.max(5, Math.min(300, Math.round(rawTimeout)))
    : 60;
  const rawIdleMin = Number(resolveSetting("sandboxKernelIdleMinutes").value ?? 20);
  const kernelIdleMinutes = Number.isFinite(rawIdleMin)
    ? Math.max(5, Math.min(120, Math.round(rawIdleMin)))
    : 20;
  const autoOpenOnRun = parseBoolSetting("sandboxAutoOpenOnRun", true);
  const localPython = localRuntimeAllowedByEnv
    ? detectLocalPythonRuntime()
    : { available: false, version: null };
  const uvInfo = localRuntimeAllowedByEnv
    ? detectUvBinary()
    : { available: false, version: null };

  return {
    localRuntimeAllowedByEnv,
    localRuntimeEnabled: localRuntimeAllowedByEnv && enableLocalSetting,
    localPythonAvailable: localPython.available,
    localPythonVersion: localPython.version,
    localAllowNetwork,
    localTimeoutSec,
    kernelIdleMinutes,
    uvAvailable: uvInfo.available,
    uvVersion: uvInfo.version,
    strictOffline,
    defaultRuntime,
    autoOpenOnRun,
  };
}

function rowToRun(
  row: typeof schema.chatSandboxRuns.$inferSelect
): SandboxRunRecord {
  return {
    id: row.id,
    sessionId: row.sessionId,
    runtime: row.runtime as SandboxRuntimeKind,
    trigger: (row.trigger as "user" | "ai") || "user",
    entryFile: row.entryFile,
    code: row.code,
    outcome: (row.outcome as "ok" | "error" | "timeout") || "ok",
    stdout: row.stdout,
    stderr: row.stderr,
    durationMs: row.durationMs,
    artifacts: safeJsonParse<SandboxRunArtifacts>(row.artifactsJson, {}),
    createdAt: row.createdAt,
  };
}

export function recordSandboxRun(args: {
  sessionId: string;
  runtime: SandboxRuntimeKind;
  trigger?: "user" | "ai";
  entryFile?: string;
  code?: string;
  outcome: "ok" | "error" | "timeout";
  stdout?: string;
  stderr?: string;
  durationMs?: number;
  artifacts?: SandboxRunArtifacts;
}): SandboxRunRecord {
  const db = getDb();
  const id = createId("sbrun");
  const now = Date.now();
  const row = {
    id,
    sessionId: args.sessionId,
    runtime: args.runtime,
    trigger: args.trigger ?? "user",
    entryFile: (args.entryFile ?? "").slice(0, 240),
    code: (args.code ?? "").slice(0, 80_000),
    outcome: args.outcome,
    stdout: (args.stdout ?? "").slice(0, 64_000),
    stderr: (args.stderr ?? "").slice(0, 64_000),
    durationMs: Math.max(0, Math.round(args.durationMs ?? 0)),
    artifactsJson: JSON.stringify(args.artifacts ?? {}),
    createdAt: now,
  };
  db.insert(schema.chatSandboxRuns).values(row).run();

  const existing = db
    .select({ id: schema.chatSandboxRuns.id })
    .from(schema.chatSandboxRuns)
    .where(eq(schema.chatSandboxRuns.sessionId, args.sessionId))
    .orderBy(desc(schema.chatSandboxRuns.createdAt))
    .all();
  if (existing.length > MAX_RUNS_PER_SESSION) {
    for (const stale of existing.slice(MAX_RUNS_PER_SESSION)) {
      db.delete(schema.chatSandboxRuns)
        .where(eq(schema.chatSandboxRuns.id, stale.id))
        .run();
    }
  }

  return rowToRun(row);
}

export function listSandboxRuns(sessionId: string): SandboxRunRecord[] {
  const rows = getDb()
    .select()
    .from(schema.chatSandboxRuns)
    .where(eq(schema.chatSandboxRuns.sessionId, sessionId))
    .orderBy(desc(schema.chatSandboxRuns.createdAt))
    .limit(MAX_RUNS_PER_SESSION)
    .all();
  return rows.map(rowToRun);
}

export function clearSandboxRuns(sessionId: string): void {
  getDb()
    .delete(schema.chatSandboxRuns)
    .where(eq(schema.chatSandboxRuns.sessionId, sessionId))
    .run();
}

export function getSandboxNotebook(sessionId: string): SandboxNotebookCell[] {
  const row = getDb()
    .select()
    .from(schema.chatSandboxNotebooks)
    .where(eq(schema.chatSandboxNotebooks.sessionId, sessionId))
    .get();
  if (!row) return [];
  return safeJsonParse<SandboxNotebookCell[]>(row.cellsJson, []);
}

export function saveSandboxNotebook(
  sessionId: string,
  cells: SandboxNotebookCell[]
): void {
  const db = getDb();
  const now = Date.now();
  const serialized = JSON.stringify(cells.slice(0, 60));
  const existing = db
    .select({ id: schema.chatSandboxNotebooks.id })
    .from(schema.chatSandboxNotebooks)
    .where(eq(schema.chatSandboxNotebooks.sessionId, sessionId))
    .get();
  if (existing) {
    db.update(schema.chatSandboxNotebooks)
      .set({ cellsJson: serialized, updatedAt: now })
      .where(eq(schema.chatSandboxNotebooks.id, existing.id))
      .run();
  } else {
    db.insert(schema.chatSandboxNotebooks)
      .values({
        id: createId("sbnb"),
        sessionId,
        cellsJson: serialized,
        updatedAt: now,
      })
      .run();
  }
}
