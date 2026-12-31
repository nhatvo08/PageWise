import fs from "node:fs";
import path from "node:path";
import { eq } from "drizzle-orm";
import { getDataDir, getDb, getSqlite, getVecExtensionState, schema } from "@/db";
import { ApiError } from "@/shared/api/route-handler";
import { countOrphanScopeOverrides } from "./governance-service";
import { runControlCenterRepairAction } from "./control-center-service";
import type {
  OrphanFileItemDTO,
  SystemMaintenanceSnapshotDTO,
} from "./governance-types";

const MEDIA_FOLDERS = [
  "uploads",
  "note-assets",
  "note-attachments",
  "course-audio",
] as const;

type MediaFolder = (typeof MEDIA_FOLDERS)[number];

function walkFiles(rootDir: string, folder: MediaFolder): Array<{
  relativePath: string;
  folder: MediaFolder;
  bytes: number;
  modifiedAt: number;
}> {
  const base = path.join(rootDir, folder);
  if (!fs.existsSync(base) || !fs.lstatSync(base).isDirectory()) return [];
  const results: Array<{
    relativePath: string;
    folder: MediaFolder;
    bytes: number;
    modifiedAt: number;
  }> = [];

  const visit = (currentDir: string, relPrefix: string) => {
    for (const entry of fs.readdirSync(currentDir, { withFileTypes: true })) {
      const rel = relPrefix ? `${relPrefix}/${entry.name}` : entry.name;
      const full = path.join(currentDir, entry.name);
      if (entry.isDirectory()) {
        visit(full, rel);
      } else if (entry.isFile()) {
        try {
          const stat = fs.lstatSync(full);
          results.push({
            relativePath: `${folder}/${rel}`,
            folder,
            bytes: stat.size,
            modifiedAt: Math.trunc(stat.mtimeMs),
          });
        } catch {
          // ignore transient file
        }
      }
    }
  };
  visit(base, "");
  return results;
}

function collectReferencedMediaNames(): {
  uploadNames: Set<string>;
  noteAssetNames: Set<string>;
  noteAttachmentPaths: Set<string>;
  courseAudioNames: Set<string>;
} {
  const db = getDb();
  const uploadNames = new Set<string>();
  const noteAssetNames = new Set<string>();
  const noteAttachmentPaths = new Set<string>();
  const courseAudioNames = new Set<string>();

  const addBase = (set: Set<string>, raw: string | null | undefined) => {
    if (!raw) return;
    const norm = raw.replace(/\\/g, "/");
    const base = path.posix.basename(norm);
    if (base) set.add(base.toLowerCase());
  };

  // Document file paths + rendered content image refs
  const docs = db
    .select({
      filePath: schema.documents.filePath,
      renderedJson: schema.documents.renderedJson,
    })
    .from(schema.documents)
    .all();
  for (const doc of docs) {
    addBase(uploadNames, doc.filePath);
    if (doc.renderedJson) {
      const matches = doc.renderedJson.match(/(?:uploads|web-images|media)[/\\][A-Za-z0-9._-]+/gi);
      if (matches) {
        for (const m of matches) addBase(uploadNames, m);
      }
    }
  }

  // Notes content referencing note-assets / uploads
  const notes = db.select({ content: schema.notes.content }).from(schema.notes).all();
  for (const note of notes) {
    if (!note.content) continue;
    const assetMatches = note.content.match(/note-assets[/\\][A-Za-z0-9._-]+/gi);
    if (assetMatches) {
      for (const m of assetMatches) addBase(noteAssetNames, m);
    }
    const rawIds = note.content.match(/[A-Za-z0-9_-]+\.(?:png|jpe?g|webp|gif|svg|mp3|wav|pdf)/gi);
    if (rawIds) {
      for (const id of rawIds) {
        noteAssetNames.add(id.toLowerCase());
        uploadNames.add(id.toLowerCase());
      }
    }
  }

  // Note attachments table
  try {
    const attachments = db
      .select({ storedName: schema.noteAttachments.storedName })
      .from(schema.noteAttachments)
      .all();
    for (const att of attachments) {
      addBase(noteAttachmentPaths, att.storedName);
    }
  } catch {
    // ignore if unavailable
  }

  // Course studio audio items
  try {
    const studioItems = db
      .select({
        audioFilePath: schema.courseStudioItems.audioFilePath,
        payloadJson: schema.courseStudioItems.payloadJson,
      })
      .from(schema.courseStudioItems)
      .all();
    for (const item of studioItems) {
      addBase(courseAudioNames, item.audioFilePath);
      if (item.payloadJson) {
        const audioMatches = item.payloadJson.match(/[A-Za-z0-9_-]+\.(?:mp3|wav|ogg|m4a)/gi);
        if (audioMatches) {
          for (const m of audioMatches) courseAudioNames.add(m.toLowerCase());
        }
      }
    }
  } catch {
    // ignore
  }

  return { uploadNames, noteAssetNames, noteAttachmentPaths, courseAudioNames };
}

