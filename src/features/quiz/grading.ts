import { resolveAiTaskRuntime, resolveSetting } from "@/features/settings/server";
import {
  recordLearningEvidence,
  recordMisconception,
  resolveOrSeedUnitConcept,
} from "@/features/concepts/server";
import { and, eq } from "drizzle-orm";
import { getDb, schema } from "@/db";
import { createId, safeJsonParse } from "@/lib/utils";
import { createLanguageModelFromConfig } from "@/lib/ai/provider-factory";
import { getChunksForUnit } from "@/lib/ai/retrieval";
import { generateStructuredJson } from "@/lib/ai/structured";
import { buildLearnerProfilePrompt, getLearnerProfile } from "@/lib/ai/learner-profile";
import { ApiError } from "@/shared/api/route-handler";
import { openGradeArraySchema, type GradeQuizInput, type QuizQuestion } from "./schemas";
import { buildGradeOpenQuestionsPrompt } from "./prompts";
import type { QuizQuestionResult } from "./types";
import {
  normalizeAnswer,
  stripOptionLetterPrefix,
  isBareOptionLetter,
  optionLetterIndex,
} from "./answers";
import {
  buildSelfGradePendingResult,
  evaluateRubricCoverage,
} from "./rubric-grading";

interface OpenGradeEntry {
  score: number;
  isCorrect: boolean;
  feedback: string;
}

async function fetchOpenAiGrades(
  documentId: string,
  openQuestions: QuizQuestion[],
  answers: Record<string, string>,
  locale: "vi" | "en"
): Promise<Map<string, OpenGradeEntry>> {
  const openGrades = new Map<string, OpenGradeEntry>();
  if (openQuestions.length === 0) return openGrades;

  const aiTask = resolveAiTaskRuntime("quizGrading", { documentId, locale });
  const providerCfg = aiTask.config;
  if (!providerCfg) return openGrades;

  const fastCfg = aiTask.repairConfig;
  try {
    const model = createLanguageModelFromConfig(providerCfg);
    const repairModel = fastCfg ? createLanguageModelFromConfig(fastCfg) : model;

    // Ground open-ended grading in the actual source unit excerpt
    const sourceExcerptByUnit = new Map<number, string>();
    for (const q of openQuestions) {
      if (q.sourceVerified !== false && !sourceExcerptByUnit.has(q.unitIndex)) {
        const excerpt = getChunksForUnit(documentId, q.unitIndex)
          .slice(0, 2)
          .map((c) => c.content)
          .join("\n")
          .slice(0, 1400);
        sourceExcerptByUnit.set(q.unitIndex, excerpt);
      }
    }

    const gradingItems = openQuestions.map((q) => ({
      id: q.id,
      question: q.question,
      referenceAnswer: q.correctAnswer,
      explanation: q.explanation,
      sourceExcerpt:
        q.sourceVerified === false ? "" : sourceExcerptByUnit.get(q.unitIndex) || "",
      userAnswer: answers[q.id] || "",
    }));
    const profilePrompt = buildLearnerProfilePrompt(getLearnerProfile(), locale);

    const { data: graded } = await generateStructuredJson({
      model,
      repairModel,
      providerConfig: providerCfg,
      schema: openGradeArraySchema,
      expectedType: "array",
      temperature: 0.1,
      maxOutputTokens: 1600,
      prompt: buildGradeOpenQuestionsPrompt({
        locale,
        profilePrompt,
        gradingItems,
      }),
    });

    for (const g of graded) {
      if (!openQuestions.some((q) => q.id === g.id)) continue;
      openGrades.set(g.id, {
        score: Math.max(0, Math.min(1, g.score)),
        isCorrect: g.score >= 0.7 && g.isCorrect,
        feedback: g.feedback,
      });
    }
  } catch (err) {
    console.warn(
      "[PageWise Quiz Open Grading Failed]",
      err instanceof Error ? err.message : err
    );
  }
  return openGrades;
}

