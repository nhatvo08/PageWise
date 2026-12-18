import { uploadedDocument } from "@/features/library/server";
import { NextResponse } from "next/server";
import { dailyMinutes } from "@/lib/learning/study-plan";
import { getCardCounts } from "@/features/flashcards/server";
import { desc } from "drizzle-orm";
import { getDb, getSqlite, schema } from "@/db";
import { ingestDocument } from "@/lib/adapters";
import { getTodayKey, safeJsonParse } from "@/lib/utils";
import { parseFormDataWithLimit } from "@/lib/security/request-body";
import { ApiError, withApiHandler } from "@/shared/api/route-handler";

export const GET = withApiHandler(async () => {
  const db = getDb();
  const sqlite = getSqlite();

  // Select only metadata columns — NEVER fetch multi-MB rendered_json or toc_json for the library list!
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
      createdAt: schema.documents.createdAt,
      lastOpenedAt: schema.documents.lastOpenedAt,
    })
    .from(schema.documents)
    .orderBy(desc(schema.documents.lastOpenedAt))
    .all();

  // Aggregate counts directly in SQLite (O(1) memory)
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

  // Aggregate reading logs by date directly in SQLite
  const logRows = sqlite
    .prepare(
      "SELECT date_key AS dateKey, SUM(duration_seconds) AS totalSec FROM reading_logs GROUP BY date_key"
    )
    .all() as Array<{ dateKey: string; totalSec: number }>;
  const todayKey = getTodayKey();
  const secondsByDate = new Map<string, number>();
  for (const r of logRows) {
    secondsByDate.set(r.dateKey, r.totalSec);
  }
  const todaySeconds = secondsByDate.get(todayKey) || 0;

  // Count both reading logs (>= 30s) and flashcard review days toward streak (consistent with Dashboard)
  const activeDates = new Set<string>();
  for (const [dateKey, sec] of secondsByDate.entries()) {
    if (sec >= 30) activeDates.add(dateKey);
  }
  const reviewRows = sqlite
    .prepare("SELECT reviewed_at AS reviewedAt FROM flashcard_reviews")
    .all() as Array<{ reviewedAt: number }>;
  for (const r of reviewRows) {
    if (!Number.isFinite(r.reviewedAt)) continue;
    const d = new Date(r.reviewedAt);
    const key = `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;
    activeDates.add(key);
  }

  let streakDays = 0;
  const cursor = new Date();
  while (true) {
    const key = `${cursor.getFullYear()}-${String(cursor.getMonth() + 1).padStart(2, "0")}-${String(cursor.getDate()).padStart(2, "0")}`;
    if (activeDates.has(key)) {
      streakDays++;
      cursor.setDate(cursor.getDate() - 1);
    } else if (key === todayKey && streakDays === 0) {
      cursor.setDate(cursor.getDate() - 1);
      const yKey = `${cursor.getFullYear()}-${String(cursor.getMonth() + 1).padStart(2, "0")}-${String(cursor.getDate()).padStart(2, "0")}`;
      if (activeDates.has(yKey)) {
        streakDays++;
        cursor.setDate(cursor.getDate() - 1);
        continue;
      }
      break;
    } else {
      break;
    }
  }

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
    highlightCount: hlCountByDoc.get(d.id) || 0,
    flashcardCount: counts([d.id]).totalCnt,
    createdAt: d.createdAt,
    lastOpenedAt: d.lastOpenedAt,
  }));

  return NextResponse.json({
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
  });
});

const MAX_UPLOAD_BYTES = 50 * 1024 * 1024; // 50 MB

export const POST = withApiHandler(async (req: Request) => {
  const formData = await parseFormDataWithLimit(
    req,
    MAX_UPLOAD_BYTES + 2 * 1024 * 1024
  );
  const file = await uploadedDocument(formData);
  const folder = String(formData.get("folder") || "").trim();
  const tagsRaw = String(formData.get("tags") || "").trim();
  const tags = tagsRaw
    ? tagsRaw
        .split(",")
        .map((t) => t.trim())
        .filter(Boolean)
    : [];

  if (!file || !(file instanceof File)) {
    throw new ApiError(400, "No file uploaded");
  }

  if (file.size > MAX_UPLOAD_BYTES) {
    throw new ApiError(413, "Uploaded file exceeds maximum size of 50MB");
  }

  const arrayBuffer = await file.arrayBuffer();
  const buffer = Buffer.from(arrayBuffer);

  try {
    const result = await ingestDocument({
      buffer,
      fileName: file.name,
      folder,
      tags,
    });
    return NextResponse.json(result, { status: 201 });
  } catch (err) {
    if (err instanceof ApiError) throw err;
    const msg = err instanceof Error ? err.message : "";
    if (/unsupported|too many|zip|corrupt|invalid|empty|exceeds/i.test(msg)) {
      throw new ApiError(400, msg);
    }
    throw err;
  }
});