export function scanOrphanMediaFiles(): {
  scannedAt: number;
  totalFiles: number;
  totalBytes: number;
  items: OrphanFileItemDTO[];
} {
  const dataDir = getDataDir();
  const refs = collectReferencedMediaNames();
  const items: OrphanFileItemDTO[] = [];

  for (const folder of MEDIA_FOLDERS) {
    const files = walkFiles(dataDir, folder);
    for (const f of files) {
      const base = path.posix.basename(f.relativePath).toLowerCase();
      // Never flag web-images subfolder files heuristically if referenced in HTML/MD
      if (folder === "uploads" && f.relativePath.startsWith("uploads/web-images/")) {
        continue;
      }
      let referenced = false;
      if (folder === "uploads") referenced = refs.uploadNames.has(base);
      else if (folder === "note-assets") referenced = refs.noteAssetNames.has(base);
      else if (folder === "note-attachments") referenced = refs.noteAttachmentPaths.has(base);
      else if (folder === "course-audio") referenced = refs.courseAudioNames.has(base);

      if (!referenced) {
        items.push(f);
      }
    }
  }

  items.sort((a, b) => b.bytes - a.bytes);
  const totalBytes = items.reduce((s, item) => s + item.bytes, 0);
  return {
    scannedAt: Date.now(),
    totalFiles: items.length,
    totalBytes,
    items: items.slice(0, 200),
  };
}

