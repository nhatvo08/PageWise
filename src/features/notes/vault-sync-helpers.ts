import crypto from "crypto";
import fs from "fs";
import path from "path";
import { eq } from "drizzle-orm";
import { getDataDir, getDb, schema } from "@/db";
import { safeJsonParse } from "@/lib/utils";
import { ApiError } from "@/shared/api/route-handler";
import { extractInlineTags } from "./wikilink-parser";

export const SYNC_MANIFEST_FILE = ".pagewise-sync.json";
export const SYNC_TRASH_DIR = ".pagewise-trash";
export const SYNC_DIR_SETTING_KEY = "vaultSyncDir";
export const MAX_SYNC_FILES = 3000;
export const SAFE_PROP_KEY_RE = /^[A-Za-z0-9_-]{1,60}$/;
export const RESERVED_FRONTMATTER_KEYS = new Set([
  "pw_id",
  "title",
  "category",
  "pinned",
  "daily_date",
  "tags",
  "aliases",
  "created",
  "updated",
]);
export const CONFLICT_FILE_RE =
  /\(PageWise Conflict \d{4}-\d{2}-\d{2}(?:[_ ]\d{6})?(?: \d+)?\)\.md$/i;

export interface SyncManifestEntry {
  relPath: string;
  /** Legacy field preserved for backward-compatible reading of v1 manifests */
  hash?: string;
  diskHash: string;
  dbHash: string;
  title?: string;
  /** True until a 3-way conflict is resolved; prevents silent disk overwrite. */
  conflict?: boolean;
  updatedAt: number;
}

export interface SyncManifest {
  version: 3;
  lastSyncedAt: number;
  entries: Record<string, SyncManifestEntry>;
}

export interface VaultFolderSyncResult {
  directory: string;
  dryRun: boolean;
  pushedCreated: number;
  pushedUpdated: number;
  pulledCreated: number;
  pulledUpdated: number;
  trashedOnDisk: number;
  deletedInDb: number;
  unchanged: number;
  truncated: boolean;
  trashedFiles: Array<{
    noteId: string;
    title: string;
    originalRelPath: string;
    trashRelPath: string;
  }>;
  conflicts: Array<{
    noteId: string;
    title: string;
    relPath: string;
    conflictFile: string;
  }>;
  lastSyncedAt: number;
}

export function sha256(text: string): string {
  return crypto
    .createHash("sha256")
    .update(text.replace(/\r\n/g, "\n"), "utf8")
    .digest("hex");
}

export function formatSyncTimestamp(ms: number): string {
  const d = new Date(ms);
  const pad = (n: number) => String(n).padStart(2, "0");
  return `${d.getUTCFullYear()}-${pad(d.getUTCMonth() + 1)}-${pad(d.getUTCDate())}_${pad(d.getUTCHours())}${pad(d.getUTCMinutes())}${pad(d.getUTCSeconds())}`;
}

