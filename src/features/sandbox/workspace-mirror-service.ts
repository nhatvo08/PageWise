import fs from "fs";
import path from "path";
import { createSandboxSnapshot } from "./snapshot-service";
import {
  listSandboxFiles,
  resolveSandboxFileRecord,
  writeSandboxFileBuffer,
  type SandboxScope,
} from "./workspace-fs-service";
import {
  clearWorkspaceMirrorCache,
  getPersistentWorkspaceDir,
  getWorkspaceManifest,
  mirrorSingleFileDelete,
  mirrorSingleFileRename,
  mirrorSingleFileWrite,
  safeMirrorJoin,
  sha1Buffer,
  type MirroredFileMeta,
} from "./workspace-mirror-fs";

export {
  clearWorkspaceMirrorCache,
  getPersistentWorkspaceDir,
  getWorkspaceManifest,
  mirrorSingleFileDelete,
  mirrorSingleFileRename,
  mirrorSingleFileWrite,
  type MirroredFileMeta,
};

const MAX_SYNC_BACK_FILES = 40;
const MAX_SYNC_BACK_FILE_BYTES = 4 * 1024 * 1024;
const SKIP_MIRROR_DIRS = new Set([
  ".git",
  "node_modules",
  "__pycache__",
  ".venv",
  "venv",
  ".pytest_cache",
  ".ruff_cache",
  ".mypy_cache",
]);

/**
 * Ensures all DB workspace files are present and up to date in the persistent physical folder,
 * copying ONLY missing or changed files (incremental).
 */
export function ensureWorkspaceMirrored(scope: SandboxScope): {
  workspaceDir: string;
  manifest: Map<string, MirroredFileMeta>;
} {
  const workspaceDir = getPersistentWorkspaceDir(scope.sessionId);
  const manifest = getWorkspaceManifest(scope.sessionId);
  const files = listSandboxFiles(scope);
  const activePaths = new Set<string>();

  for (const f of files) {
    activePaths.add(f.relativePath);
    const dest = safeMirrorJoin(workspaceDir, f.relativePath);
    if (!dest) continue;

    const existingMeta = manifest.get(f.relativePath);
    if (existingMeta && fs.existsSync(dest)) {
      try {
        const diskStat = fs.statSync(dest);
        if (diskStat.size === f.size && Math.abs(diskStat.mtimeMs - existingMeta.mtimeMs) < 15) {
          continue;
        }
      } catch {
        // fall through to sync
      }
    }

    const resolved = resolveSandboxFileRecord(scope, f.relativePath);
    if (!resolved || !fs.existsSync(resolved.fullPath)) continue;
    try {
      const buf = fs.readFileSync(resolved.fullPath);
      const sha1 = sha1Buffer(buf);
      if (existingMeta && existingMeta.sha1 === sha1 && fs.existsSync(dest)) {
        const st = fs.statSync(dest);
        manifest.set(f.relativePath, { size: st.size, mtimeMs: st.mtimeMs, sha1 });
        continue;
      }
      fs.mkdirSync(path.dirname(dest), { recursive: true });
      fs.writeFileSync(dest, buf);
      const st = fs.statSync(dest);
      manifest.set(f.relativePath, { size: st.size, mtimeMs: st.mtimeMs, sha1 });
    } catch {
      // skip unreadable file
    }
  }

  for (const oldPath of Array.from(manifest.keys())) {
    if (!activePaths.has(oldPath)) {
      const dest = safeMirrorJoin(workspaceDir, oldPath);
      if (dest && fs.existsSync(dest)) {
        try {
          fs.unlinkSync(dest);
        } catch {
          // ignore
        }
      }
      manifest.delete(oldPath);
    }
  }

  return { workspaceDir, manifest };
}

function walkWorkspaceDir(
  rootDir: string,
  currentDir: string,
  out: Array<{ relativePath: string; fullPath: string; mtimeMs: number; size: number }>
): void {
  if (out.length >= MAX_SYNC_BACK_FILES) return;
  let entries: fs.Dirent[];
  try {
    entries = fs.readdirSync(currentDir, { withFileTypes: true });
  } catch {
    return;
  }
  for (const entry of entries) {
    if (out.length >= MAX_SYNC_BACK_FILES) return;
    if (SKIP_MIRROR_DIRS.has(entry.name) || entry.name.startsWith(".")) continue;
    const full = path.join(currentDir, entry.name);
    if (entry.isDirectory()) {
      walkWorkspaceDir(rootDir, full, out);
    } else if (entry.isFile()) {
      try {
        const stat = fs.statSync(full);
        if (stat.size <= MAX_SYNC_BACK_FILE_BYTES) {
          const rel = path.relative(rootDir, full).replace(/\\/g, "/");
          out.push({ relativePath: rel, fullPath: full, mtimeMs: stat.mtimeMs, size: stat.size });
        }
      } catch {
        // skip
      }
    }
  }
}

/**
 * Scans the persistent physical folder after code/terminal execution and writes ONLY
 * newly created or modified files back to the SQLite workspace store.
 */
export function syncDiskDeltasBackToWorkspace(args: {
  scope: SandboxScope;
  workspaceDir: string;
  snapshotLabel: string;
}): string[] {
  const manifest = getWorkspaceManifest(args.scope.sessionId);
  const diskFiles: Array<{ relativePath: string; fullPath: string; mtimeMs: number; size: number }> = [];
  walkWorkspaceDir(args.workspaceDir, args.workspaceDir, diskFiles);

  const candidates = diskFiles.filter((f) => {
    const prev = manifest.get(f.relativePath);
    if (!prev) return true;
    return prev.size !== f.size || Math.abs(f.mtimeMs - prev.mtimeMs) > 15;
  });

  if (candidates.length === 0) return [];

  const trulyChanged: Array<{
    relativePath: string;
    buf: Buffer;
    mtimeMs: number;
    size: number;
    sha1: string;
    existed: boolean;
  }> = [];

  for (const f of candidates) {
    try {
      const buf = fs.readFileSync(f.fullPath);
      const sha1 = sha1Buffer(buf);
      const prev = manifest.get(f.relativePath);
      if (prev && prev.sha1 === sha1) {
        manifest.set(f.relativePath, { size: f.size, mtimeMs: f.mtimeMs, sha1 });
        continue;
      }
      trulyChanged.push({
        relativePath: f.relativePath,
        buf,
        mtimeMs: f.mtimeMs,
        size: f.size,
        sha1,
        existed: Boolean(prev),
      });
    } catch {
      // skip
    }
  }

  if (trulyChanged.length === 0) return [];

  if (trulyChanged.some((c) => c.existed)) {
    try {
      createSandboxSnapshot({
        scope: args.scope,
        label: args.snapshotLabel.slice(0, 100),
        source: "auto",
      });
    } catch {
      // non-fatal
    }
  }

  const synced: string[] = [];
  for (const item of trulyChanged) {
    try {
      writeSandboxFileBuffer({
        scope: args.scope,
        relativePath: item.relativePath,
        buffer: item.buf,
        skipMirrorWrite: true,
      });
      manifest.set(item.relativePath, {
        size: item.size,
        mtimeMs: item.mtimeMs,
        sha1: item.sha1,
      });
      synced.push(item.relativePath);
    } catch {
      // skip
    }
  }
  return synced;
}
