import fs from "fs";
import path from "path";
import { asc, desc, eq, inArray } from "drizzle-orm";
import { getCourseAudioDir, getDb, getSqlite, schema } from "@/db";
import { getCardCounts } from "@/features/flashcards/server";
import { computeDocumentMastery } from "@/lib/learning/mastery";
import { createId } from "@/lib/utils";
import { ApiError } from "@/shared/api/route-handler";
import type {
  CourseDetail,
  CourseDocRole,
  CourseDocumentItem,
  CourseListItem,
  CourseOverview,
  CourseWeakSpotItem,
  CreateCourseInput,
  SetCourseDocumentsInput,
  UpdateCourseInput,
} from "./schemas";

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

  const courseRows = db
    .select()
    .from(schema.courses)
    .orderBy(desc(schema.courses.updatedAt))
    .all();

  if (courseRows.length === 0) return [];

  const links = db
    .select({
      courseId: schema.courseDocuments.courseId,
      documentId: schema.courseDocuments.documentId,
      readingProgress: schema.documents.readingProgress,
    })
    .from(schema.courseDocuments)
    .innerJoin(
      schema.documents,
      eq(schema.courseDocuments.documentId, schema.documents.id)
    )
    .all();

  const counts = getCardCounts(now);
  const sqlite = getSqlite();
  const studioRows = sqlite
    .prepare(
      `SELECT course_id AS courseId, COUNT(*) AS cnt
       FROM course_studio_items
       GROUP BY course_id`
    )
    .all() as Array<{ courseId: string; cnt: number }>;
  const studioCountMap = new Map(studioRows.map((r) => [r.courseId, r.cnt]));

  const statsByCourse = new Map<
    string,
    { docCount: number; progressSum: number; ids: string[] }
  >();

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
      documentCount: docCount,
      studioCount: studioCountMap.get(c.id) || 0,
      avgReadingProgress:
        docCount > 0 ? Math.round((st?.progressSum || 0) / docCount) : 0,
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

  const course = db
    .select()
    .from(schema.courses)
    .where(eq(schema.courses.id, courseId))
    .get();
  if (!course) {
    throw new ApiError(404, "Course not found");
  }

  const joined = db
    .select({
      docId: schema.documents.id,
      title: schema.documents.title,
      author: schema.documents.author,
      fileType: schema.documents.fileType,
      totalUnits: schema.documents.totalUnits,
      currentUnit: schema.documents.currentUnit,
      readingProgress: schema.documents.readingProgress,
      role: schema.courseDocuments.role,
      sortOrder: schema.courseDocuments.sortOrder,
      guideJson: schema.courseDocuments.guideJson,
    })
    .from(schema.courseDocuments)
    .innerJoin(
      schema.documents,
      eq(schema.courseDocuments.documentId, schema.documents.id)
    )
    .where(eq(schema.courseDocuments.courseId, courseId))
    .orderBy(
      asc(schema.courseDocuments.sortOrder),
      asc(schema.courseDocuments.addedAt)
    )
    .all();

  const docIds = joined.map((j) => j.docId);
  const counts = getCardCounts(now);

  const documents: CourseDocumentItem[] = [];
  const allWeakSpots: CourseWeakSpotItem[] = [];
  const masteryScores: number[] = [];
  const { dueCnt: totalDueCards, cardLimits } = counts(docIds);
  let totalCards = 0;
  let progressSum = 0;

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

    documents.push({
      id: row.docId,
      title: row.title,
      author: row.author || "",
      fileType: row.fileType,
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

  allWeakSpots.sort(
    (a, b) => (a.masteryScore ?? 0) - (b.masteryScore ?? 0)
  );

  return {
    id: course.id,
    title: course.title,
    description: course.description,
    color: course.color,
    examDate: course.examDate ?? null,
    overview: parseOverview(course.overviewJson),
    createdAt: course.createdAt,
    updatedAt: course.updatedAt,
    documents,
    mastery: {
      overallScore:
        masteryScores.length > 0
          ? Math.round(
              masteryScores.reduce((s, v) => s + v, 0) / masteryScores.length
            )
          : null,
      avgReadingProgress:
        documents.length > 0 ? Math.round(progressSum / documents.length) : 0,
      cardLimits,
      dueFlashcardsCount: totalDueCards,
      totalFlashcardsCount: totalCards,
      weakSpotCount: allWeakSpots.length,
      weakSpots: allWeakSpots.slice(0, 12),
    },
  };
}

export function createCourse(parsed: CreateCourseInput) {
  const sqlite = getSqlite();
  const db = getDb();
  const now = Date.now();
  const id = createId("crs");

  const validDocIds =
    parsed.documentIds.length > 0
      ? db
          .select({ id: schema.documents.id })
          .from(schema.documents)
          .where(inArray(schema.documents.id, parsed.documentIds))
          .all()
          .map((d) => d.id)
      : [];

  const tx = sqlite.transaction(() => {
    db.insert(schema.courses)
      .values({
        id,
        title: parsed.title.trim(),
        description: parsed.description.trim(),
        color: parsed.color,
        examDate: parsed.examDate ?? null,
        createdAt: now,
        updatedAt: now,
      })
      .run();

    validDocIds.forEach((docId, idx) => {
      db.insert(schema.courseDocuments)
        .values({
          id: createId("cdoc"),
          courseId: id,
          documentId: docId,
          sortOrder: idx,
          role: "core",
          addedAt: now,
        })
        .run();
    });
  });

  tx();
  return getCourseDetail(id);
}

export function updateCourse(courseId: string, parsed: UpdateCourseInput) {
  const db = getDb();
  const existing = db
    .select({ id: schema.courses.id })
    .from(schema.courses)
    .where(eq(schema.courses.id, courseId))
    .get();
  if (!existing) {
    throw new ApiError(404, "Course not found");
  }

  const updates: Partial<typeof schema.courses.$inferInsert> = {
    updatedAt: Date.now(),
  };
  if (parsed.title !== undefined) updates.title = parsed.title.trim();
  if (parsed.description !== undefined) {
    updates.description = parsed.description.trim();
  }
  if (parsed.color !== undefined) updates.color = parsed.color;
  if (parsed.examDate !== undefined) updates.examDate = parsed.examDate;

  db.update(schema.courses)
    .set(updates)
    .where(eq(schema.courses.id, courseId))
    .run();

  return getCourseDetail(courseId);
}

export function setCourseDocuments(
  courseId: string,
  parsed: SetCourseDocumentsInput
) {
  const db = getDb();
  const sqlite = getSqlite();

  const existing = db
    .select({ id: schema.courses.id })
    .from(schema.courses)
    .where(eq(schema.courses.id, courseId))
    .get();
  if (!existing) {
    throw new ApiError(404, "Course not found");
  }

  const requestedIds = Array.from(
    new Set(parsed.documents.map((d) => d.documentId))
  );
  const validSet = new Set(
    requestedIds.length > 0
      ? db
          .select({ id: schema.documents.id })
          .from(schema.documents)
          .where(inArray(schema.documents.id, requestedIds))
          .all()
          .map((d) => d.id)
      : []
  );

  const now = Date.now();
  const existingGuides = new Map<
    string,
    { guideJson: string | null; guideUpdatedAt: number | null }
  >();
  const existingLinks = db
    .select({
      documentId: schema.courseDocuments.documentId,
      guideJson: schema.courseDocuments.guideJson,
      guideUpdatedAt: schema.courseDocuments.guideUpdatedAt,
    })
    .from(schema.courseDocuments)
    .where(eq(schema.courseDocuments.courseId, courseId))
    .all();
  for (const row of existingLinks) {
    existingGuides.set(row.documentId, {
      guideJson: row.guideJson,
      guideUpdatedAt: row.guideUpdatedAt,
    });
  }

  const tx = sqlite.transaction(() => {
    db.delete(schema.courseDocuments)
      .where(eq(schema.courseDocuments.courseId, courseId))
      .run();

    const seen = new Set<string>();
    let order = 0;
    for (const item of parsed.documents) {
      if (!validSet.has(item.documentId) || seen.has(item.documentId)) continue;
      seen.add(item.documentId);
      const prevGuide = existingGuides.get(item.documentId);
      db.insert(schema.courseDocuments)
        .values({
          id: createId("cdoc"),
          courseId,
          documentId: item.documentId,
          sortOrder: item.sortOrder ?? order,
          role: item.role || "core",
          guideJson: prevGuide?.guideJson ?? null,
          guideUpdatedAt: prevGuide?.guideUpdatedAt ?? null,
          addedAt: now,
        })
        .run();
      order += 1;
    }

    db.update(schema.courses)
      .set({ updatedAt: now })
      .where(eq(schema.courses.id, courseId))
      .run();
  });

  tx();
  return getCourseDetail(courseId);
}

export function deleteCourse(courseId: string) {
  const db = getDb();
  const existing = db
    .select({ id: schema.courses.id })
    .from(schema.courses)
    .where(eq(schema.courses.id, courseId))
    .get();
  if (!existing) {
    throw new ApiError(404, "Course not found");
  }

  const audioRows = db
    .select({ audioFilePath: schema.courseStudioItems.audioFilePath })
    .from(schema.courseStudioItems)
    .where(eq(schema.courseStudioItems.courseId, courseId))
    .all();

  db.delete(schema.courses).where(eq(schema.courses.id, courseId)).run();

  const audioDir = getCourseAudioDir();
  for (const row of audioRows) {
    if (!row.audioFilePath) continue;
    const safeName = path.basename(row.audioFilePath);
    if (safeName === row.audioFilePath && !safeName.includes("..")) {
      const fullPath = path.join(audioDir, safeName);
      try {
        if (fs.existsSync(fullPath)) fs.unlinkSync(fullPath);
      } catch {
        // Ignore cleanup errors for missing/locked audio files
      }
    }
  }

  return { ok: true };
}