export function sanitizeSegment(name: string, fallback: string): string {
  const cleaned = name
    .replace(/[<>:"/\\|?*\x00-\x1f]/g, " ")
    .replace(/\s+/g, " ")
    .trim()
    .replace(/^\.+|\.+$/g, "");
  return (cleaned || fallback).slice(0, 120);
}

export function folderOfRelPath(relPath: string): string {
  const dir = path.posix.dirname(relPath.replace(/\\/g, "/"));
  return dir === "." ? "" : dir;
}

export function buildDesiredNoteRelPath(folderPath: string, title: string): string {
  const safeTitle = sanitizeSegment(title || "Untitled", "Untitled");
  return folderPath ? `${folderPath}/${safeTitle}.md` : `${safeTitle}.md`;
}

export function escapeYaml(val: string): string {
  return `"${val.replace(/\\/g, "\\\\").replace(/"/g, '\\"').replace(/\r?\n/g, " ")}"`;
}

export function normalizeSyncTags(fmTags: string[], body: string): string[] {
  const inlineTags = extractInlineTags(body);
  const seen = new Set<string>();
  const out: string[] = [];
  for (const raw of [...fmTags, ...inlineTags]) {
    const clean = raw.trim().replace(/^#/, "").slice(0, 60);
    if (!clean) continue;
    const key = clean.toLowerCase();
    if (!seen.has(key)) {
      seen.add(key);
      out.push(clean);
    }
    if (out.length >= 50) break;
  }
  return out;
}

export function normalizeSyncAliases(rawAliases: string[]): string[] {
  return Array.from(
    new Set(rawAliases.map((a) => a.trim().slice(0, 120)).filter(Boolean))
  ).slice(0, 30);
}

export function resolvePathThroughExistingAncestor(
  targetPath: string,
  depth = 0
): string {
  if (depth > 32) {
    throw new ApiError(400, "Symlink loop detected in sync directory path");
  }
  const resolved = path.resolve(targetPath);
  const missingSegments: string[] = [];
  let cursor = resolved;

  while (true) {
    let stat: fs.Stats | null = null;
    try {
      stat = fs.lstatSync(cursor);
    } catch {
      stat = null;
    }

    if (stat) {
      if (stat.isSymbolicLink()) {
        const rawTarget = fs.readlinkSync(cursor);
        const nextBase = path.isAbsolute(rawTarget)
          ? rawTarget
          : path.resolve(path.dirname(cursor), rawTarget);
        const resolvedTarget = resolvePathThroughExistingAncestor(
          nextBase,
          depth + 1
        );
        return missingSegments.length > 0
          ? path.join(resolvedTarget, ...missingSegments)
          : resolvedTarget;
      }
      const realBase = fs.realpathSync(cursor);
      return missingSegments.length > 0
        ? path.join(realBase, ...missingSegments)
        : realBase;
    }

    const parent = path.dirname(cursor);
    if (parent === cursor) {
      return missingSegments.length > 0
        ? path.join(cursor, ...missingSegments)
        : cursor;
    }
    missingSegments.unshift(path.basename(cursor));
    cursor = parent;
  }
}

export function isPathInsideDir(candidatePath: string, rootDir: string): boolean {
  const rel = path.relative(rootDir, candidatePath);
  return rel === "" || (!rel.startsWith("..") && !path.isAbsolute(rel));
}

export function assertPathWithinVault(absPath: string, realVaultDir: string): void {
  const parentResolved = resolvePathThroughExistingAncestor(
    path.dirname(absPath)
  );
  if (!isPathInsideDir(parentResolved, realVaultDir)) {
    throw new ApiError(
      400,
      "Refusing to access path outside the sync directory via symlink"
    );
  }
  try {
    const stat = fs.lstatSync(absPath);
    if (stat.isSymbolicLink()) {
      const linkTarget = fs.readlinkSync(absPath);
      const resolvedLinkTarget = path.isAbsolute(linkTarget)
        ? linkTarget
        : path.resolve(path.dirname(absPath), linkTarget);
      const realLinkTarget =
        resolvePathThroughExistingAncestor(resolvedLinkTarget);
      if (!isPathInsideDir(realLinkTarget, realVaultDir)) {
        throw new ApiError(
          400,
          "Refusing to follow symlink pointing outside the sync directory"
        );
      }
    }
  } catch (err) {
    if (err instanceof ApiError) throw err;
    // Target does not exist yet
  }
}

/**
 * Validates that the target local sync directory is an explicit absolute path
 * and not a root or OS system directory.
 */
export function assertSafeSyncDirectory(rawDir: string): string {
  const trimmed = rawDir.trim();
  if (!trimmed) {
    throw new ApiError(400, "Sync directory path is required");
  }
  if (trimmed.includes("\0")) {
    throw new ApiError(400, "Sync directory path contains invalid characters");
  }
  const rawNormalized = trimmed.replace(/\\/g, "/");
  if (rawNormalized.startsWith("//")) {
    throw new ApiError(400, "Network/UNC sync paths are not allowed");
  }
  if (!path.isAbsolute(trimmed)) {
    throw new ApiError(400, "Sync directory must be an absolute path");
  }
  const resolved = path.resolve(trimmed);
  if (resolved === path.parse(resolved).root) {
    throw new ApiError(400, "Cannot sync directly to filesystem root");
  }
  // Walk up to the nearest existing ancestor and follow symlinks before checking
  // protected locations so a non-existent child under a symlinked directory
  // cannot redirect sync into an OS directory.
  const real = resolvePathThroughExistingAncestor(resolved);
  if (real === path.parse(real).root) {
    throw new ApiError(400, "Cannot sync directly to filesystem root");
  }
  const lower = real.toLowerCase().replace(/\\/g, "/");
  const protectedRoots = [
    "/etc",
    "/usr",
    "/bin",
    "/sbin",
    "/boot",
    "/proc",
    "/sys",
    "/dev",
    "/var",
    "/root",
    "/lib",
    "/lib64",
    "/run",
    "c:/windows",
    "c:/program files",
    "c:/program files (x86)",
    "c:/programdata",
    "c:/system volume information",
    "c:/$recycle.bin",
  ];
  if (
    protectedRoots.some(
      (root) => lower === root || lower.startsWith(`${root}/`)
    )
  ) {
    throw new ApiError(400, "Refusing to sync to a protected OS directory");
  }
  const dataDir = path.resolve(getDataDir());
  const realDataDir = resolvePathThroughExistingAncestor(dataDir);
  const lowerDataDir = realDataDir.toLowerCase().replace(/\\/g, "/");
  if (
    lower === lowerDataDir ||
    lower.startsWith(`${lowerDataDir}/uploads`) ||
    lower.startsWith(`${lowerDataDir}/note-assets`)
  ) {
    throw new ApiError(400, "Refusing to sync inside PageWise's internal data folders");
  }
  return real;
}

export function getVaultSyncConfig(): { directory: string } {
  const db = getDb();
  const row = db
    .select({ value: schema.appSettings.value })
    .from(schema.appSettings)
    .where(eq(schema.appSettings.key, SYNC_DIR_SETTING_KEY))
    .get();
  return { directory: row?.value || "" };
}

export function saveVaultSyncConfig(rawDir: string): { directory: string } {
  const safeDir = rawDir.trim() ? assertSafeSyncDirectory(rawDir) : "";
  const db = getDb();
  const now = Date.now();
  db.insert(schema.appSettings)
    .values({ key: SYNC_DIR_SETTING_KEY, value: safeDir, updatedAt: now })
    .onConflictDoUpdate({
      target: schema.appSettings.key,
      set: { value: safeDir, updatedAt: now },
    })
    .run();
  return { directory: safeDir };
}

export function readManifest(dir: string): SyncManifest {
  const filePath = path.join(dir, SYNC_MANIFEST_FILE);
  if (!fs.existsSync(filePath)) {
    return { version: 3, lastSyncedAt: 0, entries: {} };
  }
  try {
    const parsed = JSON.parse(fs.readFileSync(filePath, "utf8")) as {
      lastSyncedAt?: number;
      entries?: Record<string, Partial<SyncManifestEntry>>;
    };
    if (parsed && parsed.entries && typeof parsed.entries === "object") {
      const normalized: Record<string, SyncManifestEntry> = {};
      for (const [noteId, entry] of Object.entries(parsed.entries)) {
        if (!entry || typeof entry.relPath !== "string") continue;
        const legacyHash = typeof entry.hash === "string" ? entry.hash : "";
        normalized[noteId] = {
          relPath: entry.relPath,
          diskHash:
            typeof entry.diskHash === "string" ? entry.diskHash : legacyHash,
          dbHash: typeof entry.dbHash === "string" ? entry.dbHash : legacyHash,
          title: typeof entry.title === "string" ? entry.title : undefined,
          conflict: entry.conflict === true,
          updatedAt: Number(entry.updatedAt || 0),
        };
      }
      return {
        version: 3,
        lastSyncedAt: Number(parsed.lastSyncedAt || 0),
        entries: normalized,
      };
    }
  } catch {
    // Ignore corrupted manifest; treat as initial sync
  }
  return { version: 3, lastSyncedAt: 0, entries: {} };
}

export function serializeNoteToObsidianMd(note: {
  id: string;
  title: string;
  content: string;
  category: string;
  tagsJson: string;
  aliasesJson: string;
  propertiesJson: string;
  dailyDate: string | null;
  isPinned: number;
}): string {
  const tags = safeJsonParse<string[]>(note.tagsJson, []);
  const aliases = safeJsonParse<string[]>(note.aliasesJson, []);
  const properties = safeJsonParse<Record<string, string>>(
    note.propertiesJson,
    {}
  );
  const lines: string[] = ["---", `pw_id: ${escapeYaml(note.id)}`];
  if (note.category && note.category !== "general") {
    lines.push(`category: ${escapeYaml(note.category)}`);
  }
  if (note.isPinned) {
    lines.push("pinned: true");
  }
  if (note.dailyDate) {
    lines.push(`daily_date: ${escapeYaml(note.dailyDate)}`);
  }
  if (tags.length > 0) {
    lines.push("tags:");
    for (const t of tags) {
      lines.push(`  - ${escapeYaml(t)}`);
    }
  }
  if (aliases.length > 0) {
    lines.push("aliases:");
    for (const a of aliases) {
      lines.push(`  - ${escapeYaml(a)}`);
    }
  }
  const propKeys = Object.keys(properties)
    .filter((k) => {
      const lower = k.toLowerCase();
      return (
        SAFE_PROP_KEY_RE.test(k) &&
        !RESERVED_FRONTMATTER_KEYS.has(lower) &&
        !lower.startsWith("pagewise_")
      );
    })
    .sort();
  for (const key of propKeys) {
    const val = properties[key];
    if (typeof val === "string" && val.length > 0) {
      lines.push(`${key}: ${escapeYaml(val)}`);
    }
  }
  lines.push("---", "", note.content.replace(/\r\n/g, "\n"));
  return lines.join("\n");
}

export function walkMarkdownFiles(
  rootDir: string,
  maxFiles = MAX_SYNC_FILES
): { files: string[]; truncated: boolean } {
  const results: string[] = [];
  let truncated = false;
  const walk = (cur: string) => {
    if (truncated) return;
    const entries = fs.readdirSync(cur, { withFileTypes: true });
    for (const entry of entries) {
      if (truncated) return;
      if (entry.name.startsWith(".")) continue; // Skip .obsidian, .git, .pagewise-trash, .pagewise-sync.json
      const abs = path.join(cur, entry.name);
      if (entry.isDirectory()) {
        walk(abs);
      } else if (entry.isFile() && /\.md$/i.test(entry.name)) {
        // Conflict copies are managed by sync itself and must never be counted
        // against the user-authored note limit or re-imported as notes.
        if (CONFLICT_FILE_RE.test(entry.name)) continue;
        if (results.length >= maxFiles) {
          truncated = true;
          return;
        }
        const rel = path.relative(rootDir, abs).replace(/\\/g, "/");
        results.push(rel);
      }
    }
  };
  if (fs.existsSync(rootDir)) walk(rootDir);
  return { files: results, truncated };
}

export function buildFolderPathMap(
  folders: Array<{ id: string; name: string; parentId: string | null }>
): Map<string, string> {
  const byId = new Map(folders.map((f) => [f.id, f]));
  const cache = new Map<string, string>();
  const resolve = (id: string, stack = new Set<string>()): string => {
    const cached = cache.get(id);
    if (cached !== undefined) return cached;
    if (stack.has(id)) return "";
    stack.add(id);
    const f = byId.get(id);
    if (!f) return "";
    const seg = sanitizeSegment(f.name, "Folder");
    const parent = f.parentId ? resolve(f.parentId, stack) : "";
    const full = parent ? `${parent}/${seg}` : seg;
    cache.set(id, full);
    return full;
  };
  for (const f of folders) resolve(f.id);
  return cache;
}

/**
 * Performs 3-way conflict-safe Markdown synchronization between PageWise Notes Vault (SQLite)
 * and a local Obsidian/Git Markdown directory, with safe `.pagewise-trash/` deletion tracking.
 */
