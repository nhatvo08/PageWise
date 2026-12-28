import { resolveAiTaskRuntime } from "@/features/settings/server";
import { sql, desc, eq, inArray } from "drizzle-orm";
import { getDb, schema } from "@/db";
import { createId, safeJsonParse } from "@/lib/utils";
import { createLanguageModelFromConfig } from "@/lib/ai/provider-factory";
import { generateStructuredJson } from "@/lib/ai/structured";
import {
  buildLearnerProfilePrompt,
  getLearnerProfile,
} from "@/lib/ai/learner-profile";
import { ApiError } from "@/shared/api/route-handler";
import {
  quizResponseSchema,
  type GenerateQuizInput,
  type QuizQuestion,
} from "./schemas";
import { buildGenerateQuizPrompt } from "./prompts";
import type { QuizQuestionResult } from "./types";
import {
  buildQuizScopeLabel,
  mapQuizGenerationError,
  normalizeGeneratedQuestions,
  resolveQuizContext,
  type QuizScope,
} from "./serviceHelpers";

export function listQuizzes(documentId: string) {
  const db = getDb();
  const rows = db
    .select()
    .from(schema.quizzes)
    .where(eq(schema.quizzes.documentId, documentId))
    .orderBy(desc(schema.quizzes.createdAt))
    .all();

  const quizIds = rows.map((q) => q.id);
  const attempts =
    quizIds.length > 0
      ? db
          .select()
          .from(schema.quizAttempts)
          .where(inArray(schema.quizAttempts.quizId, quizIds))
          .orderBy(desc(schema.quizAttempts.createdAt), desc(sql`rowid`))
          .all()
      : [];

  const latestAttemptByQuiz = new Map<
    string,
    typeof schema.quizAttempts.$inferSelect
  >();
  const attemptCountByQuiz = new Map<string, number>();
  for (const a of attempts) {
    attemptCountByQuiz.set(
      a.quizId,
      (attemptCountByQuiz.get(a.quizId) || 0) + 1
    );
    if (!latestAttemptByQuiz.has(a.quizId)) {
      latestAttemptByQuiz.set(a.quizId, a);
    }
  }

  return rows.map((q) => {
    const last = latestAttemptByQuiz.get(q.id);
    const results = safeJsonParse<QuizQuestionResult[]>(last?.resultsJson ?? "[]", []);
    return {
      id: q.id,
      documentId: q.documentId,
      title: q.title,
      scopeLabel: q.scopeLabel,
      sourceType: (q.sourceType || "ai") as "ai" | "deterministic" | "manual" | "ai_upgraded",
      questions: safeJsonParse<QuizQuestion[]>(q.questionsJson, []),
      attemptCount: attemptCountByQuiz.get(q.id) || 0,
      latestAttempt: last
        ? {
            id: last.id,
            score: last.score,
            maxScore: results.filter(
              (r) => r.gradingStatus !== "failed" && r.gradingStatus !== "self_grade_pending"
            ).length,
            answers: safeJsonParse<Record<string, string>>(
              last.answersJson,
              {}
            ),
            results,
            createdAt: last.createdAt,
          }
        : null,
      createdAt: q.createdAt,
    };
  });
}

export async function generateQuiz(parsed: GenerateQuizInput) {
  const aiTask = resolveAiTaskRuntime("quiz", {
    documentId: parsed.documentId,
    locale: parsed.locale,
  });
  const providerCfg = aiTask.config;
  if (!providerCfg) {
    throw new ApiError(
      400,
      parsed.locale === "vi"
        ? "Chưa cấu hình AI. Hãy thêm nhà cung cấp trong Cài đặt."
        : "No AI provider configured. Add one in Settings."
    );
  }

  const db = getDb();
  const doc = db
    .select()
    .from(schema.documents)
    .where(eq(schema.documents.id, parsed.documentId))
    .get();
  if (!doc) {
    throw new ApiError(404, "Document not found");
  }

  const resolvedScope: QuizScope =
    parsed.scope || (parsed.wholeBook ? "book" : "unit");
  const fastCfg = aiTask.repairConfig;
  const model = createLanguageModelFromConfig(providerCfg);
  const fastModel = fastCfg ? createLanguageModelFromConfig(fastCfg) : model;

  const { contextText, mistakesBrief, videoRange, sourceUnits } =
    await resolveQuizContext(db, doc, parsed, resolvedScope, model);

  const profilePrompt = buildLearnerProfilePrompt(
    getLearnerProfile(),
    parsed.locale
  );
  const prompt = buildGenerateQuizPrompt({
    videoRange,
    count: parsed.count,
    locale: parsed.locale,
    docTitle: doc.title,
    quizType: parsed.quizType,
    bloomLevel: parsed.bloomLevel,
    profilePrompt,
    mistakesBrief,
    contextText,
  });

  const { data: parsedQuiz } = await generateStructuredJson({
    model,
    repairModel: fastModel,
    providerConfig: providerCfg,
    prompt,
    schema: quizResponseSchema,
    expectedType: "object",
    temperature: 0.35,
    maxOutputTokens: 3400,
  }).catch((error: unknown) => mapQuizGenerationError(error, parsed.locale));

  // Normalize first (resolving letter answers/options), then enforce the
  // requested count and, when possible, the requested question type.
  const questions = normalizeGeneratedQuestions(
    parsedQuiz.questions,
    doc.id,
    sourceUnits,
    parsed,
    resolvedScope,
    videoRange
  );
  const scopeLabel = buildQuizScopeLabel(parsed, resolvedScope, videoRange);

  const quizId = createId("quiz");
  const now = Date.now();
  const record = {
    id: quizId,
    documentId: doc.id,
    title: parsedQuiz.title || `Quiz: ${scopeLabel}`,
    scopeLabel,
    sourceType: "ai" as const,
    questionsJson: JSON.stringify(questions),
    createdAt: now,
  };

  db.insert(schema.quizzes).values(record).run();

  return {
    id: quizId,
    documentId: doc.id,
    title: record.title,
    scopeLabel,
    sourceType: "ai" as const,
    questions,
    attemptCount: 0,
    latestAttempt: null,
    createdAt: now,
  };
}