export function getSystemMaintenanceSnapshot(options?: {
  scanOrphans?: boolean;
}): SystemMaintenanceSnapshotDTO {
  const sqlite = getSqlite();
  const dataDir = getDataDir();
  const dbPath = path.join(dataDir, "pagewise.db");

  const journalMode = String(sqlite.pragma("journal_mode", { simple: true }) ?? "unknown");
  const pageSize = Number(sqlite.pragma("page_size", { simple: true }) ?? 4096);
  const pageCount = Number(sqlite.pragma("page_count", { simple: true }) ?? 0);
  const freelistCount = Number(sqlite.pragma("freelist_count", { simple: true }) ?? 0);
  const fragmentationPct =
    pageCount > 0 ? Number(((freelistCount / pageCount) * 100).toFixed(2)) : 0;
  const quickCheck = String(sqlite.pragma("quick_check", { simple: true }) ?? "unknown");

  const dbBytes = fs.lstatSync(dbPath, { throwIfNoEntry: false })?.size ?? 0;
  const walBytes = fs.lstatSync(dbPath + "-wal", { throwIfNoEntry: false })?.size ?? 0;
  const shmBytes = fs.lstatSync(dbPath + "-shm", { throwIfNoEntry: false })?.size ?? 0;

  const vecState = getVecExtensionState();

  const totalChunks = Number(
    sqlite.prepare("SELECT count(*) FROM document_chunks").pluck().get() ?? 0
  );
  let ftsRows = 0;
  try {
    ftsRows = Number(
      sqlite.prepare("SELECT count(*) FROM document_chunks_fts").pluck().get() ?? 0
    );
  } catch {
    ftsRows = 0;
  }

  const embeddedChunks = Number(
    sqlite
      .prepare("SELECT count(*) FROM document_chunks WHERE embedding IS NOT NULL")
      .pluck()
      .get() ?? 0
  );
  const embeddingModels = sqlite
    .prepare(
      `SELECT embedding_model AS model, count(*) AS count
       FROM document_chunks
       WHERE embedding IS NOT NULL AND embedding_model != ''
       GROUP BY embedding_model
       ORDER BY count DESC`
    )
    .all() as Array<{ model: string; count: number }>;

  const folders: Record<string, { bytes: number; fileCount: number }> = {};
  let totalMediaBytes = 0;
  for (const folder of MEDIA_FOLDERS) {
    const files = walkFiles(dataDir, folder);
    const bytes = files.reduce((s, f) => s + f.bytes, 0);
    folders[folder] = { bytes, fileCount: files.length };
    totalMediaBytes += bytes;
  }

  const orphanOverridesCount = countOrphanScopeOverrides();

  return {
    sqlite: {
      journalMode,
      pageSize,
      pageCount,
      freelistCount,
      fragmentationPct,
      dbBytes,
      walBytes,
      shmBytes,
      quickCheck,
      vecLoaded: vecState.available,
      vecError: vecState.error ?? null,
    },
    indexes: {
      totalChunks,
      ftsRows,
      ftsSynced: totalChunks === ftsRows,
      embeddedChunks,
      embeddingCoveragePct:
        totalChunks > 0 ? Math.round((embeddedChunks / totalChunks) * 100) : 100,
      embeddingModels,
      hasEmbeddingModelMismatch: embeddingModels.length > 1,
    },
    storage: {
      folders,
      totalMediaBytes,
      orphanOverridesCount,
    },
    ...(options?.scanOrphans ? { orphanScan: scanOrphanMediaFiles() } : {}),
  };
}

export type MaintenanceActionType =
  | "wal_checkpoint"
  | "vacuum"
  | "rebuild_fts"
  | "purge_orphan_overrides"
  | "clean_orphans";

