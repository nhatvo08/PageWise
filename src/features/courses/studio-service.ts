import fs from "fs";
import path from "path";
import { and, desc, eq, inArray } from "drizzle-orm";
import { getCourseAudioDir, getDb, schema } from "@/db";
import { createNote } from "@/features/notes/server";
import { ingestDocument } from "@/lib/adapters";
import { createId } from "@/lib/utils";
import { ApiError } from "@/shared/api/route-handler";
import type {
  CourseDetail,
  CourseStudioItem,
  CourseStudioItemKind,
  CreateCourseStudioNoteInput,
  CrossDocCitation,
  UpdateCourseStudioItemInput,
} from "./schemas";
import { attachDocumentToCourse } from "./source-service";

function safeParseJson<T>(raw: string | null | undefined, fallback: T): T {
  if (!raw) return fallback;
  try {
    return JSON.parse(raw) as T;
  } catch {
    return fallback;
  }
}

function mapStudioRow(
  row: typeof schema.courseStudioItems.$inferSelect
): CourseStudioItem {
  return {
    id: row.id,
    courseId: row.courseId,
    kind: row.kind as CourseStudioItemKind,
    title: row.title,
    contentMarkdown: row.contentMarkdown,
    payload: safeParseJson<Record<string, unknown>>(row.payloadJson, {}),
    sourceDocIds: safeParseJson<string[]>(row.sourceDocIdsJson, []),
    citations: safeParseJson<CrossDocCitation[]>(row.citationsJson, []),
    audioFilePath: row.audioFilePath ?? null,
    audioMimeType: row.audioMimeType ?? null,
    isPinned: Boolean(row.isPinned),
    exportedNoteId: row.exportedNoteId ?? null,
    convertedDocumentId: row.convertedDocumentId ?? null,
    createdAt: row.createdAt,
    updatedAt: row.updatedAt,
  };
}

function ensureCourseExists(courseId: string): void {
  const db = getDb();
  const row = db
    .select({ id: schema.courses.id })
    .from(schema.courses)
    .where(eq(schema.courses.id, courseId))
    .get();
  if (!row) throw new ApiError(404, "Course not found");
}

export function listCourseStudioItems(courseId: string): CourseStudioItem[] {
  ensureCourseExists(courseId);
  const db = getDb();
  const rows = db
    .select()
    .from(schema.courseStudioItems)
    .where(eq(schema.courseStudioItems.courseId, courseId))
    .orderBy(
      desc(schema.courseStudioItems.isPinned),
      desc(schema.courseStudioItems.updatedAt)
    )
    .all();

  return rows.map(mapStudioRow);
}

export function getCourseStudioItem(
  courseId: string,
  itemId: string
): CourseStudioItem {
  const db = getDb();
  const row = db
    .select()
    .from(schema.courseStudioItems)
    .where(
      and(
        eq(schema.courseStudioItems.id, itemId),
        eq(schema.courseStudioItems.courseId, courseId)
      )
    )
    .get();
  if (!row) {
    throw new ApiError(404, "Studio item not found");
  }
  return mapStudioRow(row);
}

export function insertCourseStudioItem(opts: {
  courseId: string;
  kind: CourseStudioItemKind;
  title: string;
  contentMarkdown: string;
  payload?: Record<string, unknown>;
  sourceDocIds?: string[];
  citations?: CrossDocCitation[];
  audioFilePath?: string | null;
  audioMimeType?: string | null;
  isPinned?: boolean;
}): CourseStudioItem {
  ensureCourseExists(opts.courseId);
  const db = getDb();
  const now = Date.now();
  const id = createId("csi");

  db.insert(schema.courseStudioItems)
    .values({
      id,
      courseId: opts.courseId,
      kind: opts.kind,
      title: opts.title.trim(),
      contentMarkdown: opts.contentMarkdown,
      payloadJson: JSON.stringify(opts.payload ?? {}),
      sourceDocIdsJson: JSON.stringify(opts.sourceDocIds ?? []),
      citationsJson: JSON.stringify(opts.citations ?? []),
      audioFilePath: opts.audioFilePath ?? null,
      audioMimeType: opts.audioMimeType ?? null,
      isPinned: opts.isPinned ? 1 : 0,
      createdAt: now,
      updatedAt: now,
    })
    .run();

  return getCourseStudioItem(opts.courseId, id);
}

export function createCourseStudioNote(
  courseId: string,
  parsed: CreateCourseStudioNoteInput
): CourseStudioItem {
  return insertCourseStudioItem({
    courseId,
    kind: "note",
    title: parsed.title,
    contentMarkdown: parsed.contentMarkdown,
    sourceDocIds: parsed.sourceDocIds,
    citations: parsed.citations,
    isPinned: parsed.isPinned,
  });
}

export function updateCourseStudioItem(
  courseId: string,
  itemId: string,
  parsed: UpdateCourseStudioItemInput
): CourseStudioItem {
  const db = getDb();
  const existing = db
    .select({ id: schema.courseStudioItems.id })
    .from(schema.courseStudioItems)
    .where(
      and(
        eq(schema.courseStudioItems.id, itemId),
        eq(schema.courseStudioItems.courseId, courseId)
      )
    )
    .get();
  if (!existing) throw new ApiError(404, "Studio item not found");

  const updates: Partial<typeof schema.courseStudioItems.$inferInsert> = {
    updatedAt: Date.now(),
  };
  if(parsed.artifactCode!==undefined){
    const item=getCourseStudioItem(courseId,itemId);
    if(!["slide_deck","slide_overview","data_table","infographic","interactive_report"].includes(item.kind))throw new ApiError(400,"Invalid artifact");
    updates.payloadJson=JSON.stringify({...item.payload,code:parsed.artifactCode});
  }
  if (parsed.title !== undefined) updates.title = parsed.title.trim();
  if (parsed.contentMarkdown !== undefined) {
    updates.contentMarkdown = parsed.contentMarkdown;
  }
  if (parsed.isPinned !== undefined) updates.isPinned = parsed.isPinned ? 1 : 0;

  db.update(schema.courseStudioItems)
    .set(updates)
    .where(eq(schema.courseStudioItems.id, itemId))
    .run();

  return getCourseStudioItem(courseId, itemId);
}

