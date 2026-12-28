import fs from "fs";
import path from "path";
import { desc, eq } from "drizzle-orm";
import { getDb, schema } from "@/db";
import { getChatWorkspacesDir } from "@/lib/chat-files/workspace-file-storage";
import { createId, safeJsonParse } from "@/lib/utils";
import type { SandboxSnapshotItem } from "./schemas";
import {
  deleteSandboxFile,
  listSandboxFiles,
  resolveSandboxFileRecord,
  writeSandboxFileBuffer,
  type SandboxScope,
} from "./workspace-fs-service";

const MAX_SNAPSHOTS_PER_SESSION = 20;
const MAX_SNAPSHOT_FILE_BYTES = 2 * 1024 * 1024;

interface StoredSnapshotFileMeta {
  relativePath: string;
  size: number;
  kind: string;
  blobName: string;
}

function getSnapshotsRootDir(): string {
  const dir = path.join(getChatWorkspacesDir(), ".snapshots");
  fs.mkdirSync(dir, { recursive: true });
  return dir;
}

function getSnapshotDir(snapshotId: string): string {
  const safe = snapshotId.replace(/[^a-zA-Z0-9_-]/g, "");
  return path.join(getSnapshotsRootDir(), safe);
}

function removeSnapshotDir(snapshotId: string): void {
  const dir = getSnapshotDir(snapshotId);
  if (fs.existsSync(dir)) {
    try {
      fs.rmSync(dir, { recursive: true, force: true });
    } catch {
      // non-fatal
    }
  }
}

function pruneOldSnapshots(sessionId: string): void {
  const db = getDb();
  const rows = db
    .select({ id: schema.chatSandboxSnapshots.id })
    .from(schema.chatSandboxSnapshots)
    .where(eq(schema.chatSandboxSnapshots.sessionId, sessionId))
    .orderBy(desc(schema.chatSandboxSnapshots.createdAt))
    .all();

  if (rows.length <= MAX_SNAPSHOTS_PER_SESSION) return;
  for (const stale of rows.slice(MAX_SNAPSHOTS_PER_SESSION)) {
    db.delete(schema.chatSandboxSnapshots)
      .where(eq(schema.chatSandboxSnapshots.id, stale.id))
      .run();
    removeSnapshotDir(stale.id);
  }
}

function toSnapshotItem(
  row: typeof schema.chatSandboxSnapshots.$inferSelect
): SandboxSnapshotItem {
  const parsed = safeJsonParse<StoredSnapshotFileMeta[]>(row.filesJson, []);
  return {
    id: row.id,
    sessionId: row.sessionId,
    projectId: row.projectId ?? null,
    label: row.label,
    source: (row.source as SandboxSnapshotItem["source"]) || "auto",
    fileCount: parsed.length,
    files: parsed.map((f) => ({
      relativePath: f.relativePath,
      size: f.size,
      kind: f.kind,
    })),
    createdAt: row.createdAt,
  };
}

export function createSandboxSnapshot(args: {
  scope: SandboxScope;
  label?: string;
  source?: "auto" | "user" | "ai";
}): SandboxSnapshotItem {
  const files = listSandboxFiles(args.scope).filter((f) => f.scope === "session");
  const id = createId("snap");
  const snapDir = getSnapshotDir(id);
  fs.mkdirSync(snapDir, { recursive: true });

  const manifest: StoredSnapshotFileMeta[] = [];
  let idx = 0;
  for (const f of files) {
    const resolved = resolveSandboxFileRecord(args.scope, f.relativePath);
    if (!resolved) continue;
    const stat = fs.statSync(resolved.fullPath);
    if (stat.size > MAX_SNAPSHOT_FILE_BYTES) continue;
    const blobName = `f_${idx++}.bin`;
    fs.copyFileSync(resolved.fullPath, path.join(snapDir, blobName));
    manifest.push({
      relativePath: f.relativePath,
      size: stat.size,
      kind: f.kind,
      blobName,
    });
  }

  const now = Date.now();
  const row = {
    id,
    sessionId: args.scope.sessionId,
    projectId: args.scope.projectId ?? null,
    label: args.label?.trim() || `Snapshot (${manifest.length} files)`,
    source: args.source ?? "auto",
    filesJson: JSON.stringify(manifest),
    createdAt: now,
  };
  getDb().insert(schema.chatSandboxSnapshots).values(row).run();
  pruneOldSnapshots(args.scope.sessionId);
  return toSnapshotItem(row);
}

export function listSandboxSnapshots(sessionId: string): SandboxSnapshotItem[] {
  const rows = getDb()
    .select()
    .from(schema.chatSandboxSnapshots)
    .where(eq(schema.chatSandboxSnapshots.sessionId, sessionId))
    .orderBy(desc(schema.chatSandboxSnapshots.createdAt))
    .limit(MAX_SNAPSHOTS_PER_SESSION)
    .all();
  return rows.map(toSnapshotItem);
}

export function restoreSandboxSnapshot(args: {
  scope: SandboxScope;
  snapshotId: string;
}): { restoredCount: number } {
  const db = getDb();
  const row = db
    .select()
    .from(schema.chatSandboxSnapshots)
    .where(eq(schema.chatSandboxSnapshots.id, args.snapshotId))
    .get();
  if (!row || row.sessionId !== args.scope.sessionId) {
    throw new Error("Sandbox snapshot not found.");
  }

  // Save a safety snapshot before restoring so undo is always reversible.
  createSandboxSnapshot({
    scope: args.scope,
    label: `Before restore: ${row.label}`.slice(0, 100),
    source: "auto",
  });

  const manifest = safeJsonParse<StoredSnapshotFileMeta[]>(row.filesJson, []);
  const targetPaths = new Set(manifest.map((m) => m.relativePath));

  // Remove session-scoped files not present in snapshot
  const currentSessionFiles = listSandboxFiles(args.scope).filter(
    (f) => f.scope === "session"
  );
  for (const current of currentSessionFiles) {
    if (!targetPaths.has(current.relativePath)) {
      deleteSandboxFile(args.scope, current.relativePath);
    }
  }

  const snapDir = getSnapshotDir(row.id);
  let restoredCount = 0;
  for (const item of manifest) {
    const blobPath = path.join(snapDir, item.blobName);
    if (!fs.existsSync(blobPath)) continue;
    const buffer = fs.readFileSync(blobPath);
    writeSandboxFileBuffer({
      scope: args.scope,
      relativePath: item.relativePath,
      buffer,
    });
    restoredCount += 1;
  }

  return { restoredCount };
}

export function deleteSandboxSnapshot(sessionId: string, snapshotId: string): boolean {
  const db = getDb();
  const row = db
    .select()
    .from(schema.chatSandboxSnapshots)
    .where(eq(schema.chatSandboxSnapshots.id, snapshotId))
    .get();
  if (!row || row.sessionId !== sessionId) return false;
  db.delete(schema.chatSandboxSnapshots)
    .where(eq(schema.chatSandboxSnapshots.id, snapshotId))
    .run();
  removeSnapshotDir(snapshotId);
  return true;
}
