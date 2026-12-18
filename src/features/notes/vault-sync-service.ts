import crypto from "crypto";
import fs from "fs";
import path from "path";
import { eq } from "drizzle-orm";
import { getDataDir, getDb, getSqlite, schema } from "@/db";
import { createId, safeJsonParse } from "@/lib/utils";
import { ApiError } from "@/shared/api/route-handler";
import { extractInlineTags } from "./wikilink-parser";
import { rebuildAllNoteLinks } from "./link-index-service";
import { parseObsidianFrontmatter } from "./vault-io-service";

const SYNC_MANIFEST_FILE = ".pagewise-sync.json";
const SYNC_TRASH_DIR = ".pagewise-trash";
const SYNC_DIR_SETTING_KEY = "vaultSyncDir";
const MAX_SYNC_FILES = 3000;
const SAFE_PROP_KEY_RE = /^[A-Za-z0-9_-]{1,60}$/;
const RESERVED_FRONTMATTER_KEYS = new Set([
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
const CONFLICT_FILE_RE =
  /\(PageWise Conflict \d{4}-\d{2}-\d{2}(?:[_ ]\d{6})?(?: \d+)?\)\.md$/i;

interface SyncManifestEntry {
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

interface SyncManifest {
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

function sha256(text: string): string {
  return crypto
    .createHash("sha256")
    .update(text.replace(/\r\n/g, "\n"), "utf8")
    .digest("hex");
}

function formatSyncTimestamp(ms: number): string {
  const d = new Date(ms);
  const pad = (n: number) => String(n).padStart(2, "0");
  return `${d.getUTCFullYear()}-${pad(d.getUTCMonth() + 1)}-${pad(d.getUTCDate())}_${pad(d.getUTCHours())}${pad(d.getUTCMinutes())}${pad(d.getUTCSeconds())}`;
}

function sanitizeSegment(name: string, fallback: string): string {
  const cleaned = name
    .replace(/[<>:"/\\|?*\x00-\x1f]/g, " ")
    .replace(/\s+/g, " ")
    .trim()
    .replace(/^\.+|\.+$/g, "");
  return (cleaned || fallback).slice(0, 120);
}

function folderOfRelPath(relPath: string): string {
  const dir = path.posix.dirname(relPath.replace(/\\/g, "/"));
  return dir === "." ? "" : dir;
}

function buildDesiredNoteRelPath(folderPath: string, title: string): string {
  const safeTitle = sanitizeSegment(title || "Untitled", "Untitled");
  return folderPath ? `${folderPath}/${safeTitle}.md` : `${safeTitle}.md`;
}

function escapeYaml(val: string): string {
  return `"${val.replace(/\\/g, "\\\\").replace(/"/g, '\\"').replace(/\r?\n/g, " ")}"`;
}

function normalizeSyncTags(fmTags: string[], body: string): string[] {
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

function normalizeSyncAliases(rawAliases: string[]): string[] {
  return Array.from(
    new Set(rawAliases.map((a) => a.trim().slice(0, 120)).filter(Boolean))
  ).slice(0, 30);
}

function resolvePathThroughExistingAncestor(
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

function isPathInsideDir(candidatePath: string, rootDir: string): boolean {
  const rel = path.relative(rootDir, candidatePath);
  return rel === "" || (!rel.startsWith("..") && !path.isAbsolute(rel));
}

function assertPathWithinVault(absPath: string, realVaultDir: string): void {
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

function readManifest(dir: string): SyncManifest {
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

function serializeNoteToObsidianMd(note: {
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

function walkMarkdownFiles(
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

function buildFolderPathMap(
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
export function syncVaultWithLocalFolder(
  rawDir: string,
  options?: { dryRun?: boolean; maxFiles?: number }
): VaultFolderSyncResult {
  const dir = assertSafeSyncDirectory(rawDir);
  const dryRun = Boolean(options?.dryRun);

  if (!dryRun) {
    fs.mkdirSync(dir, { recursive: true });
    saveVaultSyncConfig(dir);
  }

  const db = getDb();
  const sqlite = getSqlite();
  const now = Date.now();
  const stamp = formatSyncTimestamp(now);
  const manifest = readManifest(dir);

  const folders = db.select().from(schema.noteFolders).all();
  const folderPathById = buildFolderPathMap(folders);
  const folderIdByRelPath = new Map<string, string>();
  for (const [fid, fpath] of folderPathById.entries()) {
    folderIdByRelPath.set(fpath.toLowerCase(), fid);
  }

  const ensureFolderChain = (relFolderPath: string): string | null => {
    if (!relFolderPath) return null;
    const segments = relFolderPath.split("/").filter(Boolean);
    let parentId: string | null = null;
    let accum = "";
    for (const seg of segments) {
      accum = accum ? `${accum}/${seg}` : seg;
      const key = accum.toLowerCase();
      const existingId = folderIdByRelPath.get(key);
      if (existingId) {
        parentId = existingId;
        continue;
      }
      const newId = createId("nf");
      if (!dryRun) {
        db.insert(schema.noteFolders)
          .values({
            id: newId,
            name: seg,
            parentId,
            icon: "",
            sortOrder: 0,
            createdAt: now,
            updatedAt: now,
          })
          .run();
      }
      folderIdByRelPath.set(key, newId);
      parentId = newId;
    }
    return parentId;
  };

  const dbNotes = db.select().from(schema.notes).all();
  const noteById = new Map(dbNotes.map((n) => [n.id, n]));
  const noteByRelPath = new Map<string, string>();
  for (const [nid, entry] of Object.entries(manifest.entries)) {
    noteByRelPath.set(entry.relPath.toLowerCase(), nid);
  }

  const maxSyncFiles =
    options?.maxFiles && options.maxFiles > 0
      ? Math.min(MAX_SYNC_FILES, Math.floor(options.maxFiles))
      : MAX_SYNC_FILES;
  const { files: diskRelFiles, truncated: diskScanTruncated } =
    walkMarkdownFiles(dir, maxSyncFiles);
  const diskByRelLower = new Map<
    string,
    { relPath: string; raw: string; hash: string }
  >();
  for (const rel of diskRelFiles) {
    if (CONFLICT_FILE_RE.test(rel)) continue;
    const raw = fs.readFileSync(path.join(dir, rel), "utf8");
    diskByRelLower.set(rel.toLowerCase(), {
      relPath: rel,
      raw,
      hash: sha256(raw),
    });
  }

  let pushedCreated = 0;
  let pushedUpdated = 0;
  let pulledCreated = 0;
  let pulledUpdated = 0;
  let trashedOnDisk = 0;
  let deletedInDb = 0;
  let unchanged = 0;
  const conflicts: VaultFolderSyncResult["conflicts"] = [];
  const trashedFiles: VaultFolderSyncResult["trashedFiles"] = [];
  const nextEntries: Record<string, SyncManifestEntry> = {};
  const handledNoteIds = new Set<string>();
  let dbMutated = false;

  // Filesystem mutations are planned during the DB transaction and executed
  // only after it commits. Otherwise a failed DB write would still leave files
  // renamed/trashed/deleted on disk with no matching DB state.
  type PendingFsOp =
    | { type: "write"; relPath: string; content: string }
    | { type: "rename"; fromRel: string; toRel: string };
  const pendingFsOps: PendingFsOp[] = [];
  const plannedDestPaths = new Set<string>();
  const plannedRemovedPaths = new Set<string>();

  const relExistsOrPlanned = (relPath: string): boolean => {
    const key = relPath.toLowerCase();
    if (plannedDestPaths.has(key)) return true;
    if (plannedRemovedPaths.has(key)) return false;
    return fs.existsSync(path.join(dir, relPath));
  };

  const queueWriteFile = (relPath: string, content: string): void => {
    const key = relPath.toLowerCase();
    plannedDestPaths.add(key);
    plannedRemovedPaths.delete(key);
    if (!dryRun) {
      pendingFsOps.push({ type: "write", relPath, content });
    }
  };

  const queueRenameFile = (fromRel: string, toRel: string): void => {
    const fromKey = fromRel.toLowerCase();
    const toKey = toRel.toLowerCase();
    plannedRemovedPaths.add(fromKey);
    plannedDestPaths.add(toKey);
    if (!dryRun) {
      pendingFsOps.push({ type: "rename", fromRel, toRel });
    }
  };

  const chooseUniqueNoteRelPath = (
    desiredRelPath: string,
    currentRelPath?: string
  ): string => {
    const currentLower = currentRelPath?.toLowerCase();
    const parsed = path.posix.parse(desiredRelPath);
    let candidate = desiredRelPath;
    let suffix = 2;
    while (
      candidate.toLowerCase() !== currentLower &&
      relExistsOrPlanned(candidate)
    ) {
      candidate = parsed.dir
        ? `${parsed.dir}/${parsed.name} (${suffix++}).md`
        : `${parsed.name} (${suffix++}).md`;
    }
    return candidate;
  };

  const chooseConflictRelPath = (
    cleanRelFolder: string,
    baseTitle: string
  ): string => {
    const makePath = (suffix?: number) => {
      const stem = `${baseTitle} (PageWise Conflict ${stamp}${suffix !== undefined ? ` ${suffix}` : ""})`;
      return cleanRelFolder ? `${cleanRelFolder}/${stem}.md` : `${stem}.md`;
    };
    let candidate = makePath();
    let suffix = 2;
    while (relExistsOrPlanned(candidate)) {
      candidate = makePath(suffix++);
    }
    return candidate;
  };

  const planTrashMove = (relPath: string): string => {
    const parsed = path.posix.parse(relPath);
    const safeBase = sanitizeSegment(parsed.name || "Untitled", "Untitled");
    const subDir = parsed.dir
      ? `${SYNC_TRASH_DIR}/${parsed.dir}`
      : SYNC_TRASH_DIR;
    let trashRel = `${subDir}/${safeBase}_${stamp}.md`;
    let suffix = 2;
    while (relExistsOrPlanned(trashRel)) {
      trashRel = `${subDir}/${safeBase}_${stamp}_${suffix++}.md`;
    }
    queueRenameFile(relPath, trashRel);
    return trashRel;
  };

  // 1. Inspect every Markdown file on disk (Pull / Conflict / Push-over-disk / Safe Trash)
  // Process files whose relPath matches an existing manifest entry first so a duplicated
  // copy (e.g. "Note Copy.md" sorting before "Note.md") can never hijack the original pw_id.
  const orderedDiskItems = Array.from(diskByRelLower.values()).sort((a, b) => {
    const aKnown = noteByRelPath.has(a.relPath.toLowerCase()) ? 0 : 1;
    const bKnown = noteByRelPath.has(b.relPath.toLowerCase()) ? 0 : 1;
    if (aKnown !== bKnown) return aKnown - bKnown;
    return a.relPath.localeCompare(b.relPath);
  });

  const syncTx = sqlite.transaction(() => {
    for (const diskItem of orderedDiskItems) {
      const parsedFm = parseObsidianFrontmatter(diskItem.raw);
      const pwIdProp = parsedFm.pwId?.trim() || "";
      const relMatchedId = noteByRelPath.get(diskItem.relPath.toLowerCase()) || null;

      // Path identity (from the manifest) wins over the in-file pw_id when the
      // pw_id's own file is still present somewhere else — that is a copy, not
      // a move, and must not hijack the original note. If the pw_id's old path
      // disappeared, the file was moved/renamed and pw_id is the correct match.
      let matchedNoteId: string | null = null;
      if (relMatchedId && !handledNoteIds.has(relMatchedId)) {
        const pwEntry = pwIdProp ? manifest.entries[pwIdProp] : undefined;
        const pwIsUnhandledKnown =
          Boolean(pwIdProp) &&
          !handledNoteIds.has(pwIdProp) &&
          (noteById.has(pwIdProp) || Boolean(pwEntry));
        const pwPathStillOnDisk = Boolean(
          pwEntry && diskByRelLower.has(pwEntry.relPath.toLowerCase())
        );
        if (
          pwIsUnhandledKnown &&
          pwIdProp !== relMatchedId &&
          pwEntry &&
          !pwPathStillOnDisk
        ) {
          matchedNoteId = pwIdProp;
        } else {
          matchedNoteId = relMatchedId;
        }
      } else if (
        !relMatchedId &&
        pwIdProp &&
        !handledNoteIds.has(pwIdProp) &&
        (noteById.has(pwIdProp) || manifest.entries[pwIdProp])
      ) {
        matchedNoteId = pwIdProp;
      }

      const fileBaseTitle = path.posix
        .basename(diskItem.relPath)
        .replace(/\.md$/i, "");
      const relFolder = path.posix.dirname(diskItem.relPath);
      const cleanRelFolder = relFolder === "." ? "" : relFolder;

      // Previously synced note that was deleted from PageWise DB
      if (matchedNoteId && !noteById.has(matchedNoteId)) {
        const prevEntry = manifest.entries[matchedNoteId];
        const diskUnchangedSinceSync =
          Boolean(prevEntry?.diskHash) && diskItem.hash === prevEntry.diskHash;
        if (diskUnchangedSinceSync) {
          const trashRelPath = planTrashMove(diskItem.relPath);
          trashedOnDisk += 1;
          trashedFiles.push({
            noteId: matchedNoteId,
            title: prevEntry.title || fileBaseTitle,
            originalRelPath: diskItem.relPath,
            trashRelPath,
          });
          handledNoteIds.add(matchedNoteId);
          continue;
        }
        // Disk file was modified after DB deletion -> preserve edits by re-importing as a new note
        matchedNoteId = null;
      }

      if (!matchedNoteId || !noteById.has(matchedNoteId)) {
        // Brand-new file on disk -> Pull into PageWise DB
        const newNoteId = createId("note");
        const folderId = ensureFolderChain(cleanRelFolder);
        const importedTitle =
          (parsedFm.title || fileBaseTitle || "Untitled").trim().slice(0, 300) ||
          "Untitled";
        const body = parsedFm.body;
        const mergedTags = normalizeSyncTags(parsedFm.tags, body);
        const cleanAliases = normalizeSyncAliases(parsedFm.aliases);
        const category = parsedFm.category || "general";
        const isPinned = parsedFm.isPinned ? 1 : 0;
        const dailyDate = parsedFm.dailyDate || null;
        const propertiesJson = JSON.stringify(parsedFm.properties);

        const newRecord = {
          id: newNoteId,
          documentId: null,
          folderId,
          title: importedTitle,
          content: body,
          category,
          tagsJson: JSON.stringify(mergedTags),
          aliasesJson: JSON.stringify(cleanAliases),
          propertiesJson,
          dailyDate,
          unitIndex: null,
          unitLabel: "",
          isPinned,
          sourceType: "import",
          createdAt: now,
          updatedAt: now,
        };

        if (!dryRun) {
          db.insert(schema.notes).values(newRecord).run();
          dbMutated = true;
        }
        pulledCreated += 1;
        handledNoteIds.add(newNoteId);
        nextEntries[newNoteId] = {
          relPath: diskItem.relPath,
          diskHash: diskItem.hash,
          dbHash: sha256(serializeNoteToObsidianMd(newRecord)),
          title: importedTitle,
          updatedAt: now,
        };
        continue;
      }

      const note = noteById.get(matchedNoteId)!;
      handledNoteIds.add(note.id);
      const dbSerialized = serializeNoteToObsidianMd(note);
      const dbHash = sha256(dbSerialized);
      const prevEntry = manifest.entries[note.id];
      const prevDiskHash = prevEntry?.diskHash || "";
      const prevDbHash = prevEntry?.dbHash || "";
      const diskMoved =
        Boolean(prevEntry) &&
        diskItem.relPath.toLowerCase() !== prevEntry.relPath.toLowerCase();
      const diskRenamed =
        Boolean(prevEntry) &&
        path.posix.basename(prevEntry.relPath).toLowerCase() !==
          path.posix.basename(diskItem.relPath).toLowerCase();
      const prevFolderPath = prevEntry
        ? folderOfRelPath(prevEntry.relPath)
        : cleanRelFolder;
      const dbFolderPath = note.folderId
        ? folderPathById.get(note.folderId) || ""
        : "";
      const dbTitleChanged =
        Boolean(prevEntry) &&
        prevEntry.title !== undefined &&
        note.title !== prevEntry.title;
      const dbFolderChanged =
        Boolean(prevEntry) &&
        dbFolderPath.toLowerCase() !== prevFolderPath.toLowerCase();
      const diskTitle =
        (parsedFm.title || "").trim() ||
        (diskRenamed ? fileBaseTitle : note.title) ||
        fileBaseTitle;
      const diskChanged =
        prevDiskHash !== "" ? diskItem.hash !== prevDiskHash : true;
      const dbContentChanged =
        prevDbHash !== "" ? dbHash !== prevDbHash : false;
      const dbChanged =
        dbContentChanged || dbTitleChanged || dbFolderChanged;
      const contentEqual = diskItem.hash === dbHash;
      const carryConflict = Boolean(prevEntry?.conflict);

      if (contentEqual) {
        // Content is identical; reconcile pure metadata/path changes.
        let nextTitle = note.title;
        let nextFolderId = note.folderId ?? null;
        let nextRelPath = diskItem.relPath;
        let metadataPulled = false;
        let pathPushed = false;

        if (diskMoved) {
          // User moved/renamed the file in Obsidian: adopt its title/folder.
          const adoptedTitle = diskTitle.slice(0, 300) || "Untitled";
          const adoptedFolderId = ensureFolderChain(cleanRelFolder);
          if (adoptedTitle !== note.title) {
            nextTitle = adoptedTitle;
            metadataPulled = true;
          }
          if (adoptedFolderId !== (note.folderId ?? null)) {
            nextFolderId = adoptedFolderId;
            metadataPulled = true;
          }
        } else if (dbTitleChanged || dbFolderChanged) {
          // PageWise rename/move: push the file rename/move to disk.
          const desiredRel = buildDesiredNoteRelPath(
            dbFolderPath,
            note.title || fileBaseTitle
          );
          if (desiredRel.toLowerCase() !== diskItem.relPath.toLowerCase()) {
            const targetRel = chooseUniqueNoteRelPath(
              desiredRel,
              diskItem.relPath
            );
            if (targetRel.toLowerCase() !== diskItem.relPath.toLowerCase()) {
              queueRenameFile(diskItem.relPath, targetRel);
              nextRelPath = targetRel;
              pathPushed = true;
            }
          }
        }

        if (metadataPulled) {
          if (!dryRun) {
            db.update(schema.notes)
              .set({
                title: nextTitle,
                folderId: nextFolderId,
                updatedAt: now,
              })
              .where(eq(schema.notes.id, note.id))
              .run();
            dbMutated = true;
          }
          pulledUpdated += 1;
        } else if (pathPushed) {
          pushedUpdated += 1;
        } else {
          unchanged += 1;
        }

        nextEntries[note.id] = {
          relPath: nextRelPath,
          diskHash: diskItem.hash,
          dbHash,
          title: nextTitle,
          updatedAt: metadataPulled ? now : note.updatedAt,
        };
        continue;
      }

      if (!diskChanged && !dbChanged) {
        // Neither disk nor DB changed since the last pull/conflict snapshot
        unchanged += 1;
        nextEntries[note.id] = {
          relPath: diskItem.relPath,
          diskHash: diskItem.hash,
          dbHash,
          title: note.title || fileBaseTitle,
          ...(carryConflict ? { conflict: true } : {}),
          updatedAt: prevEntry?.updatedAt || note.updatedAt,
        };
        continue;
      }

      if (diskChanged && dbChanged) {
        // True 3-way conflict: keep disk file intact, write timestamped conflict copy of DB note
        const conflictRel = chooseConflictRelPath(
          cleanRelFolder,
          fileBaseTitle
        );
        queueWriteFile(conflictRel, dbSerialized);
        conflicts.push({
          noteId: note.id,
          title: note.title || fileBaseTitle,
          relPath: diskItem.relPath,
          conflictFile: conflictRel,
        });
        // Record BOTH current diskHash and dbHash so the next sync does not overwrite disk!
        nextEntries[note.id] = {
          relPath: diskItem.relPath,
          diskHash: diskItem.hash,
          dbHash,
          title: note.title || fileBaseTitle,
          conflict: true,
          updatedAt: now,
        };
      } else if (diskChanged && !dbChanged) {
        // Disk is newer -> Pull full update into DB
        const mergedTags = normalizeSyncTags(parsedFm.tags, parsedFm.body);
        const cleanAliases = normalizeSyncAliases(parsedFm.aliases);
        const nextFolderId = diskMoved
          ? ensureFolderChain(cleanRelFolder)
          : note.folderId ?? null;
        const nextTitle = diskTitle.slice(0, 300) || "Untitled";
        const nextCategory = parsedFm.category ?? note.category;
        const nextDailyDate =
          parsedFm.dailyDate !== undefined ? parsedFm.dailyDate : note.dailyDate;
        const nextIsPinned =
          parsedFm.isPinned !== undefined
            ? parsedFm.isPinned
              ? 1
              : 0
            : note.isPinned;
        const nextPropertiesJson = JSON.stringify(parsedFm.properties);

        const updatedSnapshot = {
          ...note,
          title: nextTitle,
          content: parsedFm.body,
          folderId: nextFolderId,
          category: nextCategory,
          tagsJson: JSON.stringify(mergedTags),
          aliasesJson: JSON.stringify(cleanAliases),
          propertiesJson: nextPropertiesJson,
          dailyDate: nextDailyDate,
          isPinned: nextIsPinned,
        };

        if (!dryRun) {
          db.update(schema.notes)
            .set({
              title: updatedSnapshot.title,
              content: updatedSnapshot.content,
              folderId: updatedSnapshot.folderId,
              category: updatedSnapshot.category,
              tagsJson: updatedSnapshot.tagsJson,
              aliasesJson: updatedSnapshot.aliasesJson,
              propertiesJson: updatedSnapshot.propertiesJson,
              dailyDate: updatedSnapshot.dailyDate,
              isPinned: updatedSnapshot.isPinned,
              updatedAt: now,
            })
            .where(eq(schema.notes.id, note.id))
            .run();
          dbMutated = true;
        }
        pulledUpdated += 1;
        nextEntries[note.id] = {
          relPath: diskItem.relPath,
          diskHash: diskItem.hash,
          dbHash: sha256(serializeNoteToObsidianMd(updatedSnapshot)),
          title: nextTitle,
          updatedAt: now,
        };
      } else {
        // DB is newer -> push update to disk. If a conflict was still open,
        // preserve the current disk version in a conflict copy first.
        if (carryConflict) {
          const backupRel = chooseConflictRelPath(
            cleanRelFolder,
            fileBaseTitle
          );
          queueWriteFile(backupRel, diskItem.raw);
          conflicts.push({
            noteId: note.id,
            title: note.title || fileBaseTitle,
            relPath: diskItem.relPath,
            conflictFile: backupRel,
          });
        }
        let targetRel = diskItem.relPath;
        if (dbTitleChanged || dbFolderChanged) {
          const desiredRel = buildDesiredNoteRelPath(
            dbFolderPath,
            note.title || fileBaseTitle
          );
          const chosenRel = chooseUniqueNoteRelPath(
            desiredRel,
            diskItem.relPath
          );
          if (chosenRel.toLowerCase() !== diskItem.relPath.toLowerCase()) {
            queueRenameFile(diskItem.relPath, chosenRel);
            targetRel = chosenRel;
          }
        }
        queueWriteFile(targetRel, dbSerialized);
        pushedUpdated += 1;
        nextEntries[note.id] = {
          relPath: targetRel,
          diskHash: dbHash,
          dbHash,
          title: note.title || fileBaseTitle,
          updatedAt: note.updatedAt,
        };
      }
    }

    // 2. Inspect DB notes not present on disk (Delete in DB if removed from disk, or Push new DB note)
    if (diskScanTruncated) {
      // The disk scan hit its safety cap, so an unseen file does NOT mean it was
      // deleted. Never delete or push unmatched DB notes in this state; keep
      // their manifest entries so a later full scan can reconcile them.
      for (const note of dbNotes) {
        if (handledNoteIds.has(note.id)) continue;
        const prevEntry = manifest.entries[note.id];
        if (prevEntry && !nextEntries[note.id]) {
          nextEntries[note.id] = prevEntry;
        }
      }
    } else {
      for (const note of dbNotes) {
        if (handledNoteIds.has(note.id)) continue;

        const md = serializeNoteToObsidianMd(note);
        const currentDbHash = sha256(md);
        const prevEntry = manifest.entries[note.id];
        const folderRel = note.folderId
          ? folderPathById.get(note.folderId) || ""
          : "";

        // Previously synced note whose disk file was removed
        if (
          prevEntry &&
          prevEntry.dbHash &&
          currentDbHash === prevEntry.dbHash &&
          prevEntry.title === note.title &&
          folderRel.toLowerCase() ===
            folderOfRelPath(prevEntry.relPath).toLowerCase()
        ) {
          if (!dryRun) {
            db.delete(schema.notes).where(eq(schema.notes.id, note.id)).run();
            dbMutated = true;
          }
          deletedInDb += 1;
          continue;
        }

        const desiredRel = buildDesiredNoteRelPath(
          folderRel,
          note.title || "Untitled"
        );
        const relPath = chooseUniqueNoteRelPath(desiredRel);
        queueWriteFile(relPath, md);
        pushedCreated += 1;
        nextEntries[note.id] = {
          relPath,
          diskHash: currentDbHash,
          dbHash: currentDbHash,
          title: note.title || "Untitled",
          updatedAt: note.updatedAt,
        };
      }
    }

    if (dbMutated) {
      rebuildAllNoteLinks();
    }
  });

  syncTx();

  if (!dryRun) {
    const realVaultDir = fs.realpathSync(dir);
    // Apply filesystem mutations only after the DB transaction has committed.
    for (const op of pendingFsOps) {
      if (op.type === "write") {
        const absPath = path.join(dir, op.relPath);
        assertPathWithinVault(absPath, realVaultDir);
        const parentDir = path.dirname(absPath);
        fs.mkdirSync(parentDir, { recursive: true });
        if (!isPathInsideDir(fs.realpathSync(parentDir), realVaultDir)) {
          throw new ApiError(
            400,
            "Refusing to write outside the sync directory via symlink"
          );
        }
        fs.writeFileSync(absPath, op.content, "utf8");
      } else {
        const absFrom = path.join(dir, op.fromRel);
        const absTo = path.join(dir, op.toRel);
        assertPathWithinVault(absFrom, realVaultDir);
        assertPathWithinVault(absTo, realVaultDir);
        const parentTo = path.dirname(absTo);
        fs.mkdirSync(parentTo, { recursive: true });
        if (!isPathInsideDir(fs.realpathSync(parentTo), realVaultDir)) {
          throw new ApiError(
            400,
            "Refusing to move file outside the sync directory via symlink"
          );
        }
        fs.renameSync(absFrom, absTo);
      }
    }
    const nextManifest: SyncManifest = {
      version: 3,
      lastSyncedAt: now,
      entries: nextEntries,
    };
    const manifestPath = path.join(dir, SYNC_MANIFEST_FILE);
    const tmpManifestPath = `${manifestPath}.tmp-${process.pid}-${Date.now()}`;
    fs.writeFileSync(
      tmpManifestPath,
      JSON.stringify(nextManifest, null, 2),
      "utf8"
    );
    fs.renameSync(tmpManifestPath, manifestPath);
  }

  return {
    directory: dir,
    dryRun,
    pushedCreated,
    pushedUpdated,
    pulledCreated,
    pulledUpdated,
    trashedOnDisk,
    deletedInDb,
    unchanged,
    truncated: diskScanTruncated,
    trashedFiles,
    conflicts,
    lastSyncedAt: now,
  };
}
