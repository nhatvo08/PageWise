import { resolveAiTaskRuntime } from "@/features/settings/server";
import { resolveSetting, parseKnowledgeWorkspaceSettings } from "@/features/settings/server";
import { buildLearnerProfilePrompt, getLearnerProfile } from "@/lib/ai/learner-profile";
import {
  createLanguageModelFromConfig, getEffectiveMaxTokens,
} from "@/lib/ai/provider-factory";
import { getChunksForUnit, getStratifiedDocumentChunks, truncateByBudget } from "@/lib/ai/retrieval";
import { generateStructuredJson } from "@/lib/ai/structured";
import { normalizeQuizQuestion } from "@/features/quiz/server";
import { ApiError } from "@/shared/api/route-handler";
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
  const contextParts: string[] = [];
  const sources: { docId: string; unit: number; start: number }[] = [];
  let offset = 0;
  function append(docId: string, unit: number, text: string) {
    sources.push({ docId, unit, start: offset + text.indexOf("\n") + 1 });
    contextParts.push(text);
    offset += text.length + 2;
  }

  if (!parsed.unitRange && parsed.focusWeakSpots && course.mastery.weakSpots.length > 0) {
    for (const ws of course.mastery.weakSpots
      .filter((w) => targetDocIds.includes(w.documentId))
      .slice(0, 5)) {
      const chunks = getChunksForUnit(ws.documentId, ws.unitIndex).slice(0, 2);
      for (const c of chunks) {
        append(ws.documentId, c.unitIndex,
          `[WEAK SPOT | docId=${ws.documentId} | "${ws.documentTitle}" | unitIndex=${c.unitIndex} | ${c.unitLabel}]\n${c.content}`
        );
      }
    }
  }

  const perDocSample = Math.max(1, Math.ceil(8 / targetDocIds.length));
  for (const docId of targetDocIds) {
    const title = docTitleMap.get(docId) || "Document";
    const [start,end]=parsed.unitRange||[1,1];
    const sampleSize=Math.min(8,Math.max(1,end-start+1));
    const sampled=parsed.unitRange?Array.from({length:sampleSize},(_,i)=>getChunksForUnit(docId,start+Math.floor(i*(end-start)/Math.max(1,sampleSize-1))).slice(0,2)).flat():getStratifiedDocumentChunks(docId,perDocSample);
    for (const c of sampled) {
      append(docId, c.unitIndex,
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
  const fastCfg = aiTask.repairConfig;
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
        sources.some(s => s.docId === q.sourceDocumentId && s.unit === q.unitIndex && s.start < contextBlock.length)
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
