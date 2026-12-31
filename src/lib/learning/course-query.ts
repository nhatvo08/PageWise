import { asc, desc, eq } from "drizzle-orm";
import { getDb, getSqlite, schema } from "@/db";
import { getCardCounts } from "@/features/flashcards/server";
import { computeDocumentMastery } from "@/lib/learning/mastery";
import { parseLearningMode } from "@/lib/learning/retention";
import { ApiError } from "@/shared/api/route-handler";
import { notebookConfigSchema } from "@/contracts/course-notebook";
import type {
  CourseDocRole,
  CourseWeakSpotItem,
  CourseOverview,
  CourseListItem,
  CourseDetail,
  CourseDocumentItem,
} from "@/features/courses";

function parseOverview(raw: string | null | undefined): CourseOverview | null {
  if (!raw) return null;
  try {
    return JSON.parse(raw) as CourseOverview;
  } catch {
    return null;
  }
}

export function listCourses(): CourseListItem[] {
  const db = getDb();
  const now = Date.now();

  const courseRows = db.select().from(schema.courses).orderBy(desc(schema.courses.updatedAt)).all();

  if (courseRows.length === 0) return [];

  const links = db
    .select({
      courseId: schema.courseDocuments.courseId,
      documentId: schema.courseDocuments.documentId,
      readingProgress: schema.documents.readingProgress,
    })
    .from(schema.courseDocuments)
    .innerJoin(schema.documents, eq(schema.courseDocuments.documentId, schema.documents.id))
    .all();

  const counts = getCardCounts(now);
  const sqlite = getSqlite();
  const studioRows = sqlite
    .prepare(
      `SELECT course_id AS courseId, COUNT(*) AS cnt
       FROM course_studio_items
       GROUP BY course_id`,
    )
    .all() as Array<{ courseId: string; cnt: number }>;
  const studioCountMap = new Map(studioRows.map((r) => [r.courseId, r.cnt]));

  const statsByCourse = new Map<string, { docCount: number; progressSum: number; ids: string[] }>();

  for (const link of links) {
    const entry = statsByCourse.get(link.courseId) || {
      docCount: 0,
      progressSum: 0,
      ids: [],
    };
    entry.ids.push(link.documentId);
    entry.docCount += 1;
    entry.progressSum += link.readingProgress || 0;
    statsByCourse.set(link.courseId, entry);
  }

  return courseRows.map((c) => {
    const st = statsByCourse.get(c.id);
    const docCount = st?.docCount || 0;
    const cards = counts(st?.ids ?? []);
    return {
      id: c.id,
      title: c.title,
      description: c.description,
      color: c.color,
      examDate: c.examDate ?? null,
      learningMode: parseLearningMode(c.learningMode) ?? "deep_mastery",
      documentCount: docCount,
      studioCount: studioCountMap.get(c.id) || 0,
      avgReadingProgress: docCount > 0 ? Math.round((st?.progressSum || 0) / docCount) : 0,
      cardLimits: cards.cardLimits,
      dueFlashcardsCount: cards.dueCnt,
      totalFlashcardsCount: cards.totalCnt,
      createdAt: c.createdAt,
      updatedAt: c.updatedAt,
    };
  });
}

