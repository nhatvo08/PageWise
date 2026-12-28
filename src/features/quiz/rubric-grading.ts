import { and, eq } from "drizzle-orm";
import { getDb, schema } from "@/db";
import {
  recordLearningEvidence,
  recordMisconception,
  resolveOrSeedUnitConcept,
} from "@/features/concepts/server";
import { ApiError } from "@/shared/api/route-handler";
import { safeJsonParse } from "@/lib/utils";
import type { QuizQuestion, SelfGradeInput } from "./schemas";
import type { QuizQuestionResult } from "./types";

const RUBRIC_STOPWORDS = new Set([
  "the", "and", "for", "with", "that", "this", "from", "into", "about", "which",
  "their", "there", "these", "those", "when", "where", "while", "being", "have",
  "has", "had", "was", "were", "are", "is", "be", "can", "could", "will", "would",
  "should", "may", "might", "also", "such", "than", "then", "them", "they", "only",
  "what", "does", "used", "using", "each", "more", "most", "some", "very",
  "cua", "cac", "nhung", "duoc", "trong", "voi", "cho", "nhu", "khi", "nay", "do",
  "mot", "nhieu", "hoac", "nhung", "vi", "nen", "theo", "tai", "bang", "ve", "den",
  "lam", "co", "khong", "da", "dang", "se", "rat", "cung", "chi", "hon", "nhat", "la",
]);

export function stripVietnameseDiacritics(input: string): string {
  return input
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .replace(/đ/g, "d")
    .replace(/Đ/g, "D");
}

function extractCoreKeywords(text: string): string[] {
  const normalized = stripVietnameseDiacritics(text.toLowerCase())
    .replace(/[^a-z0-9\s]+/g, " ")
    .trim();
  if (!normalized) return [];

  const tokens = normalized.split(/\s+/).filter((tok) => tok.length >= 2);
  const unique: string[] = [];
  const seen = new Set<string>();
  for (const tok of tokens) {
    if (RUBRIC_STOPWORDS.has(tok)) continue;
    if (seen.has(tok)) continue;
    seen.add(tok);
    unique.push(tok);
  }
  return unique.slice(0, 24);
}

export interface RubricEvaluation {
  coverageScore: number;
  suggestedScore: 0 | 0.5 | 1;
  matchedKeywords: string[];
  missedKeywords: string[];
}

/**
 * Deterministic keyword-coverage evaluator for open-ended answers (0 tokens).
 * Supports Vietnamese with or without diacritics and English technical terms.
 */
export function evaluateRubricCoverage(
  userAnswer: string,
  referenceAnswer: string
): RubricEvaluation {
  const refKeywords = extractCoreKeywords(referenceAnswer);
  if (refKeywords.length === 0) {
    const cleanUser = stripVietnameseDiacritics(userAnswer.trim().toLowerCase());
    const cleanRef = stripVietnameseDiacritics(referenceAnswer.trim().toLowerCase());
    const exact = cleanUser.length > 0 && (cleanUser === cleanRef || cleanUser.includes(cleanRef));
    return {
      coverageScore: exact ? 1 : 0,
      suggestedScore: exact ? 1 : 0,
      matchedKeywords: exact ? [cleanRef] : [],
      missedKeywords: exact ? [] : cleanRef ? [cleanRef] : [],
    };
  }

  const userTokenSet = new Set(extractCoreKeywords(userAnswer));
  const userNorm = stripVietnameseDiacritics(userAnswer.toLowerCase());

  const matchedKeywords: string[] = [];
  const missedKeywords: string[] = [];

  for (const kw of refKeywords) {
    if (userTokenSet.has(kw) || (kw.length >= 4 && userNorm.includes(kw))) {
      matchedKeywords.push(kw);
    } else {
      missedKeywords.push(kw);
    }
  }

  const coverageScore =
    Math.round((matchedKeywords.length / refKeywords.length) * 100) / 100;
  const suggestedScore: 0 | 0.5 | 1 =
    coverageScore >= 0.72 ? 1 : coverageScore >= 0.35 ? 0.5 : 0;

  return {
    coverageScore,
    suggestedScore,
    matchedKeywords,
    missedKeywords,
  };
}

