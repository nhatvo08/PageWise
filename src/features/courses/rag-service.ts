import { parseRagSettings, resolveSetting, parseKnowledgeWorkspaceSettings } from "@/features/settings/server";
import { streamText, type ModelMessage } from "ai";
import { eq, inArray, ne } from "drizzle-orm";
import { getDb, getSqlite, schema } from "@/db";
import {
  buildLearnerProfilePrompt,
  getLearnerProfile,
} from "@/lib/ai/learner-profile";
import {
  applyModelSystemPrefix,
  buildGenerationCallParams,
  createLanguageModelFromConfig,
  getActiveChatProvider,
  getActiveFastProvider,
  getEffectiveMaxTokens,
  getEffectiveTimeoutMs,
} from "@/lib/ai/provider-factory";
import { combineAbortSignals } from "@/lib/ai/abort";
import {
  extractBestMatchingSnippet,
  getChunksForUnit,
  getStratifiedDocumentChunks,
  hybridRetrieveAcrossDocs,
  rewriteQueryWithHistory,
  truncateByBudget,
} from "@/lib/ai/retrieval";
import { generateStructuredJson } from "@/lib/ai/structured";
import { normalizeQuizQuestion } from "@/features/quiz/server";
import { ApiError } from "@/shared/api/route-handler";
import { buildCourseChatSystemPrompt } from "./prompts";
import { saveCourseChatMessage } from "./chat-session-service";
import {
  courseExamGeneratedSchema,
  type CourseChatRequestInput,
  type CourseExamQuestion,
  type CourseExamRequestInput,
  type CourseExamResult,
  type CrossDocCitation,
  type RelatedConceptHit,
} from "./schemas";
import { getCourseDetail } from "./service";

const MAX_HEADER_CITATIONS_BYTES = 2600;

function encodeCrossDocCitationsHeader(citations: CrossDocCitation[]): string {
  const compact: CrossDocCitation[] = [];
  for (const c of citations.slice(0, 8)) {
    const item: CrossDocCitation = {
      index: c.index,
      documentId: c.documentId,
      documentTitle: c.documentTitle.slice(0, 44),
      unitIndex: c.unitIndex,
      unitLabel: c.unitLabel.slice(0, 28),
      heading: (c.heading || "").slice(0, 44),
      snippet: c.snippet.slice(0, 88),
    };
    const encoded = encodeURIComponent(JSON.stringify([...compact, item]));
    if (encoded.length > MAX_HEADER_CITATIONS_BYTES) break;
    compact.push(item);
  }
  return encodeURIComponent(JSON.stringify(compact));
}