export function getCourseDetail(courseId: string): CourseDetail {
  const db = getDb();
  const now = Date.now();

  const course = db.select().from(schema.courses).where(eq(schema.courses.id, courseId)).get();
  if (!course) {
    throw new ApiError(404, "Course not found");
  }

  const joined = db
    .select({
      docId: schema.documents.id,
      title: schema.documents.title,
      author: schema.documents.author,
      fileType: schema.documents.fileType,
      ocrStatus: schema.documents.ocrStatus,
      sourceUrl: schema.documents.sourceUrl,
      groupName: schema.courseDocuments.groupName,
      notes: schema.courseDocuments.notes,
      totalUnits: schema.documents.totalUnits,
      currentUnit: schema.documents.currentUnit,
      readingProgress: schema.documents.readingProgress,
      role: schema.courseDocuments.role,
      sortOrder: schema.courseDocuments.sortOrder,
      guideJson: schema.courseDocuments.guideJson,
    })
    .from(schema.courseDocuments)
    .innerJoin(schema.documents, eq(schema.courseDocuments.documentId, schema.documents.id))
    .where(eq(schema.courseDocuments.courseId, courseId))
    .orderBy(asc(schema.courseDocuments.sortOrder), asc(schema.courseDocuments.addedAt))
    .all();

  const docIds = joined.map((j) => j.docId);
  const counts = getCardCounts(now);

  const documents: CourseDocumentItem[] = [];
  const allWeakSpots: CourseWeakSpotItem[] = [];
  const masteryScores: number[] = [];
  const { dueCnt: totalDueCards, cardLimits } = counts(docIds);
  let totalCards = 0;
  let progressSum = 0;

  const chunkStatsByDoc = new Map<string, { chunkCount: number; embedded: number }>();
  if (docIds.length > 0) {
    const placeholders = docIds.map(() => "?").join(",");
    const chunkRows = getSqlite()
      .prepare(
        `SELECT document_id AS docId,
                COUNT(*) AS chunkCount,
                SUM(CASE WHEN embedding_stale = 0 AND embedding_dim > 0 THEN 1 ELSE 0 END) AS embedded
         FROM document_chunks
         WHERE document_id IN (${placeholders})
         GROUP BY document_id`
      )
      .all(...docIds) as Array<{ docId: string; chunkCount: number; embedded: number }>;
    for (const r of chunkRows) {
      chunkStatsByDoc.set(r.docId, { chunkCount: r.chunkCount, embedded: r.embedded || 0 });
    }
  }
  for (const row of joined) {
    const report = computeDocumentMastery(row.docId);
    const cardStats = counts([row.docId]);

    if (report.overallScore !== null) {
      masteryScores.push(report.overallScore);
    }
    totalCards += cardStats.totalCnt;
    progressSum += row.readingProgress || 0;

    for (const ws of report.weakSpots) {
      allWeakSpots.push({
        documentId: row.docId,
        documentTitle: row.title,
        unitIndex: ws.unitIndex,
        unitLabel: ws.unitLabel,
        masteryScore: ws.masteryScore,
        missedTopics: ws.missedTopics,
        flashcardsDue: ws.flashcardsDue,
      });
    }

    const docChunks = chunkStatsByDoc.get(row.docId) ?? { chunkCount: 0, embedded: 0 };
    documents.push({
      id: row.docId,
      title: row.title,
      author: row.author || "",
      fileType: row.fileType,
      sourceUrl: row.sourceUrl,
      ocrStatus: row.ocrStatus,
      groupName: row.groupName,
      notes: row.notes,
      chunkCount: docChunks.chunkCount,
      embedded: docChunks.embedded,
      totalUnits: row.totalUnits,
      currentUnit: row.currentUnit,
      readingProgress: row.readingProgress,
      role: (row.role || "core") as CourseDocRole,
      sortOrder: row.sortOrder,
      hasGuide: Boolean(row.guideJson),
      dueFlashcardsCount: cardStats.dueCnt,
      totalFlashcardsCount: cardStats.totalCnt,
      masteryScore: report.overallScore,
      weakSpotCount: report.weakSpotCount,
    });
  }

  allWeakSpots.sort((a, b) => (a.masteryScore ?? 0) - (b.masteryScore ?? 0));

  return {
    id: course.id,
    title: course.title,
    description: course.description,
    color: course.color,
    examDate: course.examDate ?? null,
    learningMode: parseLearningMode(course.learningMode) ?? "deep_mastery",
    notebookConfig: notebookConfigSchema.parse(JSON.parse(course.notebookConfigJson || "{}")),
    overview: parseOverview(course.overviewJson),
    createdAt: course.createdAt,
    updatedAt: course.updatedAt,
    documents,
    mastery: {
      overallScore: masteryScores.length > 0 ? Math.round(masteryScores.reduce((s, v) => s + v, 0) / masteryScores.length) : null,
      avgReadingProgress: documents.length > 0 ? Math.round(progressSum / documents.length) : 0,
      cardLimits,
      dueFlashcardsCount: totalDueCards,
      totalFlashcardsCount: totalCards,
      weakSpotCount: allWeakSpots.length,
      weakSpots: allWeakSpots.slice(0, 12),
    },
  };
}
