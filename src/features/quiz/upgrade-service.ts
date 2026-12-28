import { eq } from "drizzle-orm";
import { getDb, schema } from "@/db";
import { resolveAiTaskRuntime } from "@/features/settings/server";
import { createLanguageModelFromConfig } from "@/lib/ai/provider-factory";
import { generateStructuredJson } from "@/lib/ai/structured";
import { safeJsonParse } from "@/lib/utils";
import { ApiError } from "@/shared/api/route-handler";
import {
  quizResponseSchema,
  type QuizQuestion,
  type UpgradeQuizInput,
} from "./schemas";

/**
 * Two-way AI Flywheel (Strong AI -> Deterministic Quiz):
 * Preserves the verified source anchors of an offline/manual quiz while using a strong LLM
 * to craft realistic misconception-based distractors, rich option explanations, and 1-2 higher-order transfer questions.
 */
export async function upgradeOfflineQuizWithAi(input: UpgradeQuizInput) {
  const db = getDb();
  const existing = db
    .select()
    .from(schema.quizzes)
    .where(eq(schema.quizzes.id, input.quizId))
    .get();
  if (!existing) {
    throw new ApiError(404, "Quiz not found");
  }

  const aiTask = resolveAiTaskRuntime("quiz", {
    documentId: existing.documentId,
    locale: input.locale,
  });
  const providerCfg = aiTask.config;
  if (!providerCfg) {
    throw new ApiError(
      400,
      input.locale === "vi"
        ? "Chưa cấu hình AI Provider để nâng cấp đề Quiz."
        : "No AI provider configured to upgrade this quiz."
    );
  }

  const originalQuestions = safeJsonParse<QuizQuestion[]>(
    existing.questionsJson,
    []
  );
  if (originalQuestions.length === 0) {
    throw new ApiError(400, "Quiz has no questions to upgrade");
  }

  const model = createLanguageModelFromConfig(providerCfg);
  const repairModel = aiTask.repairConfig
    ? createLanguageModelFromConfig(aiTask.repairConfig)
    : model;

  const langPrompt =
    input.locale === "vi"
      ? `Bạn là chuyên gia thiết kế đề kiểm tra nhận thức sâu (Bloom Apply/Analyze).
Dưới đây là một bộ câu hỏi Quiz được tạo cục bộ từ học liệu đã xác thực của người học.
Nhiệm vụ của bạn:
1. Giữ nguyên trọng tâm kiến thức, unitIndex và unitLabel gốc của từng câu hỏi.
2. Nâng cấp các câu MCQ bằng cách thay phương án nhiễu yếu thành các phương án nhiễu phản ánh hiểu nhầm thực tế của người học, kèm optionExplanations ngắn gọn giải thích vì sao từng phương án sai.
3. Viết thêm tối đa 2 câu hỏi vận dụng/tình huống thực tế (bloomLevel: "apply" hoặc "case_study") dựa trên cùng các khái niệm trên.
Trả về JSON hợp lệ theo schema { title, questions }.`
      : `You are an expert instructional designer specializing in Bloom Apply/Analyze assessments.
Below is an offline/manual quiz built from the learner's verified study materials.
Your task:
1. Preserve the core concepts, unitIndex, and unitLabel of each existing question.
2. Harden MCQ questions by replacing weak distractors with plausible misconception-based distractors, and include concise optionExplanations for each option.
3. Add up to 2 higher-order application or case-study questions (bloomLevel: "apply" or "case_study") grounded in these same concepts.
Return valid JSON matching { title, questions }.`;

  const prompt = `${langPrompt}

EXISTING QUIZ TITLE: ${existing.title}
EXISTING QUESTIONS JSON:
${JSON.stringify(originalQuestions.slice(0, 14), null, 2)}`;

  const { data: upgraded } = await generateStructuredJson({
    model,
    repairModel,
    providerConfig: providerCfg,
    prompt,
    schema: quizResponseSchema,
    expectedType: "object",
    temperature: 0.3,
    maxOutputTokens: 3400,
  });

  const mergedQuestions: QuizQuestion[] = upgraded.questions.map((q, idx) => {
    const base = originalQuestions[idx];
    return {
      id: q.id?.trim() || base?.id || `q-up-${idx + 1}`,
      type: q.type,
      question: q.question,
      options: q.type === "mcq" ? q.options : undefined,
      optionExplanations: q.optionExplanations,
      correctAnswer: q.correctAnswer,
      explanation: q.explanation || base?.explanation || "",
      hint: q.hint || base?.hint,
      sourceQuote: base?.sourceQuote,
      sourceVerified: base ? base.sourceVerified ?? true : true,
      bloomLevel: q.bloomLevel ?? "apply",
      unitIndex: q.unitIndex ?? base?.unitIndex ?? 1,
      unitLabel: q.unitLabel || base?.unitLabel || `Unit ${q.unitIndex ?? 1}`,
    };
  });

  const nextTitle =
    upgraded.title?.trim() ||
    (input.locale === "vi"
      ? `${existing.title} (AI Nâng cấp)`
      : `${existing.title} (AI Upgraded)`);

  db.update(schema.quizzes)
    .set({
      title: nextTitle,
      sourceType: "ai_upgraded",
      questionsJson: JSON.stringify(mergedQuestions),
    })
    .where(eq(schema.quizzes.id, existing.id))
    .run();

  return {
    id: existing.id,
    documentId: existing.documentId,
    title: nextTitle,
    scopeLabel: existing.scopeLabel,
    sourceType: "ai_upgraded" as const,
    questions: mergedQuestions,
    attemptCount: 0,
    latestAttempt: null,
    createdAt: existing.createdAt,
  };
}
