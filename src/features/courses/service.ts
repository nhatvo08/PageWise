import fs from "fs";
import path from "path";
import { eq, inArray } from "drizzle-orm";
import { getCourseAudioDir, getDb, getSqlite, schema } from "@/db";
import { buildGenerationCallParams, createLanguageModelFromConfig } from "@/lib/ai/provider-factory";
import { resolveAiTaskRuntime } from "@/features/settings/server";
import { createId } from "@/lib/utils";
import { ApiError } from "@/shared/api/route-handler";
import type {
  CreateCourseInput,
  SetCourseDocumentsInput,
  UpdateCourseInput,
} from "./schemas";

import {getCourseDetail} from "./course-query";
export {getCourseDetail,listCourses} from "./course-query";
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
        learningMode: parsed.learningMode ?? "deep_mastery",
        createdAt: now,
        updatedAt: now,
      })
      .run();

    [...new Set(parsed.documentIds)].filter(id=>validDocIds.includes(id)).forEach((docId, idx) => {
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

function assertCourseExists(courseId: string) {
  const existing = getDb()
    .select({ id: schema.courses.id })
    .from(schema.courses)
    .where(eq(schema.courses.id, courseId))
    .get();
  if (!existing) throw new ApiError(404, "Course not found");
}

export function resolveCourseAiProvider(
  taskId: "studioAudio" | "quiz" | "flashcards",
  courseId: string,
  locale: "vi" | "en",
  explicitProviderId?: string
) {
  const aiTask = resolveAiTaskRuntime(taskId, { courseId, locale, explicitProviderId });
  const providerCfg = aiTask.config;
  if (!providerCfg) {
    throw new ApiError(
      400,
      locale === "vi"
        ? "Chưa cấu hình AI Provider. Vui lòng vào Cài đặt để thêm API Key."
        : "No AI Provider configured. Please add one in Settings."
    );
  }
  const model = createLanguageModelFromConfig(providerCfg);
  const repairModel = aiTask.repairConfig
    ? createLanguageModelFromConfig(aiTask.repairConfig)
    : model;
  const callParams = providerCfg.model
    ? buildGenerationCallParams(providerCfg, { temperature: 0.3 })
    : {};
  const temperature =
    typeof callParams.temperature === "number" ? callParams.temperature : 0.3;
  return { providerCfg, repairConfig: aiTask.repairConfig, model, repairModel, temperature };
}

export function resolveCourseTargetDocuments(
  courseId: string,
  documentIds: string[] | undefined,
  messages: { emptySelection: string; emptyCourse: string }
) {
  const course = getCourseDetail(courseId);
  const allDocIds = course.documents.map((d) => d.id);
  if (documentIds !== undefined && documentIds.length === 0) {
    throw new ApiError(400, messages.emptySelection);
  }
  const targetDocIds =
    documentIds !== undefined
      ? documentIds.filter((id) => allDocIds.includes(id))
      : allDocIds;
  if (targetDocIds.length === 0) {
    throw new ApiError(400, messages.emptyCourse);
  }
  return { course, targetDocIds };
}

export function updateCourse(courseId: string, parsed: UpdateCourseInput) {
  const db = getDb();
  assertCourseExists(courseId);

  const updates: Partial<typeof schema.courses.$inferInsert> = {
    updatedAt: Date.now(),
  };
  if(parsed.notebookConfig)updates.notebookConfigJson=JSON.stringify(parsed.notebookConfig);
  if (parsed.title !== undefined) updates.title = parsed.title.trim();
  if (parsed.description !== undefined) {
    updates.description = parsed.description.trim();
  }
  if (parsed.color !== undefined) updates.color = parsed.color;
  if (parsed.examDate !== undefined) {updates.examDate = parsed.examDate;updates.studyPlanJson=null;}
  if (parsed.learningMode !== undefined) {
    updates.learningMode = parsed.learningMode;
    updates.studyPlanJson = null;
  }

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
  assertCourseExists(courseId);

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
    { groupName:string;notes:string;guideJson: string | null; guideUpdatedAt: number | null }
  >();
  const existingLinks = db
    .select({
      documentId: schema.courseDocuments.documentId,
      groupName:schema.courseDocuments.groupName,notes:schema.courseDocuments.notes,
      guideJson: schema.courseDocuments.guideJson,
      guideUpdatedAt: schema.courseDocuments.guideUpdatedAt,
    })
    .from(schema.courseDocuments)
    .where(eq(schema.courseDocuments.courseId, courseId))
    .all();
  for (const row of existingLinks) {
    existingGuides.set(row.documentId, {
      groupName:row.groupName,notes:row.notes,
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
          groupName:item.groupName??prevGuide?.groupName??"",notes:item.notes??prevGuide?.notes??"",
          guideJson: prevGuide?.guideJson ?? null,
          guideUpdatedAt: prevGuide?.guideUpdatedAt ?? null,
          addedAt: now,
        })
        .run();
      order += 1;
    }

    db.update(schema.courses)
      .set({updatedAt:now,...(existingLinks.length!==validSet.size||existingLinks.some(d=>!validSet.has(d.documentId))?{knowledgeGraphJson:null,studyPlanJson:null,overviewJson:null}:{})})
      .where(eq(schema.courses.id, courseId))
      .run();
  });

  tx();
  return getCourseDetail(courseId);
}

export function deleteCourse(courseId: string) {
  const db = getDb();
  assertCourseExists(courseId);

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