export async function streamCourseChatReply(
  courseId: string,
  parsed: CourseChatRequestInput,
  abortSignal?: AbortSignal
): Promise<Response> {
  const providerCfg = getActiveChatProvider(parsed.providerId);
  if (!providerCfg) {
    throw new ApiError(
      400,
      parsed.locale === "vi"
        ? "Chưa cấu hình AI Provider. Vui lòng vào Cài đặt để thêm API Key."
        : "No AI Provider configured. Please add one in Settings."
    );
  }

  const course = getCourseDetail(courseId);
  const allDocIds = course.documents.map((d) => d.id);
  if (parsed.documentIds !== undefined && parsed.documentIds.length === 0) {
    throw new ApiError(
      400,
      parsed.locale === "vi"
        ? "Vui lòng chọn ít nhất một tài liệu trong môn học."
        : "Select at least one document from the course."
    );
  }
  const targetDocIds =
    parsed.documentIds !== undefined
      ? parsed.documentIds.filter((id) => allDocIds.includes(id))
      : allDocIds;

  if (targetDocIds.length === 0) {
    throw new ApiError(
      400,
      parsed.locale === "vi"
        ? "Môn học chưa có tài liệu nào. Hãy thêm tài liệu vào môn học trước khi hỏi AI."
        : "This course has no documents yet. Add documents to the course before chatting."
    );
  }

  const docTitleMap = new Map(course.documents.map((d) => [d.id, d.title]));

  const rag = parseRagSettings(resolveSetting("ragSettings", { courseId }).value);
  let searchQuery = parsed.message;
  if (rag.enableQueryRewrite && parsed.history.length >= 2) {
    searchQuery = await rewriteQueryWithHistory({
      message: parsed.message,
      history: parsed.history,
      documentTitle: course.title,
      locale: parsed.locale,
      providerId: parsed.providerId,
    });
  }

  const retrieved = await hybridRetrieveAcrossDocs(targetDocIds, searchQuery, rag.crossDocLimit, {
    enableRerank: rag.enableRerank,
    tuning: rag,
    maxPerDocument: rag.maxPerDocument,
    providerId: parsed.providerId,
  });

  // Deduplicate citations by (documentId, unitIndex) and assign 1-based inline numbers [1], [2], ...
  const citationMap = new Map<string, CrossDocCitation>();
  const numberedExcerpts: string[] = [];
  for (const chunk of retrieved) {
    const docId = chunk.documentId || targetDocIds[0];
    const key = `${docId}:${chunk.unitIndex}`;
    let citation = citationMap.get(key);
    if (!citation) {
      citation = {
        index: citationMap.size + 1,
        documentId: docId,
        documentTitle: docTitleMap.get(docId) || "Document",
        unitIndex: chunk.unitIndex,
        unitLabel: chunk.unitLabel,
        heading: chunk.heading || "",
        snippet:
          chunk.anchorSnippet ||
          extractBestMatchingSnippet(chunk.content, searchQuery, 140),
      };
      citationMap.set(key, citation);
    }
    const title = docTitleMap.get(docId) || "Document";
    numberedExcerpts.push(
      `--- [${citation.index}] Doc: "${title}" | ${chunk.unitLabel}${chunk.heading ? ` | ${chunk.heading}` : ""} ---\n${chunk.content}`
    );
  }
  const citations = Array.from(citationMap.values());

  const numberedContextBlock = truncateByBudget(
    numberedExcerpts.join("\n\n"),
    16_000
  );

  const profileBlock = buildLearnerProfilePrompt(
    getLearnerProfile(),
    parsed.locale
  );

  const docCatalog = course.documents
    .filter((d) => targetDocIds.includes(d.id))
    .map((d) => `- "${d.title}" (${d.role}, ${d.totalUnits} units)`)
    .join("\n");

  const systemPrompt = buildCourseChatSystemPrompt({
    courseTitle: course.title,
    locale: parsed.locale,
    mode: parsed.mode,
    profileBlock,
    docCatalog,
    numberedContextBlock,
  });

  let savedUserMessageId: string | null = null;
  if (parsed.sessionId) {
    savedUserMessageId = saveCourseChatMessage({
      courseId,
      sessionId: parsed.sessionId,
      role: "user",
      content: parsed.message,
      autoTitleFromUserText: parsed.message,
    });
  }

  const messages: ModelMessage[] = [
    ...parsed.history.slice(-10).map((m) => ({
      role: m.role,
      content: m.content.slice(0, 4000),
    })),
    { role: "user", content: parsed.message },
  ];

  let streamedText = "";
  let persisted = false;
  const persistAssistantMessage = (text: string) => {
    if (persisted || !parsed.sessionId || !text.trim()) return;
    persisted = true;
    try {
      saveCourseChatMessage({
        courseId,
        sessionId: parsed.sessionId,
        role: "assistant",
        content: text,
        citations,
      });
    } catch {
      // Do not break stream completion if persistence fails
    }
  };

  const model = createLanguageModelFromConfig(providerCfg);
  const callParams = buildGenerationCallParams(providerCfg);
  const effectiveSignal = providerCfg.options?.timeoutMs
    ? combineAbortSignals(abortSignal, getEffectiveTimeoutMs(providerCfg, 90_000))
    : abortSignal;
  const result = streamText({
    model,
    system: applyModelSystemPrefix(systemPrompt, providerCfg),
    messages,
    ...callParams,
    maxOutputTokens: getEffectiveMaxTokens(providerCfg, providerCfg.maxTokens),
    abortSignal: effectiveSignal,
    onChunk: ({ chunk }) => {
      if (chunk.type === "text-delta") {
        streamedText += chunk.text;
      }
    },
    onAbort: () => {
      if (streamedText.trim().length >= 16) {
        persistAssistantMessage(streamedText);
      }
    },
    onError: ({ error }) => {
      console.warn(
        "[PageWise Course Chat Stream Error]",
        error instanceof Error ? error.message : error
      );
      if (!streamedText.trim() && savedUserMessageId && !persisted) {
        const orphanId = savedUserMessageId;
        savedUserMessageId = null;
        try {
          const db = getDb();
          db.delete(schema.courseChatMessages)
            .where(eq(schema.courseChatMessages.id, orphanId))
            .run();
        } catch {
          // Ignore cleanup errors for orphaned user message
        }
      }
    },
    onFinish: ({ text }) => {
      persistAssistantMessage(text || streamedText);
    },
  });

  const response = result.toTextStreamResponse();
  response.headers.set(
    "X-Pagewise-Citations",
    encodeCrossDocCitationsHeader(citations)
  );
  return response;
}

