import crypto from "node:crypto";
import fs from "node:fs";
import path from "node:path";
import { and, eq } from "drizzle-orm";
import {
  getCourseAudioDir,
  getDb,
  getNoteAssetsDir,
  getSqlite,
  resolveUploadFilePath,
  schema,
} from "@/db";
import { deleteVecChunksForDocument } from "@/db/vec";
import { safeJsonParse } from "@/lib/utils";
import { ApiError } from "@/shared/api/route-handler";
import { isInsideDirectory, sha256Text } from "./bundle-path";
import type { CascadePurgeResult } from "./schemas";

function safeUnlinkInside(filePath: string | null, allowedRoot: string): boolean {
  if (!filePath) return false;
  try {
    const resolvedFile = path.resolve(filePath);
    const resolvedRoot = path.resolve(allowedRoot);
    if (!isInsideDirectory(resolvedFile, resolvedRoot)) return false;
    if (fs.existsSync(resolvedFile) && fs.statSync(resolvedFile).isFile()) {
      fs.unlinkSync(resolvedFile);
      return true;
    }
  } catch {
    // Non-fatal filesystem cleanup error
  }
  return false;
}

function extractOcclusionAssetNames(occlusionJson: string | null): string[] {
  if (!occlusionJson) return [];
  const parsed = safeJsonParse<{ imageUrl?: string; imagePath?: string }>(
    occlusionJson,
    {}
  );
  const candidates = [parsed.imageUrl, parsed.imagePath].filter(
    (v): v is string => typeof v === "string" && v.length > 0
  );
  const names: string[] = [];
  for (const c of candidates) {
    const base = path.posix.basename(c.replace(/\\/g, "/").split("?")[0]);
    if (base && base !== "." && base !== "..") {
      names.push(base);
    }
  }
  return names;
}

/**
 * Permanently erases a document, note, or course across SQLite tables, FTS5
 * indexes, `sqlite-vec` vector tables, `ai_request_logs`, and local media
 * files, recording ONLY a one-way SHA-256 hash in `data_purge_logs`.
 */
export function cascadePurgeEntity(input: {
  entityType: "document" | "note" | "course";
  entityId: string;
  confirmEntityId: string;
  vacuum?: boolean;
}): CascadePurgeResult {
  if (input.entityId !== input.confirmEntityId) {
    throw new ApiError(
      400,
      "Confirmation ID does not match the target entity ID"
    );
  }

  const db = getDb();
  const sqlite = getSqlite();
  const now = Date.now();
  const entityIdHash = sha256Text(`${input.entityType}:${input.entityId}`);
  const filesToDelete: Array<{ filePath: string; rootDir: string }> = [];
  let purgedAiLogsCount = 0;

  if (input.entityType === "document") {
    const doc = db
      .select()
      .from(schema.documents)
      .where(eq(schema.documents.id, input.entityId))
      .get();
    if (!doc) throw new ApiError(404, "Document not found");

    const rawUpload = resolveUploadFilePath(doc.filePath);
    if (rawUpload) {
      filesToDelete.push({
        filePath: rawUpload,
        rootDir: path.dirname(rawUpload),
      });
    }

    const cards = db
      .select({ occlusionJson: schema.flashcards.occlusionJson })
      .from(schema.flashcards)
      .where(eq(schema.flashcards.documentId, input.entityId))
      .all();
    const noteAssetsRoot = getNoteAssetsDir();
    for (const card of cards) {
      for (const name of extractOcclusionAssetNames(card.occlusionJson)) {
        filesToDelete.push({
          filePath: path.join(noteAssetsRoot, name),
          rootDir: noteAssetsRoot,
        });
      }
    }

    deleteVecChunksForDocument(sqlite, input.entityId);

    sqlite.transaction(() => {
      const logRes = db
        .delete(schema.aiRequestLogs)
        .where(
          and(
            eq(schema.aiRequestLogs.scope, "document"),
            eq(schema.aiRequestLogs.scopeId, input.entityId)
          )
        )
        .run();
      purgedAiLogsCount = logRes.changes;

      db.delete(schema.documents)
        .where(eq(schema.documents.id, input.entityId))
        .run();
    })();
  } else if (input.entityType === "note") {
    const note = db
      .select()
      .from(schema.notes)
      .where(eq(schema.notes.id, input.entityId))
      .get();
    if (!note) throw new ApiError(404, "Note not found");

    sqlite.transaction(() => {
      const logRes = db
        .delete(schema.aiRequestLogs)
        .where(eq(schema.aiRequestLogs.scopeId, input.entityId))
        .run();
      purgedAiLogsCount = logRes.changes;

      db.delete(schema.notes).where(eq(schema.notes.id, input.entityId)).run();
    })();
  } else {
    const course = db
      .select()
      .from(schema.courses)
      .where(eq(schema.courses.id, input.entityId))
      .get();
    if (!course) throw new ApiError(404, "Course not found");

    const studioItems = db
      .select({ audioFilePath: schema.courseStudioItems.audioFilePath })
      .from(schema.courseStudioItems)
      .where(eq(schema.courseStudioItems.courseId, input.entityId))
      .all();
    const audioRoot = getCourseAudioDir();
    for (const item of studioItems) {
      if (item.audioFilePath) {
        const base = path.posix.basename(
          item.audioFilePath.replace(/\\/g, "/")
        );
        filesToDelete.push({
          filePath: path.join(audioRoot, base),
          rootDir: audioRoot,
        });
      }
    }

    sqlite.transaction(() => {
      const logRes = db
        .delete(schema.aiRequestLogs)
        .where(
          and(
            eq(schema.aiRequestLogs.scope, "course"),
            eq(schema.aiRequestLogs.scopeId, input.entityId)
          )
        )
        .run();
      purgedAiLogsCount = logRes.changes;

      db.delete(schema.courses)
        .where(eq(schema.courses.id, input.entityId))
        .run();
    })();
  }

  let removedFilesCount = 0;
  for (const item of filesToDelete) {
    if (safeUnlinkInside(item.filePath, item.rootDir)) {
      removedFilesCount += 1;
    }
  }

  let vacuumed = false;
  if (input.vacuum) {
    sqlite.pragma("wal_checkpoint(TRUNCATE)");
    sqlite.exec("VACUUM");
    vacuumed = true;
  }

  db.insert(schema.dataPurgeLogs)
    .values({
      id: `purge_${crypto.randomUUID().slice(0, 12)}`,
      entityType: input.entityType,
      entityIdHash,
      removedFilesCount,
      purgedAiLogsCount,
      vacuumed: vacuumed ? 1 : 0,
      createdAt: now,
    })
    .run();

  return {
    entityType: input.entityType,
    entityIdHash,
    removedFilesCount,
    purgedAiLogsCount,
    vacuumed,
    purgedAt: now,
  };
}
