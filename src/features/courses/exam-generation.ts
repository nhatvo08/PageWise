import { resolveAiTaskRuntime } from "@/features/settings/server";
import { resolveSetting, parseKnowledgeWorkspaceSettings } from "@/features/settings/server";
import { buildLearnerProfilePrompt, getLearnerProfile } from "@/lib/ai/learner-profile";
import {
  buildGenerationCallParams,
  createLanguageModelFromConfig,
  getEffectiveMaxTokens,
} from "@/lib/ai/provider-factory";
import { generateStructuredJson } from "@/lib/ai/structured";
import { normalizeQuizQuestion } from "@/features/quiz/server";
import { ApiError } from "@/shared/api/route-handler";
import { buildCourseGenerationContext } from "./course-context-builder";
import {
  courseExamGeneratedSchema, type CourseExamQuestion, type CourseExamRequestInput,
  type CourseExamResult,
} from "./schemas";
import { getCourseDetail } from "./service";

export async function generateCourseExam(
  courseId: string,
  parsed: CourseExamRequestInput
): Promise<CourseExamResult> {
  const aiTask = resolveAiTaskRuntime("quiz", { courseId, locale: parsed.locale, explicitProviderId: parsed.providerId });
  const providerCfg = aiTask.config;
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
  const ctx = await buildCourseGenerationContext({
    course,
    targetDocIds,
    providerCfg,
    includeWeakSpots: !parsed.unitRange && parsed.focusWeakSpots,
    unitRange: parsed.unitRange,
  });

  const contextBlock = ctx.numberedContext;
  const lang = parsed.locale === "vi" ? "Vietnamese (Tiếng Việt)" : "English";
  const { courseExamStrictGrading, courseExamDefaultMinutes } = parseKnowledgeWorkspaceSettings(
    resolveSetting("knowledgeWorkspaceSettings", { courseId }).value
  );
  const profilePrompt = buildLearnerProfilePrompt(
    getLearnerProfile(),
    parsed.locale
  );
  const fastCfg = aiTask.repairConfig;
  const model = createLanguageModelFromConfig(providerCfg);
  const repairModel = fastCfg ? createLanguageModelFromConfig(fastCfg) : model;
  const callParams = providerCfg.model
    ? buildGenerationCallParams(providerCfg, { temperature: 0.3 })
    : {};

  const { data } = await generateStructuredJson({
    model,
    repairModel,
    providerType: providerCfg.providerType,
    providerConfig: providerCfg,
    schema: courseExamGeneratedSchema,
    expectedType: "object",
    temperature: typeof callParams.temperature === "number" ? callParams.temperature : 0.3,
    maxOutputTokens: getEffectiveMaxTokens(providerCfg, Math.min(8192, 2600 + parsed.count * 320)),
    prompt: `Create a comprehensive, high-craft cross-document practice exam in ${lang} for the course "${course.title}".
Generate exactly ${parsed.count} non-overlapping questions (type: ${parsed.quizType}, Bloom level: ${parsed.bloomLevel}).
Cover multiple source documents when available and test synthesis, comparison, edge cases, and application.
Design this exam to take approximately ${courseExamDefaultMinutes} minutes in total.
Quality rules:
- For MCQ, all 4 options must be plausible and mutually distinct; only one is unambiguously supported by the source context.
- Every question MUST reference an exact docId from the catalog below and a real unitIndex covered in the context.
${courseExamStrictGrading ? "- For every open question, include a strict self-grading rubric in the explanation with mandatory points and specific errors that lose credit." : ""}
${ctx.notebookBlock}
${profilePrompt}
Return ONLY valid JSON matching:
{"title": "...", "questions": [{"type": "mcq" | "open", "question": "...", "options": ["...", "...", "...", "..."], "correctAnswer": "...", "explanation": "...", "bloomLevel": "understand" | "apply" | "case_study" | "adaptive_mix", "sourceDocumentId": "<exact docId from catalog>", "unitIndex": 1, "unitLabel": "Trang 1"}]}

SOURCE CATALOG:
${ctx.docCatalog}

${ctx.tocSummary ? `COURSE TOC:\n${ctx.tocSummary}\n` : ""}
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
        ctx.rawSources.some((s) => s.docId === q.sourceDocumentId && s.unit === q.unitIndex)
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
        sourceVerified: !!resolvedDocId,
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
