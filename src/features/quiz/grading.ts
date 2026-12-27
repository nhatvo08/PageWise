import { resolveAiTaskRuntime } from "@/features/settings/server";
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
import { normalizeAnswer, stripOptionLetterPrefix, isBareOptionLetter, optionLetterIndex } from "./answers";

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
    ? db.select().from(schema.quizAttempts).where(and(
        eq(schema.quizAttempts.id, parsed.retryAttemptId),
        eq(schema.quizAttempts.quizId, quiz.id)
      )).get()
    : undefined;
  if (parsed.retryAttemptId && !previous) throw new ApiError(404, "Attempt not found");
  const answers = previous
    ? safeJsonParse<Record<string, string>>(previous.answersJson, {})
    : parsed.answers;
  const saved = new Map(
    safeJsonParse<QuizQuestionResult[]>(previous?.resultsJson ?? "[]", [])
      .filter(r => r.gradingStatus !== "failed")
      .map(r => [r.questionId, r])
  );
  const results: QuizQuestionResult[] = [];
  const openQuestions = questions.filter(q =>
    q.type === "open" && !saved.has(q.id) && answers[q.id]?.trim()
  );
  const openGrades = new Map<
    string,
    { score: number; isCorrect: boolean; feedback: string }
  >();

  if (openQuestions.length > 0) {
    const aiTask = resolveAiTaskRuntime("quizGrading", { documentId: quiz.documentId, locale: parsed.locale });
    const providerCfg = aiTask.config;
    const fastCfg = aiTask.repairConfig;
    if (providerCfg) {
      try {
        const model = createLanguageModelFromConfig(providerCfg);
        const repairModel = fastCfg
          ? createLanguageModelFromConfig(fastCfg)
          : model;

        // Ground open-ended grading in the actual source unit excerpt
        const sourceExcerptByUnit = new Map<number, string>();
        for (const q of openQuestions) {
          if (q.sourceVerified !== false && !sourceExcerptByUnit.has(q.unitIndex)) {
            const excerpt = getChunksForUnit(quiz.documentId, q.unitIndex)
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
          sourceExcerpt: q.sourceVerified === false ? "" : sourceExcerptByUnit.get(q.unitIndex) || "",
          userAnswer: answers[q.id] || "",
        }));
        const profilePrompt = buildLearnerProfilePrompt(
          getLearnerProfile(),
          parsed.locale
        );

        const { data: graded } = await generateStructuredJson({
          model,
          repairModel,
          providerConfig: providerCfg,
          schema: openGradeArraySchema,
          expectedType: "array",
          temperature: 0.1,
          maxOutputTokens: 1600,
          prompt: buildGradeOpenQuestionsPrompt({
            locale: parsed.locale,
            profilePrompt,
            gradingItems,
          }),
        });

        for (const g of graded) {
          if (!openQuestions.some(q => q.id === g.id)) continue;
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
    }
  }

  let totalScore = 0;
  for (const q of questions) {
    const kept = saved.get(q.id);
    if (kept) {
      results.push(kept);
      totalScore += kept.score;
      continue;
    }
    const userAns = (answers[q.id] || "").trim();
    if (q.type === "mcq") {
      const normUser = normalizeAnswer(userAns);
      const normCorrect = normalizeAnswer(q.correctAnswer);
      const correctIndex =
        q.options?.findIndex(
          (opt) => normalizeAnswer(opt) === normCorrect
        ) ?? -1;
      const userIndex =
        q.options?.findIndex((opt) => normalizeAnswer(opt) === normUser) ?? -1;
      const userLetter = optionLetterIndex(userAns);
      const correctLetter = optionLetterIndex(q.correctAnswer);
      const correctIsBareLetter = isBareOptionLetter(q.correctAnswer);
      const userIsBareLetter = isBareOptionLetter(userAns);
      const optionCount = q.options?.length || 0;
      let isCorrect = false;
      if (normUser.length > 0) {
        if (userIndex >= 0 && correctIndex >= 0) {
          isCorrect = userIndex === correctIndex;
        } else {
          const strippedUser = normalizeAnswer(
            stripOptionLetterPrefix(userAns)
          );
          const strippedCorrect = normalizeAnswer(
            stripOptionLetterPrefix(q.correctAnswer)
          );
          isCorrect = Boolean(
            normUser === normCorrect ||
              (strippedUser.length > 0 && strippedUser === strippedCorrect) ||
              (correctIndex >= 0 &&
                userIsBareLetter &&
                userLetter !== null &&
                userLetter === correctIndex) ||
              (correctIsBareLetter &&
                correctLetter !== null &&
                correctLetter < optionCount &&
                ((userIsBareLetter &&
                  userLetter !== null &&
                  userLetter === correctLetter) ||
                  userIndex === correctLetter))
          );
        }
      }
      const score = isCorrect ? 1 : 0;
      totalScore += score;

      // Include specific distractor diagnosis if available for the chosen wrong option
      const chosenNote =
        !isCorrect && userAns && q.optionExplanations?.[userAns]
          ? `${parsed.locale === "vi" ? "Lý do phương án bạn chọn chưa đúng" : "Why your chosen option is incorrect"}: ${q.optionExplanations[userAns]}\n\n`
          : "";

      results.push({
        questionId: q.id,
        isCorrect,
        score,
        feedback: `${chosenNote}${q.explanation}`,
        gradingStatus: "graded",
      });
    } else {
      const aiGrade = openGrades.get(q.id);
      if (aiGrade) {
        totalScore += aiGrade.score;
        results.push({
          questionId: q.id,
          isCorrect: aiGrade.isCorrect,
          score: aiGrade.score,
          feedback: aiGrade.feedback,
          gradingStatus: "graded",
        });
      } else if (!userAns) {
        results.push({
          questionId: q.id,
          isCorrect: false,
          score: 0,
          feedback:
            parsed.locale === "vi"
              ? `Câu trả lời bị bỏ trống. Đáp án tham khảo: ${q.correctAnswer}`
              : `No answer provided. Reference: ${q.correctAnswer}`,
          gradingStatus: "graded",
        });
      } else {
        // NEVER mark ungraded open responses as correct — flag clearly for retry
        results.push({
          questionId: q.id,
          isCorrect: false,
          score: 0,
          feedback:
            parsed.locale === "vi"
              ? `Không thể chấm câu tự luận bằng AI lúc này (vui lòng kiểm tra AI Provider và bấm Chấm lại). Đáp án tham khảo: ${q.correctAnswer}`
              : `AI grading failed for this open-ended question (check your AI Provider and retry grading). Reference: ${q.correctAnswer}`,
          gradingStatus: "failed",
        });
      }
    }
  }

  const attempt = {
    id: previous?.id ?? createId("qatt"),
    quizId: quiz.id,
    answersJson: JSON.stringify(answers),
    resultsJson: JSON.stringify(results),
    score: Math.round(totalScore * 10) / 10,
    maxScore: results.filter(r => r.gradingStatus !== "failed").length,
    createdAt: previous?.createdAt ?? Date.now(),
  };

  if (previous) {
    // Do not let a slower retry overwrite an already successful one.
    const updated = db.update(schema.quizAttempts).set({
      score: attempt.score, maxScore: attempt.maxScore, resultsJson: attempt.resultsJson,
    }).where(and(
      eq(schema.quizAttempts.id, previous.id),
      eq(schema.quizAttempts.resultsJson, previous.resultsJson)
    )).run();
    if (!updated.changes) throw new ApiError(409, "Attempt changed. Refresh and retry.");
  } else {
    db.insert(schema.quizAttempts).values(attempt).run();
  }

  // Feed graded results (never technical failures!) into the Concept Evidence Ledger & Misconception log
  try {
    const newlyGraded = results.filter(
      (r) => r.gradingStatus === "graded" && !saved.has(r.questionId)
    );
    for (const r of newlyGraded) {
      const q = questions.find((item) => item.id === r.questionId);
      if (!q || q.sourceVerified === false) continue;
      const conceptId = resolveOrSeedUnitConcept(quiz.documentId, q.unitIndex);
      recordLearningEvidence({
        conceptId,
        documentId: quiz.documentId,
        eventType: "quiz_item",
        assisted: false,
        confidenceLevel: parsed.confidences?.[q.id] ?? null,
        outcomeScore: Math.max(0, Math.min(1, r.score)),
        metadata: { quizId: quiz.id, questionId: q.id, attemptId: attempt.id },
      });
      if (!r.isCorrect && conceptId) {
        recordMisconception({
          conceptId,
          documentId: quiz.documentId,
          patternSummary: q.question.slice(0, 240),
          learnerBelief: (answers[q.id] || "").slice(0, 400),
          correctModel: (q.explanation || q.correctAnswer).slice(0, 500),
          sourceType: "quiz",
          sourceRefId: attempt.id,
          severity: r.score <= 0 ? "high" : "medium",
        });
      }
    }
  } catch {
    // Non-fatal: never interrupt quiz grading response
  }

  return {
    id: attempt.id,
    score: attempt.score,
    maxScore: attempt.maxScore,
    answers,
    results,
    createdAt: attempt.createdAt,
  };
}
