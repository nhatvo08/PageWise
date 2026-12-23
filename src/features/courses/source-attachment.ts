import { and, eq } from "drizzle-orm";
import { getDb, schema } from "@/db";
import { ingestDocument } from "@/lib/adapters";
import { createId } from "@/lib/utils";
import { ApiError } from "@/shared/api/route-handler";
import { getCourseDetail } from "./course-query";
import type { CourseDetail, CourseDocRole, AttachCourseSourceInput } from "./schemas";
export function attachDocumentToCourse(courseId: string, documentId: string, role: CourseDocRole = "core"): CourseDetail {
  const db = getDb();
  const course = db.select({ id: schema.courses.id }).from(schema.courses).where(eq(schema.courses.id, courseId)).get();
  if (!course) throw new ApiError(404, "Course not found");

  const doc = db.select({ id: schema.documents.id }).from(schema.documents).where(eq(schema.documents.id, documentId)).get();
  if (!doc) throw new ApiError(404, "Document not found");

  const existing = db
    .select({ id: schema.courseDocuments.id })
    .from(schema.courseDocuments)
    .where(and(eq(schema.courseDocuments.courseId, courseId), eq(schema.courseDocuments.documentId, documentId)))
    .get();

  const now = Date.now();
  if (existing) {
    db.update(schema.courseDocuments).set({ role }).where(eq(schema.courseDocuments.id, existing.id)).run();
  } else {
    const existingCount = db
      .select({ id: schema.courseDocuments.id })
      .from(schema.courseDocuments)
      .where(eq(schema.courseDocuments.courseId, courseId))
      .all().length;

    db.insert(schema.courseDocuments)
      .values({
        id: createId("cdoc"),
        courseId,
        documentId,
        role,
        sortOrder: existingCount,
        addedAt: now,
      })
      .run();
  }

  db.update(schema.courses)
    .set({ updatedAt: now, knowledgeGraphJson: null, studyPlanJson: null, overviewJson: null })
    .where(eq(schema.courses.id, courseId))
    .run();

  return getCourseDetail(courseId);
}

export async function attachOrIngestCourseSource(
  courseId: string,
  input: AttachCourseSourceInput,
): Promise<{ course: CourseDetail; documentId: string }> {
  if (input.type === "document") {
    const course = attachDocumentToCourse(courseId, input.documentId, input.role);
    return { course, documentId: input.documentId };
  }

  const db = getDb();
  const existingCourse = db.select({ id: schema.courses.id }).from(schema.courses).where(eq(schema.courses.id, courseId)).get();
  if (!existingCourse) {
    throw new ApiError(404, "Course not found");
  }

  // Pasted text -> ingest as Markdown document & attach
  const safeBase =
    input.title
      .replace(/[^\p{L}\p{N}_-]+/gu, "_")
      .replace(/^_+|_+$/g, "")
      .slice(0, 60) || "pasted_source";
  const markdown = `# ${input.title}\n\n${input.content}`;
  const ingested = await ingestDocument({
    buffer: Buffer.from(markdown, "utf8"),
    fileName: `${safeBase}.md`,
    fileType: "md",
    tags: ["pasted-source"],
  });

  const course = attachDocumentToCourse(courseId, ingested.id, input.role);
  return { course, documentId: ingested.id };
}
