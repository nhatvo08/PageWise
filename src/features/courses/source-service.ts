import crypto from "crypto";
import { and, eq } from "drizzle-orm";
import { getDb, schema } from "@/db";
import { ingestDocument } from "@/lib/adapters";
import {
  createLanguageModelFromConfig,
  getActiveChatProvider,
  getActiveFastProvider,
  getEffectiveMaxTokens,
} from "@/lib/ai/provider-factory";
import {
  extractBestMatchingSnippet,
  getChunksForUnit,
  getStratifiedDocumentChunks,
  truncateByBudget,
} from "@/lib/ai/retrieval";
import { generateStructuredJson } from "@/lib/ai/structured";
import { createId } from "@/lib/utils";
import { ApiError } from "@/shared/api/route-handler";
import {
  buildCourseOverviewPrompt,
  buildSourceGuidePrompt,
} from "./prompts";
import {
  courseOverviewGeneratedSchema,
  courseSourceGuideGeneratedSchema,
  type AttachCourseSourceInput,
  type CourseDetail,
  type CourseDocRole,
  type CourseOverview,
  type CourseOverviewRequestInput,
  type CourseSourceGuide,
  type CourseSourceGuideRequestInput,
  type CourseSourcePassagePreview,
} from "./schemas";
import { getCourseDetail } from "./service";

function parseJsonSafe<T>(raw: string | null | undefined): T | null {
  if (!raw) return null;
  try {
    return JSON.parse(raw) as T;
  } catch {
    return null;
  }
}

export function computeDocsSignature(docIds: string[]): string {
  const sorted = [...docIds].sort().join("|");
  return crypto.createHash("sha256").update(sorted).digest("hex").slice(0, 16);
}