function isMcqAnswerCorrect(q: QuizQuestion, userAns: string): boolean {
  const normUser = normalizeAnswer(userAns);
  if (normUser.length === 0) return false;

  const normCorrect = normalizeAnswer(q.correctAnswer);
  const correctIndex =
    q.options?.findIndex((opt) => normalizeAnswer(opt) === normCorrect) ?? -1;
  const userIndex =
    q.options?.findIndex((opt) => normalizeAnswer(opt) === normUser) ?? -1;
  if (userIndex >= 0 && correctIndex >= 0) {
    return userIndex === correctIndex;
  }

  const strippedUser = normalizeAnswer(stripOptionLetterPrefix(userAns));
  const strippedCorrect = normalizeAnswer(stripOptionLetterPrefix(q.correctAnswer));
  if (
    normUser === normCorrect ||
    (strippedUser.length > 0 && strippedUser === strippedCorrect)
  ) {
    return true;
  }

  const userLetter = optionLetterIndex(userAns);
  const userIsBareLetter = isBareOptionLetter(userAns);
  if (
    correctIndex >= 0 &&
    userIsBareLetter &&
    userLetter !== null &&
    userLetter === correctIndex
  ) {
    return true;
  }

  const correctLetter = optionLetterIndex(q.correctAnswer);
  const correctIsBareLetter = isBareOptionLetter(q.correctAnswer);
  const optionCount = q.options?.length || 0;
  return Boolean(
    correctIsBareLetter &&
      correctLetter !== null &&
      correctLetter < optionCount &&
      ((userIsBareLetter && userLetter !== null && userLetter === correctLetter) ||
        userIndex === correctLetter)
  );
}

function gradeMcqQuestion(
  q: QuizQuestion,
  userAns: string,
  locale: "vi" | "en"
): QuizQuestionResult {
  const isCorrect = isMcqAnswerCorrect(q, userAns);
  const score = isCorrect ? 1 : 0;
  const chosenNote =
    !isCorrect && userAns && q.optionExplanations?.[userAns]
      ? `${locale === "vi" ? "Lý do phương án bạn chọn chưa đúng" : "Why your chosen option is incorrect"}: ${q.optionExplanations[userAns]}\n\n`
      : "";

  return {
    questionId: q.id,
    isCorrect,
    score,
    feedback: `${chosenNote}${q.explanation}`,
    gradingStatus: "graded",
  };
}

function gradeOpenQuestion(
  q: QuizQuestion,
  userAns: string,
  openGrades: Map<string, OpenGradeEntry>,
  locale: "vi" | "en",
  preferSelfGrade: boolean
): QuizQuestionResult {
  const aiGrade = openGrades.get(q.id);
  if (aiGrade) {
    return {
      questionId: q.id,
      isCorrect: aiGrade.isCorrect,
      score: aiGrade.score,
      feedback: aiGrade.feedback,
      gradingStatus: "graded",
    };
  }
  if (!userAns) {
    return {
      questionId: q.id,
      isCorrect: false,
      score: 0,
      feedback:
        locale === "vi"
          ? `Câu trả lời bị bỏ trống. Đáp án tham khảo: ${q.correctAnswer}`
          : `No answer provided. Reference: ${q.correctAnswer}`,
      gradingStatus: "graded",
    };
  }
  if (preferSelfGrade) {
    return buildSelfGradePendingResult(q, userAns, locale);
  }
  const rubric = evaluateRubricCoverage(userAns, q.correctAnswer);
  // NEVER mark ungraded open responses as correct — flag clearly for retry or rubric self-grade
  return {
    questionId: q.id,
    isCorrect: false,
    score: 0,
    feedback:
      locale === "vi"
        ? `Không thể chấm câu tự luận bằng AI lúc này (bạn có thể bấm Chấm lại hoặc Tự chấm theo Rubric). Đáp án tham khảo: ${q.correctAnswer}`
        : `AI grading failed for this open-ended question (retry grading or use Rubric Self-Grade). Reference: ${q.correctAnswer}`,
    gradingStatus: "failed",
    suggestedScore: rubric.suggestedScore,
    matchedKeywords: rubric.matchedKeywords.slice(0, 10),
    missedKeywords: rubric.missedKeywords.slice(0, 10),
  };
}

function persistQuizAttempt(
  db: ReturnType<typeof getDb>,
  quizId: string,
  previous: typeof schema.quizAttempts.$inferSelect | undefined,
  answers: Record<string, string>,
  results: QuizQuestionResult[],
  totalScore: number
) {
  const attempt = {
    id: previous?.id ?? createId("qatt"),
    quizId,
    answersJson: JSON.stringify(answers),
    resultsJson: JSON.stringify(results),
    score: Math.round(totalScore * 10) / 10,
    maxScore: results.filter(
      (r) => r.gradingStatus !== "failed" && r.gradingStatus !== "self_grade_pending"
    ).length,
    createdAt: previous?.createdAt ?? Date.now(),
  };

  if (previous) {
    // Do not let a slower retry overwrite an already successful one.
    const updated = db
      .update(schema.quizAttempts)
      .set({
        score: attempt.score,
        maxScore: attempt.maxScore,
        resultsJson: attempt.resultsJson,
      })
      .where(
        and(
          eq(schema.quizAttempts.id, previous.id),
          eq(schema.quizAttempts.resultsJson, previous.resultsJson)
        )
      )
      .run();
    if (!updated.changes) {
      throw new ApiError(409, "Attempt changed. Refresh and retry.");
    }
  } else {
    db.insert(schema.quizAttempts).values(attempt).run();
  }
  return attempt;
}

