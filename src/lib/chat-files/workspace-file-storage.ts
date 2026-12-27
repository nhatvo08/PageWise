import fs from "fs";
import path from "path";
import { eq } from "drizzle-orm";
import { getDataDir, getDb, schema } from "@/db";

const SAFE_STORED_NAME_RE = /^[a-zA-Z0-9_-]+\.[a-zA-Z0-9]+$/;

export function getChatWorkspacesDir(): string {
  const dir = path.join(getDataDir(), "chat-workspaces");
  fs.mkdirSync(dir, { recursive: true });
  return dir;
}

export function resolveWorkspaceStoredFile(storedFileName: string): string | null {
  const clean = storedFileName.trim();
  if (!SAFE_STORED_NAME_RE.test(clean)) return null;
  const dir = getChatWorkspacesDir();
  const full = path.resolve(dir, clean);
  const rel = path.relative(dir, full);
  if (rel.startsWith("..") || path.isAbsolute(rel)) return null;
  try {
    if (!fs.statSync(full).isFile()) return null;
    return full;
  } catch {
    return null;
  }
}

export function getWorkspaceFileRowById(
  fileId: string
): typeof schema.chatWorkspaceFiles.$inferSelect | undefined {
  return getDb()
    .select()
    .from(schema.chatWorkspaceFiles)
    .where(eq(schema.chatWorkspaceFiles.id, fileId))
    .get();
}
