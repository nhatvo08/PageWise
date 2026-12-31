import fs from "fs";
import path from "path";
import { isNull } from "drizzle-orm";
import { getDb, getSqlite, schema } from "@/db";
import { createId } from "@/lib/utils";
import {
  buildFolderPathMap, CONFLICT_FILE_RE, formatSyncTimestamp, MAX_SYNC_FILES, readManifest,
  sha256, walkMarkdownFiles,
} from "./vault-sync-helpers";

interface PrepareSyncFoldersArgs {
  dir: string;
  dryRun: boolean;
  options: { dryRun?: boolean; maxFiles?: number; } | undefined;
}

export function prepareSyncFolders({ dir, dryRun, options }: PrepareSyncFoldersArgs) {
  const db = getDb();
  const sqlite = getSqlite();
  const now = Date.now();
  const stamp = formatSyncTimestamp(now);
  const manifest = readManifest(dir);

  const folders = db
    .select()
    .from(schema.noteFolders)
    .where(isNull(schema.noteFolders.deletedAt))
    .all();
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

  const dbNotes = db
    .select()
    .from(schema.notes)
    .where(isNull(schema.notes.deletedAt))
    .all();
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

  return {
    stamp, diskByRelLower, noteByRelPath, sqlite, manifest, noteById, ensureFolderChain, now,
    db, folderPathById, diskScanTruncated, dbNotes,
  };
}