function recordAttemptConcepts(
  documentId: string,
  quizId: string,
  questions: QuizQuestion[],
  results: QuizQuestionResult[],
  saved: Map<string, QuizQuestionResult>,
  answers: Record<string, string>,
  confidences: GradeQuizInput["confidences"],
  attemptId: string
) {
  // Feed graded results (never technical failures!) into the Concept Evidence Ledger & Misconception log
  try {
    const newlyGraded = results.filter(
      (r) => r.gradingStatus === "graded" && !saved.has(r.questionId)
    );
    for (const r of newlyGraded) {
      const q = questions.find((item) => item.id === r.questionId);
      if (!q || q.sourceVerified === false) continue;
      const conceptId = resolveOrSeedUnitConcept(documentId, q.unitIndex);
      recordLearningEvidence({
        conceptId,
        documentId,
        eventType: "quiz_item",
        assisted: false,
        confidenceLevel: confidences?.[q.id] ?? null,
        outcomeScore: Math.max(0, Math.min(1, r.score)),
        metadata: { quizId, questionId: q.id, attemptId },
      });
      if (!r.isCorrect && conceptId) {
        recordMisconception({
          conceptId,
          documentId,
          patternSummary: q.question.slice(0, 240),
          learnerBelief: (answers[q.id] || "").slice(0, 400),
          correctModel: (q.explanation || q.correctAnswer).slice(0, 500),
          sourceType: "quiz",
          sourceRefId: attemptId,
          severity: r.score <= 0 ? "high" : "medium",
        });
      }
    }
  } catch {
    // Non-fatal: never interrupt quiz grading response
  }
}

export async function gradeQuizAttempt(parsed: GradeQuizInput) {
  const db = getDb();
  const quiz = db
    .select()
    .from(schema.quizzes)
    .where(eq(schema.quizzes.id, parsed.quizId))
    .get();
  if (!quiz) {
    throw new ApiError(404, "Quiz not found");
  }

  const questions = safeJsonParse<QuizQuestion[]>(quiz.questionsJson, []);
  const previous = parsed.retryAttemptId
    ? db
        .select()
        .from(schema.quizAttempts)
        .where(
          and(
            eq(schema.quizAttempts.id, parsed.retryAttemptId),
            eq(schema.quizAttempts.quizId, quiz.id)
          )
        )
        .get()
    : undefined;
  if (parsed.retryAttemptId && !previous) {
    throw new ApiError(404, "Attempt not found");
  }

  const answers = previous
    ? safeJsonParse<Record<string, string>>(previous.answersJson, {})
    : parsed.answers;
  const saved = new Map(
    safeJsonParse<QuizQuestionResult[]>(previous?.resultsJson ?? "[]", [])
      .filter(
        (r) => r.gradingStatus !== "failed" && r.gradingStatus !== "self_grade_pending"
      )
      .map((r) => [r.questionId, r])
  );

  const focusModeEnabled =
    resolveSetting("selfStudyFocusMode", { documentId: quiz.documentId }).value === "true";
  const preferSelfGrade =
    parsed.selfGradeMode === true ||
    focusModeEnabled ||
    quiz.sourceType === "deterministic" ||
    quiz.sourceType === "manual";

  const openQuestions = questions.filter(
    (q) => q.type === "open" && !saved.has(q.id) && answers[q.id]?.trim()
  );
  const openGrades = preferSelfGrade
    ? new Map<string, OpenGradeEntry>()
    : await fetchOpenAiGrades(
        quiz.documentId,
        openQuestions,
        answers,
        parsed.locale
      );

  const results: QuizQuestionResult[] = [];
  let totalScore = 0;
  for (const q of questions) {
    const kept = saved.get(q.id);
    if (kept) {
      results.push(kept);
      totalScore += kept.score;
      continue;
    }
    const userAns = (answers[q.id] || "").trim();
    const result =
      q.type === "mcq"
        ? gradeMcqQuestion(q, userAns, parsed.locale)
        : gradeOpenQuestion(q, userAns, openGrades, parsed.locale, preferSelfGrade);
    totalScore += result.score;
    results.push(result);
  }

  const attempt = persistQuizAttempt(
    db,
    quiz.id,
    previous,
    answers,
    results,
    totalScore
  );

  recordAttemptConcepts(
    quiz.documentId,
    quiz.id,
    questions,
    results,
    saved,
    answers,
    parsed.confidences,
    attempt.id
  );

  return {
    id: attempt.id,
    score: attempt.score,
    maxScore: attempt.maxScore,
    answers,
    results,
    createdAt: attempt.createdAt,
  };
}