export function attachDocumentToCourse(
  courseId: string,
  documentId: string,
  role: CourseDocRole = "core"
): CourseDetail {
  const db = getDb();
  const course = db
    .select({ id: schema.courses.id })
    .from(schema.courses)
    .where(eq(schema.courses.id, courseId))
    .get();
  if (!course) throw new ApiError(404, "Course not found");

  const doc = db
    .select({ id: schema.documents.id })
    .from(schema.documents)
    .where(eq(schema.documents.id, documentId))
    .get();
  if (!doc) throw new ApiError(404, "Document not found");

  const existing = db
    .select({ id: schema.courseDocuments.id })
    .from(schema.courseDocuments)
    .where(
      and(
        eq(schema.courseDocuments.courseId, courseId),
        eq(schema.courseDocuments.documentId, documentId)
      )
    )
    .get();

  const now = Date.now();
  if (existing) {
    db.update(schema.courseDocuments)
      .set({ role })
      .where(eq(schema.courseDocuments.id, existing.id))
      .run();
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
    .set({ updatedAt: now })
    .where(eq(schema.courses.id, courseId))
    .run();

  return getCourseDetail(courseId);
}

export async function attachOrIngestCourseSource(
  courseId: string,
  input: AttachCourseSourceInput
): Promise<{ course: CourseDetail; documentId: string }> {
  if (input.type === "document") {
    const course = attachDocumentToCourse(
      courseId,
      input.documentId,
      input.role
    );
    return { course, documentId: input.documentId };
  }

  const db = getDb();
  const existingCourse = db
    .select({ id: schema.courses.id })
    .from(schema.courses)
    .where(eq(schema.courses.id, courseId))
    .get();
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

export function getSourcePassagePreview(opts: {
  courseId: string;
  documentId: string;
  unitIndex?: number;
  query?: string;
}): CourseSourcePassagePreview {
  const db = getDb();
  const link = db
    .select({
      role: schema.courseDocuments.role,
      guideJson: schema.courseDocuments.guideJson,
      title: schema.documents.title,
      fileType: schema.documents.fileType,
      totalUnits: schema.documents.totalUnits,
    })
    .from(schema.courseDocuments)
    .innerJoin(
      schema.documents,
      eq(schema.courseDocuments.documentId, schema.documents.id)
    )
    .where(
      and(
        eq(schema.courseDocuments.courseId, opts.courseId),
        eq(schema.courseDocuments.documentId, opts.documentId)
      )
    )
    .get();

  if (!link) {
    throw new ApiError(404, "Source document not found in this course");
  }

  const safeUnit = Math.max(
    1,
    Math.min(link.totalUnits || 1, opts.unitIndex || 1)
  );
  const chunks = getChunksForUnit(opts.documentId, safeUnit);
  const combinedContent = chunks
    .map((c) => c.content.trim())
    .filter(Boolean)
    .join("\n\n");

  const unitLabel = chunks[0]?.unitLabel || `Unit ${safeUnit}`;
  const heading = chunks[0]?.heading || "";
  const highlightSnippet =
    opts.query && combinedContent
      ? extractBestMatchingSnippet(combinedContent, opts.query, 180)
      : combinedContent.slice(0, 180);

  return {
    documentId: opts.documentId,
    documentTitle: link.title,
    fileType: link.fileType,
    role: (link.role || "core") as CourseDocRole,
    totalUnits: link.totalUnits || 1,
    unitIndex: safeUnit,
    unitLabel,
    heading,
    content: combinedContent,
    highlightSnippet,
    guide: parseJsonSafe<CourseSourceGuide>(link.guideJson),
  };
}

export async function generateSourceGuide(
  courseId: string,
  documentId: string,
  parsed: CourseSourceGuideRequestInput
): Promise<CourseSourceGuide> {
  const db = getDb();
  const course = getCourseDetail(courseId);
  const link = db
    .select({
      id: schema.courseDocuments.id,
      role: schema.courseDocuments.role,
      guideJson: schema.courseDocuments.guideJson,
      title: schema.documents.title,
    })
    .from(schema.courseDocuments)
    .innerJoin(
      schema.documents,
      eq(schema.courseDocuments.documentId, schema.documents.id)
    )
    .where(
      and(
        eq(schema.courseDocuments.courseId, courseId),
        eq(schema.courseDocuments.documentId, documentId)
      )
    )
    .get();

  if (!link) {
    throw new ApiError(404, "Source document not found in this course");
  }

  if (!parsed.force) {
    const cached = parseJsonSafe<CourseSourceGuide>(link.guideJson);
    if (cached && cached.summary) {
      return cached;
    }
  }

  const providerCfg =
    getActiveFastProvider(parsed.providerId) ||
    getActiveChatProvider(parsed.providerId);
  if (!providerCfg) {
    throw new ApiError(
      400,
      parsed.locale === "vi"
        ? "Chưa cấu hình AI Provider. Vui lòng vào Cài đặt để thêm API Key."
        : "No AI Provider configured. Please add one in Settings."
    );
  }

  const sampled = getStratifiedDocumentChunks(documentId, 6);
  const contextBlock = truncateByBudget(
    sampled
      .map(
        (c) =>
          `[${c.unitLabel}${c.heading ? ` | ${c.heading}` : ""}]\n${c.content}`
      )
      .join("\n\n"),
    10_000
  );

  const model = createLanguageModelFromConfig(providerCfg);
  const { data } = await generateStructuredJson({
    model,
    repairModel: model,
    providerType: providerCfg.providerType,
    providerConfig: providerCfg,
    schema: courseSourceGuideGeneratedSchema,
    expectedType: "object",
    temperature: 0.3,
    maxOutputTokens: getEffectiveMaxTokens(providerCfg, 1200),
    prompt: buildSourceGuidePrompt({
      courseTitle: course.title,
      documentTitle: link.title,
      documentRole: link.role,
      contextBlock,
      locale: parsed.locale,
    }),
  });

  const now = Date.now();
  const guide: CourseSourceGuide = {
    summary: data.summary.trim(),
    keyTopics: data.keyTopics.map((t) => t.trim()).filter(Boolean),
    keyQuestions: data.keyQuestions.map((q) => q.trim()).filter(Boolean),
    updatedAt: now,
  };

  db.update(schema.courseDocuments)
    .set({ guideJson: JSON.stringify(guide), guideUpdatedAt: now })
    .where(eq(schema.courseDocuments.id, link.id))
    .run();

  return guide;
}

export async function generateCourseOverview(
  courseId: string,
  parsed: CourseOverviewRequestInput
): Promise<CourseOverview> {
  const db = getDb();
  const course = getCourseDetail(courseId);
  const allDocIds = course.documents.map((d) => d.id);
  const targetDocIds =
    parsed.documentIds && parsed.documentIds.length > 0
      ? parsed.documentIds.filter((id) => allDocIds.includes(id))
      : allDocIds;

  if (targetDocIds.length === 0) {
    throw new ApiError(
      400,
      parsed.locale === "vi"
        ? "Môn học chưa có tài liệu nào để tạo Tổng quan."
        : "Add at least one source document before generating a Notebook Overview."
    );
  }

  const signature = computeDocsSignature(targetDocIds);
  if (!parsed.force && course.overview?.docSignature === signature) {
    return course.overview;
  }

  const providerCfg =
    getActiveFastProvider(parsed.providerId) ||
    getActiveChatProvider(parsed.providerId);
  if (!providerCfg) {
    throw new ApiError(
      400,
      parsed.locale === "vi"
        ? "Chưa cấu hình AI Provider. Vui lòng vào Cài đặt để thêm API Key."
        : "No AI Provider configured. Please add one in Settings."
    );
  }

  const targetDocs = course.documents.filter((d) =>
    targetDocIds.includes(d.id)
  );
  const docCatalog = targetDocs
    .map((d) => `- "${d.title}" (${d.role}, ${d.totalUnits} units)`)
    .join("\n");

  const perDocChunks = Math.max(1, Math.min(3, Math.floor(10 / targetDocs.length)));
  const sampledBlocks: string[] = [];
  for (const doc of targetDocs.slice(0, 8)) {
    const chunks = getStratifiedDocumentChunks(doc.id, perDocChunks);
    for (const c of chunks) {
      sampledBlocks.push(
        `--- ["${doc.title}" | ${c.unitLabel}${c.heading ? ` | ${c.heading}` : ""}] ---\n${c.content}`
      );
    }
  }

  const weakSpotsSummary = course.mastery.weakSpots
    .filter((w) => targetDocIds.includes(w.documentId))
    .slice(0, 4)
    .map(
      (w) =>
        `- ${w.documentTitle} · ${w.unitLabel} (mastery: ${w.masteryScore ?? "N/A"}%${w.missedTopics.length ? `; missed: ${w.missedTopics.slice(0, 2).join(", ")}` : ""})`
    )
    .join("\n");

  const model = createLanguageModelFromConfig(providerCfg);
  const { data } = await generateStructuredJson({
    model,
    repairModel: model,
    providerType: providerCfg.providerType,
    providerConfig: providerCfg,
    schema: courseOverviewGeneratedSchema,
    expectedType: "object",
    temperature: 0.35,
    maxOutputTokens: getEffectiveMaxTokens(providerCfg, 1400),
    prompt: buildCourseOverviewPrompt({
      courseTitle: course.title,
      courseDescription: course.description,
      docCatalog,
      weakSpotsSummary,
      contextBlock: truncateByBudget(sampledBlocks.join("\n\n"), 12_000),
      locale: parsed.locale,
    }),
  });

  const now = Date.now();
  const overview: CourseOverview = {
    summary: data.summary.trim(),
    themes: data.themes.map((t) => t.trim()).filter(Boolean),
    suggestedQuestions: data.suggestedQuestions
      .map((q) => q.trim())
      .filter(Boolean),
    docSignature: signature,
    updatedAt: now,
  };

  db.update(schema.courses)
    .set({
      overviewJson: JSON.stringify(overview),
      overviewUpdatedAt: now,
      updatedAt: now,
    })
    .where(eq(schema.courses.id, courseId))
    .run();

  return overview;
}