export function deleteCourseStudioItem(courseId: string, itemId: string) {
  const db = getDb();
  const existing = db
    .select({
      id: schema.courseStudioItems.id,
      audioFilePath: schema.courseStudioItems.audioFilePath,
    })
    .from(schema.courseStudioItems)
    .where(
      and(
        eq(schema.courseStudioItems.id, itemId),
        eq(schema.courseStudioItems.courseId, courseId)
      )
    )
    .get();
  if (!existing) throw new ApiError(404, "Studio item not found");

  db.delete(schema.courseStudioItems)
    .where(eq(schema.courseStudioItems.id, itemId))
    .run();

  if (existing.audioFilePath) {
    const safeName = path.basename(existing.audioFilePath);
    if (safeName === existing.audioFilePath && !safeName.includes("..")) {
      const fullPath = path.join(getCourseAudioDir(), safeName);
      try {
        if (fs.existsSync(fullPath)) fs.unlinkSync(fullPath);
      } catch {
        // Ignore cleanup errors for missing/locked audio files
      }
    }
  }

  return { ok: true };
}

function buildExportableMarkdown(item: CourseStudioItem): string {
  const parts: string[] = [`# ${item.title}`];
  const mermaidCode =
    typeof item.payload?.mermaidCode === "string"
      ? item.payload.mermaidCode.trim()
      : "";
  if (mermaidCode) {
    parts.push("```mermaid\n" + mermaidCode + "\n```");
  }
  if (item.contentMarkdown.trim()) {
    parts.push(item.contentMarkdown.trim());
  }
  if (item.citations.length > 0) {
    const refs = item.citations
      .map(
        (c, i) =>
          `- [${c.index ?? i + 1}] ${c.documentTitle} · ${c.unitLabel}${c.heading ? ` (${c.heading})` : ""}`
      )
      .join("\n");
    parts.push(`## Sources\n${refs}`);
  }
  return parts.join("\n\n");
}

export async function convertStudioItemToSource(
  courseId: string,
  itemId: string
): Promise<{ item: CourseStudioItem; course: CourseDetail; documentId: string }> {
  const db = getDb();
  const item = getCourseStudioItem(courseId, itemId);
  const markdown = buildExportableMarkdown(item);

  const safeBase =
    item.title
      .replace(/[^\p{L}\p{N}_-]+/gu, "_")
      .replace(/^_+|_+$/g, "")
      .slice(0, 60) || "studio_note";

  const ingested = await ingestDocument({
    buffer: Buffer.from(markdown, "utf8"),
    fileName: `${safeBase}.md`,
    fileType: "md",
    tags: ["notebook-note", item.kind],
  });

  const course = attachDocumentToCourse(courseId, ingested.id, "reference");
  const now = Date.now();
  db.update(schema.courseStudioItems)
    .set({ convertedDocumentId: ingested.id, updatedAt: now })
    .where(eq(schema.courseStudioItems.id, itemId))
    .run();

  return {
    item: getCourseStudioItem(courseId, itemId),
    course,
    documentId: ingested.id,
  };
}

export function exportStudioItemToVaultNotes(
  courseId: string,
  itemId: string
): { item: CourseStudioItem; noteId: string } {
  const db = getDb();
  const item = getCourseStudioItem(courseId, itemId);
  const course = db
    .select({ title: schema.courses.title })
    .from(schema.courses)
    .where(eq(schema.courses.id, courseId))
    .get();
  if (!course) throw new ApiError(404, "Course not found");

  const courseTag = course.title
    .toLowerCase()
    .replace(/[^\p{L}\p{N}_-]+/gu, "-")
    .replace(/^-+|-+$/g, "")
    .slice(0, 40);

  const existingDocIds =
    item.sourceDocIds.length > 0
      ? new Set(
          db
            .select({ id: schema.documents.id })
            .from(schema.documents)
            .where(inArray(schema.documents.id, item.sourceDocIds))
            .all()
            .map((d) => d.id)
        )
      : new Set<string>();
  const resolvedDocumentId =
    item.sourceDocIds.find((id) => existingDocIds.has(id)) ?? null;

  const createdNote = createNote({
    documentId: resolvedDocumentId,
    folderId: null,
    dailyDate: null,
    unitIndex: null,
    unitLabel: "",
    title: item.title,
    content: buildExportableMarkdown(item),
    category: item.kind === "study_guide" ? "review" : "key_idea",
    tags: [courseTag || "course-notebook", item.kind].filter(Boolean),
    aliases: [],
    properties: {
      course_id: courseId,
      course_title: course.title,
      studio_kind: item.kind,
    },
    sourceType: item.kind === "note" ? "manual" : "summary",
    isPinned: item.isPinned,
  });

  db.update(schema.courseStudioItems)
    .set({ exportedNoteId: createdNote.id, updatedAt: Date.now() })
    .where(eq(schema.courseStudioItems.id, itemId))
    .run();

  return {
    item: getCourseStudioItem(courseId, itemId),
    noteId: createdNote.id,
  };
}
