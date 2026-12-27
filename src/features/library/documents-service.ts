import fs from "fs";
import path from "path";
import { desc, eq } from "drizzle-orm";
import { z } from "zod";
import { toWebDocumentSummary } from "@/core";
import { getDb, getSqlite, getUploadsDir, resolveUploadFilePath, schema } from "@/db";
import { deleteVecChunksForDocument } from "@/db/vec";
import { getCardCounts } from "@/features/flashcards/server";
import { ingestDocument } from "@/lib/adapters";
import type { RenderedSection, TocItem } from "@/lib/adapters/types";
import {
  computeMonotonicReadingProgress,
  normalizeCompletedUnits,
  parseLearningMode,
} from "@/lib/learning/retention";
import { dailyMinutes } from "@/lib/learning/study-plan";
import { parseFormDataWithLimit } from "@/lib/security/request-body";
import { getTodayKey, safeJsonParse } from "@/lib/utils";
import { ApiError } from "@/shared/api/route-handler";

const MAX_UPLOAD_BYTES = 100 * 1024 * 1024;

export const patchDocumentSchema = z.object({
  title: z.string().min(1).max(300).optional(),
  author: z.string().max(200).optional(),
  duration: z.number().positive().finite().max(31536000).optional(),
  currentUnit: z.number().int().min(1).optional(),
  readingProgress: z.number().min(0).max(100).optional(),
  completedUnits: z.array(z.number().int().min(1)).max(5000).optional(),
  toggleUnitCompleted: z.number().int().min(1).optional(),
  learningMode: z.enum(["deep_mastery", "exam_cram"]).nullable().optional(),
  folder: z.string().max(100).optional(),
  tags: z.array(z.string()).optional(),
});

function formatDateKey(date: Date): string {
  return `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, "0")}-${String(date.getDate()).padStart(2, "0")}`;
}

function computeStreakDays(activeDates: Set<string>, todayKey: string): number {
  let streakDays = 0;
  const cursor = new Date();
  while (true) {
    const key = formatDateKey(cursor);
    if (activeDates.has(key)) {
      streakDays++;
      cursor.setDate(cursor.getDate() - 1);
    } else if (key === todayKey && streakDays === 0) {
      cursor.setDate(cursor.getDate() - 1);
      if (activeDates.has(formatDateKey(cursor))) {
        streakDays++;
        cursor.setDate(cursor.getDate() - 1);
        continue;
      }
      break;
    } else {
      break;
    }
  }
  return streakDays;
}

export function listLibraryDocumentsWithStats() {
  const db = getDb();
  const sqlite = getSqlite();

  const docs = db
    .select({
      id: schema.documents.id,
      title: schema.documents.title,
      author: schema.documents.author,
      fileType: schema.documents.fileType,
      fileName: schema.documents.fileName,
      fileSize: schema.documents.fileSize,
      sourceUrl: schema.documents.sourceUrl,
      totalUnits: schema.documents.totalUnits,
      currentUnit: schema.documents.currentUnit,
      readingProgress: schema.documents.readingProgress,
      tagsJson: schema.documents.tagsJson,
      folder: schema.documents.folder,
      mediaMetaJson: schema.documents.mediaMetaJson,
      createdAt: schema.documents.createdAt,
      lastOpenedAt: schema.documents.lastOpenedAt,
    })
    .from(schema.documents)
    .orderBy(desc(schema.documents.lastOpenedAt))
    .all();

  const hlRows = sqlite
    .prepare("SELECT document_id AS docId, COUNT(*) AS cnt FROM highlights GROUP BY document_id")
    .all() as Array<{ docId: string; cnt: number }>;
  const hlCountByDoc = new Map<string, number>();
  let totalHighlights = 0;
  for (const r of hlRows) {
    hlCountByDoc.set(r.docId, r.cnt);
    totalHighlights += r.cnt;
  }

  const counts = getCardCounts();
  const { totalCnt: totalFlashcards, dueCnt: totalDueCards, cardLimits, rawDue } = counts();

  const logRows = sqlite
    .prepare(
      "SELECT date_key AS dateKey, SUM(duration_seconds) AS totalSec FROM reading_logs GROUP BY date_key"
    )
    .all() as Array<{ dateKey: string; totalSec: number }>;
  const todayKey = getTodayKey();
  const secondsByDate = new Map<string, number>();
  for (const r of logRows) secondsByDate.set(r.dateKey, r.totalSec);
  const todaySeconds = secondsByDate.get(todayKey) || 0;

  const activeDates = new Set<string>();
  for (const [dateKey, sec] of secondsByDate.entries()) {
    if (sec >= 30) activeDates.add(dateKey);
  }
  const reviewDayRows = sqlite
    .prepare(
      `SELECT DISTINCT date(reviewed_at / 1000, 'unixepoch', 'localtime') AS dateKey
       FROM flashcard_reviews
       WHERE reviewed_at > 0`
    )
    .all() as Array<{ dateKey: string | null }>;
  for (const r of reviewDayRows) {
    if (r.dateKey) activeDates.add(r.dateKey);
  }

  const streakDays = computeStreakDays(activeDates, todayKey);
  const goalRow = sqlite
    .prepare("SELECT value FROM app_settings WHERE key = 'dailyGoalMinutes'")
    .get() as { value: string } | undefined;
  const dailyGoalMinutes = dailyMinutes(goalRow?.value);

  const items = docs.map((d) => ({
    id: d.id,
    title: d.title,
    author: d.author,
    fileType: d.fileType,
    fileName: d.fileName,
    fileSize: d.fileSize,
    sourceUrl: d.sourceUrl,
    totalUnits: d.totalUnits,
    currentUnit: d.currentUnit,
    readingProgress: d.readingProgress,
    tags: safeJsonParse<string[]>(d.tagsJson, []),
    folder: d.folder,
    webMeta: toWebDocumentSummary(safeJsonParse<Record<string, unknown>>(d.mediaMetaJson, {})),
    highlightCount: hlCountByDoc.get(d.id) || 0,
    flashcardCount: counts([d.id]).totalCnt,
    createdAt: d.createdAt,
    lastOpenedAt: d.lastOpenedAt,
  }));

  return {
    documents: items,
    stats: {
      totalDocuments: docs.length,
      totalHighlights,
      totalFlashcards,
      dueFlashcards: totalDueCards,
      cardLimits,
      waitingFlashcards: Math.max(0, rawDue - totalDueCards),
      todaySeconds,
      dailyGoalMinutes,
      streakDays,
    },
  };
}

