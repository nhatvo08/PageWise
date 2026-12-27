import { getDb } from "@/db";
import { buildStudyPlan } from "./study-plan";
import { getDocumentEmbeddingStats } from "@/lib/ai/retrieval";
import type { QuizDecayConfig, DocumentMasteryReport } from "./mastery-types";
import {
  collectFeynmanAndAnnotations,
  collectFlashcardMastery,
  collectQuizMastery,
  computeQuizDecay,
  createUnitRegistry,
  loadMasteryContext,
  scoreUnitMasteryItems,
} from "./masteryHelpers";

export {
  type MasteryStatus,
  type UnitMasteryItem,
  type StudyPlanStepKind,
  type StudyPlanStep,
  type DocumentMasteryReport,
  type QuizDecayConfig,
} from "./mastery-types";

export function computeQuizDecayFactor(
  attemptCreatedAt: number,
  now: number,
  config?: QuizDecayConfig
): number {
  return computeQuizDecay(attemptCreatedAt, now, config);
}

export function computeDocumentMastery(documentId: string): DocumentMasteryReport {
  const db = getDb();
  const now = Date.now();
  const ctx = loadMasteryContext(db, documentId);
  const { unitMap, ensureUnit } = createUnitRegistry();

  const quizData = collectQuizMastery(db, documentId, now, ctx.tuning, ensureUnit);
  const flashcardData = collectFlashcardMastery(db, documentId, now, ensureUnit);
  const feynmanData = collectFeynmanAndAnnotations(db, documentId, ensureUnit);

  const units = Array.from(unitMap.values()).sort((a, b) => a.unitIndex - b.unitIndex);
  const scoredValues = scoreUnitMasteryItems(
    units,
    quizData.unitQuizWeightedScore,
    quizData.unitQuizMissedCount,
    flashcardData.unitCardScores
  );

  const weakSpots = units
    .filter((u) => u.status === "weak")
    .sort((a, b) => (a.masteryScore ?? 100) - (b.masteryScore ?? 100));

  const testedUnitsCount = scoredValues.length;
  const coveragePercent = Math.min(100, Math.round((testedUnitsCount / ctx.totalUnits) * 100));
  const overallScore =
    scoredValues.length > 0
      ? Math.round(scoredValues.reduce((s, x) => s + x, 0) / scoredValues.length)
      : null;

  const { studyPlan, optionalSteps } = buildStudyPlan(
    units,
    weakSpots[0],
    ctx.currentUnit,
    ctx.totalUnits,
    flashcardData.dueFlashcardsCount,
    ctx.remainingMinutes,
    {
      maxSteps: ctx.tuning.studyPlanMaxSteps,
      minutesPerCard: ctx.tuning.studyPlanMinutesPerCard,
    }
  );

  return {
    documentId,
    overallScore,
    coveragePercent,
    testedUnitsCount,
    totalUnits: ctx.totalUnits,
    currentUnit: ctx.currentUnit,
    dailyGoalMinutes: ctx.dailyGoalMinutes,
    remainingMinutes: ctx.remainingMinutes,
    goalReached: ctx.loggedSeconds >= ctx.dailyGoalMinutes * 60,
    optionalSteps,
    hasChatProvider: ctx.hasChatProvider,
    retentionRate7d: flashcardData.retentionRate7d,
    delayedRetention7d: flashcardData.delayedRetention7d,
    documentFeynmanScore: feynmanData.documentFeynmanScore,
    documentFeynmanVerdict: feynmanData.documentFeynmanVerdict,
    weakSpotCount: weakSpots.length,
    dueFlashcardsCount: flashcardData.dueFlashcardsCount,
    cardLimits: {
      newStudiedToday: flashcardData.dailyStats.newStudiedToday,
      newLimit: flashcardData.dailyStats.newLimit,
      reviewsDoneToday: flashcardData.dailyStats.reviewsDoneToday,
      reviewLimit: flashcardData.dailyStats.reviewLimit,
      waitingNew: flashcardData.dailyStats.waitingNew,
      waitingReview: flashcardData.dailyStats.waitingReview,
    },
    waitingFlashcardsCount:
      flashcardData.dailyStats.rawDueCount - flashcardData.dueFlashcardsCount,
    totalQuizAttempts: quizData.attemptsCount,
    totalFeynmanChecks: feynmanData.totalFeynmanChecks,
    units,
    weakSpots,
    studyPlan,
    embeddings: getDocumentEmbeddingStats(documentId),
  };
}