export async function generateCourseExam(
  courseId: string,
  parsed: CourseExamRequestInput
): Promise<CourseExamResult> {
  const providerCfg = getActiveChatProvider(parsed.providerId);
  if (!providerCfg) {
    throw new ApiError(
      400,
      parsed.locale === "vi"
        ? "Chưa cấu hình AI Provider. Vui lòng vào Cài đặt để thêm API Key."
        : "No AI Provider configured. Please add one in Settings."
    );
  }

  const course = getCourseDetail(courseId);
  const allDocIds = course.documents.map((d) => d.id);
  if (parsed.documentIds !== undefined && parsed.documentIds.length === 0) {
    throw new ApiError(
      400,
      parsed.locale === "vi"
        ? "Vui lòng chọn ít nhất một tài liệu trong môn học để tạo đề thi."
        : "Select at least one document from the course to generate an exam."
    );
  }
  const targetDocIds =
    parsed.documentIds !== undefined
      ? parsed.documentIds.filter((id) => allDocIds.includes(id))
      : allDocIds;

  if (targetDocIds.length === 0) {
    throw new ApiError(
      400,
      parsed.locale === "vi"
        ? "Môn học chưa có tài liệu nào để tạo đề thi."
        : "Add at least one document to the course before generating an exam."
    );
  }

  const docTitleMap = new Map(course.documents.map((d) => [d.id, d.title]));
  const contextParts: string[] = [];

  if (parsed.focusWeakSpots && course.mastery.weakSpots.length > 0) {
    for (const ws of course.mastery.weakSpots
      .filter((w) => targetDocIds.includes(w.documentId))
      .slice(0, 5)) {
      const chunks = getChunksForUnit(ws.documentId, ws.unitIndex).slice(0, 2);
      for (const c of chunks) {
        contextParts.push(
          `[WEAK SPOT | docId=${ws.documentId} | "${ws.documentTitle}" | unitIndex=${c.unitIndex} | ${c.unitLabel}]\n${c.content}`
        );
      }
    }
  }

  const perDocSample = Math.max(1, Math.ceil(8 / targetDocIds.length));
  for (const docId of targetDocIds) {
    const title = docTitleMap.get(docId) || "Document";
    const sampled = getStratifiedDocumentChunks(docId, perDocSample);
    for (const c of sampled) {
      contextParts.push(
        `[docId=${docId} | "${title}" | unitIndex=${c.unitIndex} | ${c.unitLabel}]\n${c.content}`
      );
    }
  }

  const contextBlock = truncateByBudget(contextParts.join("\n\n"), 14_000);
  const lang = parsed.locale === "vi" ? "Vietnamese (Tiếng Việt)" : "English";
  const { courseExamStrictGrading, courseExamDefaultMinutes } = parseKnowledgeWorkspaceSettings(
    resolveSetting("knowledgeWorkspaceSettings", { courseId }).value
  );
  const profilePrompt = buildLearnerProfilePrompt(
    getLearnerProfile(),
    parsed.locale
  );
  const fastCfg = getActiveFastProvider(parsed.providerId);
  const model = createLanguageModelFromConfig(providerCfg);
  const repairModel = fastCfg ? createLanguageModelFromConfig(fastCfg) : model;

  const { data } = await generateStructuredJson({
    model,
    repairModel,
    providerType: providerCfg.providerType,
    providerConfig: providerCfg,
    schema: courseExamGeneratedSchema,
    expectedType: "object",
    temperature: 0.35,
    maxOutputTokens: getEffectiveMaxTokens(providerCfg, 2600),
    prompt: `Create a comprehensive cross-document practice exam in ${lang} for the course "${course.title}".
Generate exactly ${parsed.count} questions (type: ${parsed.quizType}, Bloom level: ${parsed.bloomLevel}).
Cover multiple source documents when available and test synthesis, comparison, and application.
Design this exam to take approximately ${courseExamDefaultMinutes} minutes in total.
${courseExamStrictGrading ? "For every open question, include a strict self-grading rubric in the explanation with mandatory points and specific errors that lose credit." : ""}
${profilePrompt}
Return ONLY valid JSON matching:
{"title": "...", "questions": [{"type": "mcq" | "open", "question": "...", "options": ["...", "...", "...", "..."], "correctAnswer": "...", "explanation": "...", "bloomLevel": "understand" | "apply" | "case_study" | "adaptive_mix", "sourceDocumentId": "<exact docId from brackets>", "unitIndex": 1, "unitLabel": "Trang 1"}]}

COURSE CONTEXT:
${contextBlock}`,
  });

  const validDocSet = new Set(targetDocIds);
  let normalizedExamQuestions: CourseExamQuestion[] = data.questions
    .slice(0, parsed.count)
    .map((q, idx) => {
      // Never assign invented citations to an arbitrary document. Unverified items
      // can be self-checked but must not enter a document's mastery history.
      const resolvedDocId = validDocSet.has(q.sourceDocumentId) &&
        contextBlock.includes("docId=" + q.sourceDocumentId + ' | "' + docTitleMap.get(q.sourceDocumentId) + '" | unitIndex=' + q.unitIndex + ' |')
        ? q.sourceDocumentId : "";
      const normalized = normalizeQuizQuestion(
        {
          id: `cq_${idx + 1}`,
          type: q.type,
          question: q.question,
          options: q.options,
          correctAnswer: q.correctAnswer,
          explanation: q.explanation,
          bloomLevel: q.bloomLevel,
          unitIndex: q.unitIndex,
          unitLabel: q.unitLabel,
        },
        idx,
        q.unitIndex || 1,
        parsed.bloomLevel,
        parsed.locale,
        true
      );
      return {
        id: `cq_${idx + 1}`,
        type: normalized.type,
        question: normalized.question,
        options: normalized.options,
        correctAnswer: normalized.correctAnswer,
        explanation: normalized.explanation || "",
        bloomLevel: normalized.bloomLevel ?? parsed.bloomLevel,
        sourceDocumentId: resolvedDocId,
        sourceDocumentTitle: docTitleMap.get(resolvedDocId) || "Document",
        unitIndex: normalized.unitIndex,
        unitLabel: normalized.unitLabel,
      };
    });
  if (parsed.quizType === "open") {
    normalizedExamQuestions = normalizedExamQuestions.map((q) => ({
      ...q,
      type: "open",
      options: undefined,
    }));
  } else if (parsed.quizType === "mcq") {
    const mcqs = normalizedExamQuestions.filter((q) => q.type === "mcq");
    if (mcqs.length > 0) normalizedExamQuestions = mcqs;
  }
  const questions = normalizedExamQuestions;

  return {
    title: data.title.trim() || `${course.title} Exam`,
    questions,
  };
}