export async function uploadLibraryDocumentFromRequest(req: Request) {
  const formData = await parseFormDataWithLimit(req, MAX_UPLOAD_BYTES + 2 * 1024 * 1024);
  const file = formData.get("file");
  const folder = String(formData.get("folder") || "").trim();
  const tagsRaw = String(formData.get("tags") || "").trim();
  const tags = tagsRaw
    ? tagsRaw.split(",").map((t) => t.trim()).filter(Boolean)
    : [];

  if (!file || !(file instanceof File)) throw new ApiError(400, "No file uploaded");
  if (!file.size) throw new ApiError(400, "Empty file");
  if (file.size > MAX_UPLOAD_BYTES) {
    throw new ApiError(413, "Uploaded file exceeds maximum size of 100MB");
  }

  const buffer = Buffer.from(await file.arrayBuffer());
  try {
    return await ingestDocument({ buffer, fileName: file.name, folder, tags });
  } catch (err) {
    if (err instanceof ApiError) throw err;
    const msg = err instanceof Error ? err.message : "";
    if (/unsupported|too many|zip|corrupt|invalid|empty|exceeds/i.test(msg)) {
      throw new ApiError(400, msg);
    }
    throw err;
  }
}

export function getDocumentDetailById(id: string) {
  const db = getDb();
  const doc = db.select().from(schema.documents).where(eq(schema.documents.id, id)).get();
  if (!doc) return null;

  db.update(schema.documents)
    .set({ lastOpenedAt: Date.now() })
    .where(eq(schema.documents.id, id))
    .run();

  const rawSections = safeJsonParse<RenderedSection[]>(doc.renderedJson, []);
  const slimSections = rawSections.map((s) => ({
    unitIndex: s.unitIndex,
    unitLabel: s.unitLabel,
    heading: s.heading,
    content: s.content,
    notes: s.notes,
    plainText: "",
  }));

  return {
    id: doc.id,
    title: doc.title,
    author: doc.author,
    fileType: doc.fileType,
    fileName: doc.fileName,
    mediaMeta: safeJsonParse(doc.mediaMetaJson, {}),
    fileSize: doc.fileSize,
    sourceUrl: doc.sourceUrl,
    totalUnits: doc.totalUnits,
    currentUnit: doc.currentUnit,
    readingProgress: doc.readingProgress,
    completedUnits: normalizeCompletedUnits(
      safeJsonParse<number[]>(doc.completedUnitsJson, []),
      doc.totalUnits
    ),
    learningMode: parseLearningMode(doc.learningMode),
    toc: safeJsonParse<TocItem[]>(doc.tocJson, []),
    sections: slimSections,
    tags: safeJsonParse<string[]>(doc.tagsJson, []),
    folder: doc.folder,
    ocrStatus: doc.ocrStatus,
    scannedPages: safeJsonParse<number[]>(doc.scannedPagesJson, []),
    createdAt: doc.createdAt,
    lastOpenedAt: doc.lastOpenedAt,
  };
}

