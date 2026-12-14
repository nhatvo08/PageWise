import { NextResponse } from "next/server";
import { desc } from "drizzle-orm";
import { getDb, getSqlite, schema } from "@/db";
import { ingestDocument } from "@/lib/adapters";
import { getTodayKey, safeJsonParse } from "@/lib/utils";

export async function GET() {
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

  const now = Date.now();
  const cardRows = sqlite
    .prepare(
      "SELECT document_id AS docId, COUNT(*) AS cnt, SUM(CASE WHEN due_at <= ? THEN 1 ELSE 0 END) AS dueCnt FROM flashcards GROUP BY document_id"
    )
    .all(now) as Array<{ docId: string; cnt: number; dueCnt: number }>;
  const cardCountByDoc = new Map<string, number>();
  let totalFlashcards = 0;
  let totalDueCards = 0;
  for (const r of cardRows) {
    cardCountByDoc.set(r.docId, r.cnt);
    totalFlashcards += r.cnt;
    totalDueCards += r.dueCnt || 0;
  }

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

  let streakDays = 0;
  const cursor = new Date();
  while (true) {
    const key = `${cursor.getFullYear()}-${String(cursor.getMonth() + 1).padStart(2, "0")}-${String(cursor.getDate()).padStart(2, "0")}`;
    const sec = secondsByDate.get(key) || 0;
    if (sec >= 30) {
      streakDays++;
      cursor.setDate(cursor.getDate() - 1);
    } else if (key === todayKey && streakDays === 0) {
      cursor.setDate(cursor.getDate() - 1);
      const yKey = `${cursor.getFullYear()}-${String(cursor.getMonth() + 1).padStart(2, "0")}-${String(cursor.getDate()).padStart(2, "0")}`;
      if ((secondsByDate.get(yKey) || 0) >= 30) {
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
  const dailyGoalMinutes = Number(goalRow?.value || "30");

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
    flashcardCount: cardCountByDoc.get(d.id) || 0,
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
      todaySeconds,
      dailyGoalMinutes,
      streakDays,
    },
  });
}

export async function POST(req: Request) {
  try {
    const formData = await req.formData();
    const file = formData.get("file");
    const folder = String(formData.get("folder") || "").trim();
    const tagsRaw = String(formData.get("tags") || "").trim();
    const tags = tagsRaw
      ? tagsRaw
          .split(",")
          .map((t) => t.trim())
          .filter(Boolean)
      : [];

    if (!file || !(file instanceof File)) {
      return NextResponse.json({ error: "No file uploaded" }, { status: 400 });
    }

    const arrayBuffer = await file.arrayBuffer();
    const buffer = Buffer.from(arrayBuffer);

    const result = await ingestDocument({
      buffer,
      fileName: file.name,
      folder,
      tags,
    });

    return NextResponse.json(result, { status: 201 });
  } catch (err) {
    const message =
      err instanceof Error ? err.message : "Failed to process uploaded file";
    return NextResponse.json({ error: message }, { status: 400 });
  }
}