export function runSystemMaintenanceAction(input: {
  action: MaintenanceActionType;
  dryRun?: boolean;
  paths?: string[];
}): {
  ok: true;
  action: MaintenanceActionType;
  dryRun: boolean;
  affectedCount: number;
  reclaimedBytes: number;
  details: string;
} {
  const sqlite = getSqlite();
  const dataDir = getDataDir();
  const dryRun = Boolean(input.dryRun);

  if (input.action === "wal_checkpoint") {
    const walBefore =
      fs.lstatSync(path.join(dataDir, "pagewise.db-wal"), { throwIfNoEntry: false })?.size ?? 0;
    if (dryRun) {
      return {
        ok: true,
        action: input.action,
        dryRun: true,
        affectedCount: 1,
        reclaimedBytes: walBefore,
        details: `WAL size currently ${(walBefore / 1048576).toFixed(2)} MiB.`,
      };
    }
    sqlite.pragma("wal_checkpoint(TRUNCATE)");
    const walAfter =
      fs.lstatSync(path.join(dataDir, "pagewise.db-wal"), { throwIfNoEntry: false })?.size ?? 0;
    return {
      ok: true,
      action: input.action,
      dryRun: false,
      affectedCount: 1,
      reclaimedBytes: Math.max(0, walBefore - walAfter),
      details: `WAL checkpoint completed (${(walBefore / 1048576).toFixed(2)} → ${(walAfter / 1048576).toFixed(2)} MiB).`,
    };
  }

  if (input.action === "vacuum") {
    const dbPath = path.join(dataDir, "pagewise.db");
    const sizeBefore = fs.lstatSync(dbPath, { throwIfNoEntry: false })?.size ?? 0;
    const freelist = Number(sqlite.pragma("freelist_count", { simple: true }) ?? 0);
    const pageSize = Number(sqlite.pragma("page_size", { simple: true }) ?? 4096);
    if (dryRun) {
      return {
        ok: true,
        action: input.action,
        dryRun: true,
        affectedCount: freelist,
        reclaimedBytes: freelist * pageSize,
        details: `${freelist} free page(s) (~${((freelist * pageSize) / 1048576).toFixed(2)} MiB reclaimable).`,
      };
    }
    sqlite.exec("VACUUM; ANALYZE;");
    const sizeAfter = fs.lstatSync(dbPath, { throwIfNoEntry: false })?.size ?? 0;
    return {
      ok: true,
      action: input.action,
      dryRun: false,
      affectedCount: freelist,
      reclaimedBytes: Math.max(0, sizeBefore - sizeAfter),
      details: `VACUUM & ANALYZE completed (${(sizeBefore / 1048576).toFixed(2)} → ${(sizeAfter / 1048576).toFixed(2)} MiB).`,
    };
  }

  if (input.action === "rebuild_fts") {
    const totalChunks = Number(
      sqlite.prepare("SELECT count(*) FROM document_chunks").pluck().get() ?? 0
    );
    if (dryRun) {
      return {
        ok: true,
        action: input.action,
        dryRun: true,
        affectedCount: totalChunks,
        reclaimedBytes: 0,
        details: `Will rebuild document_chunks_fts across ${totalChunks} chunk(s).`,
      };
    }
    sqlite.exec(`INSERT INTO document_chunks_fts(document_chunks_fts) VALUES('rebuild');`);
    return {
      ok: true,
      action: input.action,
      dryRun: false,
      affectedCount: totalChunks,
      reclaimedBytes: 0,
      details: `Rebuilt FTS5 index for ${totalChunks} chunk(s).`,
    };
  }

  if (input.action === "purge_orphan_overrides") {
    const orphanCount = countOrphanScopeOverrides();
    if (dryRun) {
      return {
        ok: true,
        action: input.action,
        dryRun: true,
        affectedCount: orphanCount,
        reclaimedBytes: 0,
        details: `${orphanCount} orphaned scope override(s) found.`,
      };
    }
    const res = runControlCenterRepairAction("clean_orphan_overrides");
    return {
      ok: true,
      action: input.action,
      dryRun: false,
      affectedCount: res.fixedCount,
      reclaimedBytes: 0,
      details: res.message,
    };
  }

  // clean_orphans (requires fresh verification against current orphan scan)
  const scan = scanOrphanMediaFiles();
  const allowedOrphans = new Map(scan.items.map((item) => [item.relativePath, item]));
  const requested =
    input.paths && input.paths.length > 0
      ? input.paths.filter((p) => allowedOrphans.has(p))
      : scan.items.map((i) => i.relativePath);

  if (dryRun) {
    const bytes = requested.reduce((s, p) => s + (allowedOrphans.get(p)?.bytes ?? 0), 0);
    return {
      ok: true,
      action: input.action,
      dryRun: true,
      affectedCount: requested.length,
      reclaimedBytes: bytes,
      details: `Dry-run: ${requested.length} orphaned file(s) (${(bytes / 1048576).toFixed(2)} MiB).`,
    };
  }

  const resolvedRoot = path.resolve(dataDir);
  let deleted = 0;
  let reclaimedBytes = 0;
  for (const rel of requested) {
    const meta = allowedOrphans.get(rel);
    if (!meta) continue;
    const full = path.resolve(resolvedRoot, rel);
    if (!full.startsWith(resolvedRoot + path.sep)) {
      throw new ApiError(400, "Invalid path containment");
    }
    try {
      if (fs.lstatSync(full).isFile()) {
        fs.unlinkSync(full);
        deleted += 1;
        reclaimedBytes += meta.bytes;
      }
    } catch {
      // ignore if already removed
    }
  }

  // Ensure table query works cleanly after file ops
  getDb().select({ key: schema.appSettings.key }).from(schema.appSettings).where(eq(schema.appSettings.key, "theme")).get();

  return {
    ok: true,
    action: input.action,
    dryRun: false,
    affectedCount: deleted,
    reclaimedBytes,
    details: `Deleted ${deleted} orphaned file(s), reclaimed ${(reclaimedBytes / 1048576).toFixed(2)} MiB.`,
  };
}