export function patchDocumentById(id: string, parsed: z.infer<typeof patchDocumentSchema>) {
  const db = getDb();
  const doc = db
    .select({
      id: schema.documents.id,
      fileType: schema.documents.fileType,
      totalUnits: schema.documents.totalUnits,
      currentUnit: schema.documents.currentUnit,
      readingProgress: schema.documents.readingProgress,
      completedUnitsJson: schema.documents.completedUnitsJson,
      learningMode: schema.documents.learningMode,
      mediaMetaJson: schema.documents.mediaMetaJson,
    })
    .from(schema.documents)
    .where(eq(schema.documents.id, id))
    .get();
  if (!doc) throw new ApiError(404, "Document not found");

  const existingCompleted = normalizeCompletedUnits(
    safeJsonParse<number[]>(doc.completedUnitsJson, []),
    doc.totalUnits
  );
  let nextCompleted = existingCompleted;
  let completedChanged = false;

  if (parsed.completedUnits !== undefined) {
    nextCompleted = normalizeCompletedUnits(parsed.completedUnits, doc.totalUnits);
    completedChanged = true;
  } else if (parsed.toggleUnitCompleted !== undefined) {
    const targetUnit = Math.min(Math.max(1, parsed.toggleUnitCompleted), Math.max(1, doc.totalUnits));
    const set = new Set(existingCompleted);
    if (set.has(targetUnit)) set.delete(targetUnit);
    else set.add(targetUnit);
    nextCompleted = Array.from(set).sort((a, b) => a - b);
    completedChanged = true;
  }

  const updateValues: Partial<typeof schema.documents.$inferInsert> = { lastOpenedAt: Date.now() };
  if (parsed.duration && ["audio", "video"].includes(doc.fileType)) {
    updateValues.mediaMetaJson = JSON.stringify({
      ...safeJsonParse(doc.mediaMetaJson, {}),
      duration: parsed.duration,
    });
  }
  if (parsed.title !== undefined) updateValues.title = parsed.title.trim();
  if (parsed.author !== undefined) updateValues.author = parsed.author.trim();
  if (parsed.learningMode !== undefined) updateValues.learningMode = parsed.learningMode;
  if (completedChanged) updateValues.completedUnitsJson = JSON.stringify(nextCompleted);

  const nextCurrentUnit =
    parsed.currentUnit !== undefined
      ? Math.min(Math.max(1, parsed.currentUnit), Math.max(1, doc.totalUnits))
      : doc.currentUnit;
  if (parsed.currentUnit !== undefined) updateValues.currentUnit = nextCurrentUnit;

  if (parsed.readingProgress !== undefined) {
    updateValues.readingProgress = parsed.readingProgress;
  } else if (completedChanged) {
    updateValues.readingProgress = Math.min(
      100,
      Math.round((nextCompleted.length / Math.max(1, doc.totalUnits)) * 100)
    );
  } else if (parsed.currentUnit !== undefined) {
    updateValues.readingProgress = computeMonotonicReadingProgress({
      currentUnit: nextCurrentUnit,
      totalUnits: doc.totalUnits,
      existingProgress: doc.readingProgress,
      completedUnits: nextCompleted,
    });
  }

  if (parsed.folder !== undefined) updateValues.folder = parsed.folder.trim();
  if (parsed.tags !== undefined) updateValues.tagsJson = JSON.stringify(parsed.tags);

  db.update(schema.documents).set(updateValues).where(eq(schema.documents.id, id)).run();

  return {
    ok: true,
    completedUnits: nextCompleted,
    readingProgress: updateValues.readingProgress ?? doc.readingProgress,
    learningMode:
      parsed.learningMode !== undefined
        ? parsed.learningMode
        : parseLearningMode(doc.learningMode),
  };
}

export function deleteDocumentById(id: string) {
  const db = getDb();
  const sqlite = getSqlite();
  const doc = db
    .select({ id: schema.documents.id, filePath: schema.documents.filePath })
    .from(schema.documents)
    .where(eq(schema.documents.id, id))
    .get();
  if (!doc) throw new ApiError(404, "Document not found");

  sqlite.transaction(() => {
    db.update(schema.notes)
      .set({ unitIndex: null, unitLabel: "" })
      .where(eq(schema.notes.documentId, id))
      .run();
    db.delete(schema.documents).where(eq(schema.documents.id, id)).run();
    deleteVecChunksForDocument(sqlite, id);
  })();

  const resolvedPath = resolveUploadFilePath(doc.filePath);
  if (resolvedPath) {
    try {
      fs.unlinkSync(resolvedPath);
    } catch {
      // ignore fs cleanup error
    }
  }

  try {
    const mediaDir = path.join(getUploadsDir(), `${doc.id}_media`);
    if (fs.existsSync(mediaDir)) fs.rmSync(mediaDir, { recursive: true, force: true });
  } catch {
    // ignore media dir cleanup error
  }
}