/**
 * Discovers related passages, notes, and flashcards in OTHER documents across the user's library,
 * prioritizing sibling documents that belong to the same Course(s).
 */
export async function findRelatedConceptsAcrossDocs(opts: {
  documentId: string;
  query: string;
  limit?: number;
}): Promise<RelatedConceptHit[]> {
  const { documentId, query, limit = 6 } = opts;
  if (!query.trim()) return [];

  const db = getDb();
  const sqlite = getSqlite();

  // 1. Identify peer documents in the same course(s)
  const myCourses = db
    .select({ courseId: schema.courseDocuments.courseId })
    .from(schema.courseDocuments)
    .where(eq(schema.courseDocuments.documentId, documentId))
    .all()
    .map((r) => r.courseId);

  const sameCourseDocSet = new Set<string>();
  if (myCourses.length > 0) {
    const peerRows = db
      .select({ documentId: schema.courseDocuments.documentId })
      .from(schema.courseDocuments)
      .where(inArray(schema.courseDocuments.courseId, myCourses))
      .all();
    for (const r of peerRows) {
      if (r.documentId !== documentId) sameCourseDocSet.add(r.documentId);
    }
  }

  // 2. Gather all other documents in library
  const otherDocs = db
    .select({ id: schema.documents.id, title: schema.documents.title })
    .from(schema.documents)
    .where(ne(schema.documents.id, documentId))
    .all();
  if (otherDocs.length === 0) return [];

  const titleMap = new Map(otherDocs.map((d) => [d.id, d.title]));
  const otherIds = otherDocs.map((d) => d.id);

  const chunks = await hybridRetrieveAcrossDocs(otherIds, query, limit * 2, {
    enableRerank: false,
    maxPerDocument: 2,
  });
  if (chunks.length === 0) return [];

  // Boost peer documents from the same course slightly
  const scored = chunks
    .map((c) => {
      const docId = c.documentId || "";
      const inSameCourse = sameCourseDocSet.has(docId);
      const boosted = c.score + (inSameCourse ? 0.15 : 0);
      return { chunk: c, docId, inSameCourse, boosted };
    })
    .filter((x) => x.docId && titleMap.has(x.docId))
    .sort((a, b) => b.boosted - a.boosted)
    .slice(0, limit);

  const hitDocIds = Array.from(new Set(scored.map((s) => s.docId)));
  const noteCountMap = new Map<string, number>();
  const cardCountMap = new Map<string, number>();

  if (hitDocIds.length > 0) {
    const ph = hitDocIds.map(() => "?").join(", ");
    const nRows = sqlite
      .prepare(
        `SELECT document_id AS docId, COALESCE(unit_index, 0) AS unitIdx, COUNT(*) AS cnt
         FROM notes
         WHERE document_id IN (${ph})
         GROUP BY document_id, COALESCE(unit_index, 0)`
      )
      .all(...hitDocIds) as Array<{ docId: string; unitIdx: number; cnt: number }>;
    for (const r of nRows) {
      noteCountMap.set(`${r.docId}:${r.unitIdx}`, r.cnt);
    }

    const cRows = sqlite
      .prepare(
        `SELECT document_id AS docId, unit_index AS unitIdx, COUNT(*) AS cnt
         FROM flashcards
         WHERE document_id IN (${ph})
         GROUP BY document_id, unit_index`
      )
      .all(...hitDocIds) as Array<{ docId: string; unitIdx: number; cnt: number }>;
    for (const r of cRows) {
      cardCountMap.set(`${r.docId}:${r.unitIdx}`, r.cnt);
    }
  }

  return scored.map(({ chunk, docId, inSameCourse }) => ({
    documentId: docId,
    documentTitle: titleMap.get(docId) || "Document",
    inSameCourse,
    unitIndex: chunk.unitIndex,
    unitLabel: chunk.unitLabel,
    heading: chunk.heading,
    snippet:
      chunk.anchorSnippet ||
      extractBestMatchingSnippet(chunk.content, query, 140),
    score: Number(chunk.score.toFixed(4)),
    notesCount: noteCountMap.get(`${docId}:${chunk.unitIndex}`) || 0,
    flashcardsCount: cardCountMap.get(`${docId}:${chunk.unitIndex}`) || 0,
  }));
}
