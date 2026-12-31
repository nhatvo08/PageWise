import fs from "fs";
import path from "path";
import { and, eq, isNull } from "drizzle-orm";
import { getDb, schema } from "@/db";
import { ApiError } from "@/shared/api/route-handler";
import { parseObsidianFrontmatter } from "./vault-io-service";
import { computeLineDiff, summarizeLineDiff } from "./lib/text-diff";
import { createNote, updateNote } from "./service";
import {
  assertPathWithinVault,
  assertSafeSyncDirectory,
  CONFLICT_FILE_RE,
  formatSyncTimestamp,
  getVaultSyncConfig,
  readManifest,
  SYNC_MANIFEST_FILE,
  SYNC_TRASH_DIR,
} from "./vault-sync-helpers";

export interface VaultSyncConflictItem {
  conflictFile: string;
  title: string;
  noteId: string | null;
  dbTitle: string | null;
  dbContent: string;
  diskContent: string;
  addedLines: number;
  removedLines: number;
  modifiedAt: number;
}

function walkConflictFiles(rootDir: string, limit = 100): string[] {
  const results: string[] = [];
  const walk = (cur: string) => {
    if (results.length >= limit) return;
    let entries: fs.Dirent[] = [];
    try {
      entries = fs.readdirSync(cur, { withFileTypes: true });
    } catch {
      return;
    }
    for (const entry of entries) {
      if (results.length >= limit) return;
      if (entry.name.startsWith(".")) continue;
      const abs = path.join(cur, entry.name);
      if (entry.isDirectory()) {
        walk(abs);
      } else if (entry.isFile() && CONFLICT_FILE_RE.test(entry.name)) {
        results.push(path.relative(rootDir, abs).replace(/\\/g, "/"));
      }
    }
  };
  if (fs.existsSync(rootDir)) walk(rootDir);
  return results;
}

export function listVaultSyncConflicts(rawDir?: string): {
  directory: string;
  conflicts: VaultSyncConflictItem[];
} {
  const configured = rawDir?.trim() || getVaultSyncConfig().directory;
  if (!configured) return { directory: "", conflicts: [] };

  const dir = assertSafeSyncDirectory(configured);
  if (!fs.existsSync(dir)) return { directory: dir, conflicts: [] };

  const db = getDb();
  const relFiles = walkConflictFiles(dir);
  const conflicts: VaultSyncConflictItem[] = [];

  for (const rel of relFiles) {
    const abs = path.join(dir, rel);
    try {
      const raw = fs.readFileSync(abs, "utf8");
      const stat = fs.statSync(abs);
      const parsed = parseObsidianFrontmatter(raw);
      const pwId = parsed.pwId || null;
      const dbNote = pwId
        ? db
            .select({
              id: schema.notes.id,
              title: schema.notes.title,
              content: schema.notes.content,
            })
            .from(schema.notes)
            .where(and(eq(schema.notes.id, pwId), isNull(schema.notes.deletedAt)))
            .get() ?? null
        : null;

      const dbContent = dbNote?.content ?? "";
      const diskContent = parsed.body;
      const summary = summarizeLineDiff(computeLineDiff(dbContent, diskContent));

      conflicts.push({
        conflictFile: rel,
        title: dbNote?.title || path.posix.basename(rel, ".md").replace(CONFLICT_FILE_RE, "").trim() || "Untitled",
        noteId: dbNote?.id ?? pwId,
        dbTitle: dbNote?.title ?? null,
        dbContent,
        diskContent,
        addedLines: summary.added,
        removedLines: summary.removed,
        modifiedAt: stat.mtimeMs,
      });
    } catch {
      // skip unreadable conflict file
    }
  }

  return { directory: dir, conflicts };
}

export function resolveVaultSyncConflict(input: {
  directory?: string;
  conflictFile: string;
  resolution: "keep_db" | "keep_disk" | "keep_both";
}): { ok: boolean; createdNoteId?: string } {
  const configured = input.directory?.trim() || getVaultSyncConfig().directory;
  if (!configured) throw new ApiError(400, "No sync directory configured");

  const dir = assertSafeSyncDirectory(configured);
  const realVaultDir = fs.realpathSync(dir);
  const normalizedRel = input.conflictFile.replace(/\\/g, "/").replace(/^\/+/, "");
  if (!CONFLICT_FILE_RE.test(path.posix.basename(normalizedRel))) {
    throw new ApiError(400, "Target file is not a PageWise conflict file");
  }

  const absConflict = path.join(realVaultDir, normalizedRel);
  assertPathWithinVault(absConflict, realVaultDir);
  if (!fs.existsSync(absConflict)) {
    throw new ApiError(404, "Conflict file not found on disk");
  }

  const raw = fs.readFileSync(absConflict, "utf8");
  const parsed = parseObsidianFrontmatter(raw);
  const noteId = parsed.pwId || null;
  let createdNoteId: string | undefined;

  if (input.resolution === "keep_disk" && noteId) {
    updateNote(noteId, { content: parsed.body });
  } else if (input.resolution === "keep_both") {
    const baseName = path.posix
      .basename(normalizedRel)
      .replace(CONFLICT_FILE_RE, "")
      .trim() || "Conflict Copy";
    const created = createNote({
      documentId: null,
      folderId: null,
      dailyDate: null,
      title: `${baseName} (Conflict Copy)`,
      content: parsed.body,
      category: "general",
      tags: parsed.tags,
      aliases: parsed.aliases,
      properties: {},
      unitIndex: null,
      unitLabel: "",
      isPinned: false,
      sourceType: "import",
    });
    createdNoteId = created.id;
  }

  // Safely archive resolved conflict file into .pagewise-trash
  const stamp = formatSyncTimestamp(Date.now());
  const trashDest = path.join(
    realVaultDir,
    SYNC_TRASH_DIR,
    stamp,
    path.posix.basename(normalizedRel)
  );
  assertPathWithinVault(trashDest, realVaultDir);
  fs.mkdirSync(path.dirname(trashDest), { recursive: true });
  fs.renameSync(absConflict, trashDest);

  // Clear conflict flag in manifest if present
  if (noteId) {
    const manifest = readManifest(realVaultDir);
    if (manifest.entries[noteId]) {
      manifest.entries[noteId].conflict = false;
      const manifestPath = path.join(realVaultDir, SYNC_MANIFEST_FILE);
      fs.writeFileSync(manifestPath, JSON.stringify(manifest, null, 2), "utf8");
    }
  }

  return { ok: true, createdNoteId };
}
