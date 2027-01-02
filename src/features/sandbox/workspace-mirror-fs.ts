import crypto from "crypto";
import fs from "fs";
import path from "path";
import { getDataDir } from "@/db";

export interface MirroredFileMeta {
  size: number;
  mtimeMs: number;
  sha1: string;
}

const globalForMirror = globalThis as typeof globalThis & {
  __pwSandboxMirrorManifests?: Map<string, Map<string, MirroredFileMeta>>;
};

function getManifestMap(): Map<string, Map<string, MirroredFileMeta>> {
  if (!globalForMirror.__pwSandboxMirrorManifests) {
    globalForMirror.__pwSandboxMirrorManifests = new Map();
  }
  return globalForMirror.__pwSandboxMirrorManifests;
}

export function sha1Buffer(buf: Buffer): string {
  return crypto.createHash("sha1").update(buf).digest("hex");
}

export function safeMirrorJoin(rootDir: string, relativePath: string): string | null {
  const resolvedRoot = path.resolve(rootDir);
  const dest = path.resolve(resolvedRoot, relativePath);
  if (dest !== resolvedRoot && !dest.startsWith(resolvedRoot + path.sep)) {
    return null;
  }
  return dest;
}

/**
 * Returns the persistent isolated physical directory for a Sandbox session/workspace.
 * All native Python kernels and terminal sessions run directly inside this folder.
 */
export function getPersistentWorkspaceDir(sessionId: string): string {
  const safeId = sessionId.replace(/[^a-zA-Z0-9_-]/g, "_").slice(0, 80) || "session";
  const dir = path.join(getDataDir(), "sandbox-workspaces", safeId);
  fs.mkdirSync(dir, { recursive: true });
  return dir;
}

export function getWorkspaceManifest(sessionId: string): Map<string, MirroredFileMeta> {
  const all = getManifestMap();
  let manifest = all.get(sessionId);
  if (!manifest) {
    manifest = new Map();
    all.set(sessionId, manifest);
  }
  return manifest;
}

/**
 * O(1) incremental mirror on single file write: keeps the physical workspace directory
 * synchronized in <1ms without re-copying the entire project on every run.
 */
export function mirrorSingleFileWrite(
  sessionId: string,
  relativePath: string,
  buffer: Buffer
): void {
  try {
    const dir = getPersistentWorkspaceDir(sessionId);
    const dest = safeMirrorJoin(dir, relativePath);
    if (!dest) return;
    fs.mkdirSync(path.dirname(dest), { recursive: true });
    fs.writeFileSync(dest, buffer);
    const st = fs.statSync(dest);
    getWorkspaceManifest(sessionId).set(relativePath, {
      size: st.size,
      mtimeMs: st.mtimeMs,
      sha1: sha1Buffer(buffer),
    });
  } catch {
    // non-fatal mirror error
  }
}

export function mirrorSingleFileDelete(sessionId: string, relativePath: string): void {
  try {
    const dir = getPersistentWorkspaceDir(sessionId);
    const dest = safeMirrorJoin(dir, relativePath);
    if (!dest) return;
    if (fs.existsSync(dest)) {
      fs.unlinkSync(dest);
    }
    getWorkspaceManifest(sessionId).delete(relativePath);
  } catch {
    // non-fatal
  }
}

export function mirrorSingleFileRename(
  sessionId: string,
  oldRelativePath: string,
  newRelativePath: string
): void {
  try {
    const dir = getPersistentWorkspaceDir(sessionId);
    const src = safeMirrorJoin(dir, oldRelativePath);
    const dst = safeMirrorJoin(dir, newRelativePath);
    if (!src || !dst) return;
    if (fs.existsSync(src)) {
      fs.mkdirSync(path.dirname(dst), { recursive: true });
      fs.renameSync(src, dst);
      const manifest = getWorkspaceManifest(sessionId);
      const prev = manifest.get(oldRelativePath);
      manifest.delete(oldRelativePath);
      if (prev) {
        manifest.set(newRelativePath, { ...prev, mtimeMs: fs.statSync(dst).mtimeMs });
      }
    }
  } catch {
    // non-fatal
  }
}

export function clearWorkspaceMirrorCache(sessionId?: string): void {
  const all = getManifestMap();
  if (sessionId) all.delete(sessionId);
  else all.clear();
}