export function buildSelfGradePendingResult(
  q: QuizQuestion,
  userAns: string,
  locale: "vi" | "en"
): QuizQuestionResult {
  const rubric = evaluateRubricCoverage(userAns, q.correctAnswer);
  const pct = Math.round(rubric.coverageScore * 100);
  const quotePart = q.sourceQuote
    ? `\n\n> ${q.sourceQuote}`
    : "";

  const feedback =
    locale === "vi"
      ? `Tự chấm theo Rubric (khớp ${pct}% từ khóa cốt lõi). Hãy đối chiếu đáp án mẫu và chọn mức đạt của bạn.${quotePart}`
      : `Rubric self-grade (${pct}% core keyword overlap). Compare with the reference answer and choose your score.${quotePart}`;

  return {
    questionId: q.id,
    isCorrect: false,
    score: 0,
    feedback,
    gradingStatus: "self_grade_pending",
    suggestedScore: rubric.suggestedScore,
    matchedKeywords: rubric.matchedKeywords.slice(0, 10),
    missedKeywords: rubric.missedKeywords.slice(0, 10),
  };
}

/**
 * Applies learner self-grades (0 | 0.5 | 1) for pending open-ended questions,
 * updates the persisted quiz attempt, and logs evidence + misconceptions into Mastery.
 */
export function submitSelfGradeAttempt(input: SelfGradeInput) {
  const db = getDb();
  const quiz = db
    .select()
    .from(schema.quizzes)
    .where(eq(schema.quizzes.id, input.quizId))
    .get();
  if (!quiz) {
    throw new ApiError(404, "Quiz not found");
  }

  const attempt = db
    .select()
    .from(schema.quizAttempts)
    .where(
      and(
        eq(schema.quizAttempts.id, input.attemptId),
        eq(schema.quizAttempts.quizId, quiz.id)
      )
    )
    .get();
  if (!attempt) {
    throw new ApiError(404, "Quiz attempt not found");
  }

  const questions = safeJsonParse<QuizQuestion[]>(quiz.questionsJson, []);
  const answers = safeJsonParse<Record<string, string>>(attempt.answersJson, {});
  const results = safeJsonParse<QuizQuestionResult[]>(attempt.resultsJson, []);

  const newlySelfGraded: QuizQuestionResult[] = [];
  const nextResults: QuizQuestionResult[] = results.map((r) => {
    const manualScore = input.grades[r.questionId];
    if (manualScore === undefined) return r;

    const isCorrect = manualScore >= 0.7;
    const label =
      input.locale === "vi"
        ? manualScore === 1
          ? "Tự đánh giá: Đúng 100%"
          : manualScore === 0.5
            ? "Tự đánh giá: Một phần 50%"
            : "Tự đánh giá: Chưa đạt 0%"
        : manualScore === 1
          ? "Self-graded: Correct (100%)"
          : manualScore === 0.5
            ? "Self-graded: Partial (50%)"
            : "Self-graded: Needs Review (0%)";

    const q = questions.find((item) => item.id === r.questionId);
    const updated: QuizQuestionResult = {
      ...r,
      score: manualScore,
      isCorrect,
      gradingStatus: "graded",
      feedback: q?.explanation ? `${label} — ${q.explanation}` : label,
    };
    newlySelfGraded.push(updated);
    return updated;
  });

  const totalScore =
    Math.round(
      nextResults
        .filter((r) => r.gradingStatus === "graded")
        .reduce((sum, r) => sum + r.score, 0) * 10
    ) / 10;
  const maxScore = nextResults.filter((r) => r.gradingStatus === "graded").length;

  db.update(schema.quizAttempts)
    .set({
      score: totalScore,
      maxScore,
      resultsJson: JSON.stringify(nextResults),
    })
    .where(eq(schema.quizAttempts.id, attempt.id))
    .run();

  // Feed self-graded results directly into Concept Mastery Evidence & Misconception ledger
  try {
    for (const r of newlySelfGraded) {
      const q = questions.find((item) => item.id === r.questionId);
      if (!q || q.sourceVerified === false) continue;
      const conceptId = resolveOrSeedUnitConcept(quiz.documentId, q.unitIndex);
      recordLearningEvidence({
        conceptId,
        documentId: quiz.documentId,
        eventType: "quiz_item",
        assisted: false,
        confidenceLevel: null,
        outcomeScore: Math.max(0, Math.min(1, r.score)),
        metadata: {
          quizId: quiz.id,
          questionId: q.id,
          attemptId: attempt.id,
          selfGraded: true,
        },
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
    // Non-fatal
  }

  return {
    id: attempt.id,
    score: totalScore,
    maxScore,
    answers,
    results: nextResults,
    createdAt: attempt.createdAt,
  };
}
