import { parseFsrsAdvancedSettings, resolveSetting } from "@/features/settings/server";
import type { CardLimits } from "@/contracts/card-limits";
import { evaluateCardQueueEligibility, getDailyReviewProgress, getFsrsPolicyConfig } from "@/features/flashcards/server";
import { latestGradedResults } from "./quiz-evidence";
import { sql, desc, eq, inArray, sum } from "drizzle-orm";
import { getDb, schema } from "@/db";
import { getTodayKey, safeJsonParse } from "@/lib/utils";
import { buildStudyPlan, dailyMinutes } from "./study-plan";
import {
  getDocumentEmbeddingStats,
  type EmbeddingStats,
} from "@/lib/ai/retrieval";
import { computeCardRetrievability } from "@/lib/learning/fsrs";

export type MasteryStatus = "weak" | "developing" | "strong" | "untested";

interface QuizQuestionLite {
  id: string;
  question: string;
  unitIndex?: number;
  unitLabel?: string;
}

export interface UnitMasteryItem {
  unitIndex: number;
  unitLabel: string;
  fallbackQuizAt?: number;
  quizCorrect: number;
  quizTotal: number;
  flashcardsTotal: number;
  flashcardsReviewed: number;
  flashcardsDue: number;
  flashcardsLapses: number;
  avgFlashcardStability: number | null;
  latestFeynmanScore: number | null;
  feynmanVerdict: string;
  notesCount: number;
  highlightsCount: number;
  masteryScore: number | null;
  status: MasteryStatus;
  missedTopics: string[];
}

export type StudyPlanStepKind =
  | "review_flashcards"
  | "remedial_quiz"
  | "socratic_drill"
  | "feynman_check"
  | "revisit"
  | "continue_reading"
  | "build_quiz";

export interface StudyPlanStep {
  id: string;
  kind: StudyPlanStepKind;
  estimatedMinutes: number;
  unitIndex?: number;
  unitLabel?: string;
  count?: number;
  score?: number | null;
  topicPreview?: string;
}

export interface DocumentMasteryReport {
  documentId: string;
  overallScore: number | null;
  coveragePercent: number;
  testedUnitsCount: number;
  totalUnits: number;
  currentUnit: number;
  dailyGoalMinutes: number;
  remainingMinutes: number;
  goalReached: boolean;
  optionalSteps: StudyPlanStep[];
  hasChatProvider: boolean;
  retentionRate7d: number | null;
  documentFeynmanScore: number | null;
  documentFeynmanVerdict: string;
  weakSpotCount: number;
  dueFlashcardsCount: number;
  cardLimits?: CardLimits;
  waitingFlashcardsCount: number;
  totalQuizAttempts: number;
  totalFeynmanChecks: number;
  units: UnitMasteryItem[];
  weakSpots: UnitMasteryItem[];
  studyPlan: StudyPlanStep[];
  embeddings: EmbeddingStats;
}

const DAY_MS = 86_400_000;

export interface QuizDecayConfig {
  graceDays?: number;
  ratePerDay?: number;
  floor?: number;
}

export function computeQuizDecayFactor(
  attemptCreatedAt: number,
  now: number,
  config?: QuizDecayConfig
): number {
  const graceDays =
    typeof config?.graceDays === "number" && Number.isFinite(config.graceDays)
      ? Math.max(0, config.graceDays)
      : 14;
  const ratePerDay =
    typeof config?.ratePerDay === "number" && Number.isFinite(config.ratePerDay)
      ? Math.max(0, config.ratePerDay)
      : 0.008;
  const floor =
    typeof config?.floor === "number" && Number.isFinite(config.floor)
      ? Math.min(1, Math.max(0.1, config.floor))
      : 0.72;
  const ageDays = Math.max(0, (now - attemptCreatedAt) / DAY_MS);
  if (ageDays <= graceDays) return 1;
  return Math.max(floor, 1 - (ageDays - graceDays) * ratePerDay);
}

export function computeDocumentMastery(
  documentId: string
): DocumentMasteryReport {
  const db = getDb();
  const now = Date.now();

  const doc = db
    .select({
      totalUnits: schema.documents.totalUnits,
      currentUnit: schema.documents.currentUnit,
    })
    .from(schema.documents)
    .where(eq(schema.documents.id, documentId))
    .get();

  const totalUnits = Math.max(1, doc?.totalUnits || 1);
  const currentUnit = Math.min(totalUnits, Math.max(1, doc?.currentUnit || 1));

  const tuning = parseFsrsAdvancedSettings(resolveSetting("fsrsAdvancedSettings").value);
  const goalRow = db
    .select({ value: schema.appSettings.value })
    .from(schema.appSettings)
    .where(eq(schema.appSettings.key, "dailyGoalMinutes"))
    .get();
  const dailyGoalMinutes = dailyMinutes(goalRow?.value);
  const logged = db.select({ seconds: sum(schema.readingLogs.durationSeconds) })
    .from(schema.readingLogs).where(eq(schema.readingLogs.dateKey, getTodayKey())).get();
  const loggedSeconds = Number(logged?.seconds ?? 0);
  const remainingMinutes = Math.ceil(
    Math.max(0, dailyGoalMinutes * 60 - loggedSeconds) / 60
  );
  const hasChatProvider = Boolean(db.select({ id: schema.aiProviders.id }).from(schema.aiProviders).get());

  const unitMap = new Map<number, UnitMasteryItem>();
  const ensureUnit = (
    unitIndex: number,
    unitLabel?: string
  ): UnitMasteryItem => {
    const idx = Math.max(1, unitIndex || 1);
    const existing = unitMap.get(idx);
    if (existing) {
      if ((!existing.unitLabel || existing.unitLabel === `#${idx}`) && unitLabel) {
        existing.unitLabel = unitLabel;
      }
      return existing;
    }
    const created: UnitMasteryItem = {
      unitIndex: idx,
      unitLabel: unitLabel || `#${idx}`,
      quizCorrect: 0,
      quizTotal: 0,
      flashcardsTotal: 0,
      flashcardsReviewed: 0,
      flashcardsDue: 0,
      flashcardsLapses: 0,
      avgFlashcardStability: null,
      latestFeynmanScore: null,
      feynmanVerdict: "",
      notesCount: 0,
      highlightsCount: 0,
      masteryScore: null,
      status: "untested",
      missedTopics: [],
    };
    unitMap.set(idx, created);
    return created;
  };

  // 1. Quizzes & Attempts (scoped with SQL inArray — never scans other documents)
  const docQuizzes = db
    .select()
    .from(schema.quizzes)
    .where(eq(schema.quizzes.documentId, documentId))
    .all();

  const quizQuestionsById = new Map(
    docQuizzes.map((q) => [
      q.id,
      safeJsonParse<QuizQuestionLite[]>(q.questionsJson, []),
    ])
  );
  const quizIdList = docQuizzes.map((q) => q.id);

  const attempts =
    quizIdList.length > 0
      ? db
          .select()
          .from(schema.quizAttempts)
          .where(inArray(schema.quizAttempts.quizId, quizIdList))
          .orderBy(desc(schema.quizAttempts.createdAt), desc(sql`rowid`))
          .all()
      : [];

  const unitQuizWeightedScore = new Map<
    number,
    { weightedSum: number; count: number }
  >();
  const unitQuizMissedCount = new Map<number, number>();

  for (const { quizId, createdAt, result: r, fallback } of latestGradedResults(attempts)) {
    const qs = quizQuestionsById.get(quizId) || [];
    const decay = computeQuizDecayFactor(createdAt, now, {
      graceDays: tuning.quizDecayGraceDays, ratePerDay: tuning.quizDecayRatePerDay, floor: tuning.quizDecayFloor,
    });
    const q = qs.find((x) => x.id === r.questionId);
    if (!q || !q.unitIndex) continue;
    const item = ensureUnit(q.unitIndex, q.unitLabel);
    if (fallback) item.fallbackQuizAt = Math.min(item.fallbackQuizAt ?? createdAt, createdAt);
    const rawScore = r.score ?? (r.isCorrect ? 1 : 0);
    item.quizTotal += 1;
    item.quizCorrect += rawScore;

    const acc = unitQuizWeightedScore.get(item.unitIndex) || {
      weightedSum: 0,
      count: 0,
    };
    acc.weightedSum += rawScore * 100 * decay;
    acc.count += 1;
    unitQuizWeightedScore.set(item.unitIndex, acc);

    if (!r.isCorrect && item.missedTopics.length < 4) {
      item.missedTopics.push(q.question.slice(0, 120));
    }
    if (!r.isCorrect) {
      unitQuizMissedCount.set(
        item.unitIndex,
        (unitQuizMissedCount.get(item.unitIndex) || 0) + 1
      );
    }
  }

  // 2. Flashcards & FSRS Reviews (retrievability + stability + recent lapses)
  const cards = db
    .select()
    .from(schema.flashcards)
    .where(eq(schema.flashcards.documentId, documentId))
    .all();

  const recentCutoff30d = now - 30 * DAY_MS;
  const recentCutoff7d = now - 7 * DAY_MS;
  const recentReviews = db
    .select()
    .from(schema.flashcardReviews)
    .where(eq(schema.flashcardReviews.documentId, documentId))
    .orderBy(desc(schema.flashcardReviews.reviewedAt))
    .all();

  const reviews30d = recentReviews.filter((r) => r.reviewedAt >= recentCutoff30d);
  const reviews7d = recentReviews.filter((r) => r.reviewedAt >= recentCutoff7d);
  const retentionRate7d =
    reviews7d.length > 0
      ? Math.round(
          (reviews7d.filter((r) => r.rating !== "again").length /
            reviews7d.length) *
            100
        )
      : null;

  const recentAgainByCard = new Map<string, number>();
  for (const r of reviews30d) {
    if (r.rating === "again") {
      recentAgainByCard.set(
        r.flashcardId,
        (recentAgainByCard.get(r.flashcardId) || 0) + 1
      );
    }
  }

  const { eligibleIds, dailyStats } = evaluateCardQueueEligibility(
    cards, getFsrsPolicyConfig(), getDailyReviewProgress({ nowMs: now }), { nowMs: now }
  );
  const dueFlashcardsCount = eligibleIds.size;
  const unitCardScores = new Map<
    number,
    { scores: number[]; stabilities: number[]; activeStrugglingCount: number }
  >();

  for (const c of cards) {
    const item = ensureUnit(c.unitIndex, c.unitLabel);
    item.flashcardsTotal += 1;
    const isDue = eligibleIds.has(c.id);
    if (isDue) {
      item.flashcardsDue += 1;
    }
    item.flashcardsLapses += c.lapses;

    const recentAgain = recentAgainByCard.get(c.id) || 0;
    const isTested = c.reps > 0 || c.lapses > 0;
    const isActivelyStruggling =
      recentAgain >= 1 ||
      (c.lapses >= 2 && c.stability < 14) ||
      (c.reps === 0 && c.lapses >= 2);

    if (isActivelyStruggling && item.missedTopics.length < 4) {
      item.missedTopics.push(c.front.slice(0, 120));
    }

    if (isTested) {
      item.flashcardsReviewed += 1;
      const bucket = unitCardScores.get(item.unitIndex) || {
        scores: [],
        stabilities: [],
        activeStrugglingCount: 0,
      };
      if (isActivelyStruggling) {
        bucket.activeStrugglingCount += 1;
      }

      if (c.reps > 0) {
        const r = computeCardRetrievability(c, now) ?? 0.5;
        const stabilityFactor = Math.min(1, (c.stability || 0) / 14);
        const rawCardScore =
          r * 70 +
          stabilityFactor * 30 -
          Math.min(35, recentAgain * 15) -
          (isDue ? 8 : 0);
        bucket.scores.push(Math.max(10, Math.min(100, rawCardScore)));
        bucket.stabilities.push(c.stability || 0);
      } else {
        // Unreviewed card with pre-existing lapses (e.g. imported/migrated)
        const lapseScore = Math.max(15, 55 - c.lapses * 15);
        bucket.scores.push(lapseScore);
      }
      unitCardScores.set(item.unitIndex, bucket);
    }
  }

  // 3. Feynman Check history (separate whole-document checks from Unit 1!)
  const feynmanRows = db
    .select()
    .from(schema.feynmanChecks)
    .where(eq(schema.feynmanChecks.documentId, documentId))
    .orderBy(desc(schema.feynmanChecks.createdAt))
    .all();

  let documentFeynmanScore: number | null = null;
  let documentFeynmanVerdict = "";

  for (const f of feynmanRows) {
    if (f.unitIndex === null || f.unitIndex <= 0) {
      if (documentFeynmanScore === null) {
        documentFeynmanScore = f.score;
        documentFeynmanVerdict = f.verdict || "";
      }
      continue;
    }
    const item = ensureUnit(f.unitIndex, f.unitLabel || undefined);
    if (item.latestFeynmanScore === null) {
      item.latestFeynmanScore = f.score;
      item.feynmanVerdict = f.verdict || "";
    }
  }

  // 4. Notes & Highlights density
  const noteRows = db
    .select({
      unitIndex: schema.notes.unitIndex,
      unitLabel: schema.notes.unitLabel,
    })
    .from(schema.notes)
    .where(eq(schema.notes.documentId, documentId))
    .all();
  for (const n of noteRows) {
    if (n.unitIndex && n.unitIndex > 0) {
      const item = ensureUnit(n.unitIndex, n.unitLabel || undefined);
      item.notesCount += 1;
    }
  }

  const hlRows = db
    .select({
      unitIndex: schema.highlights.unitIndex,
      unitLabel: schema.highlights.unitLabel,
    })
    .from(schema.highlights)
    .where(eq(schema.highlights.documentId, documentId))
    .all();
  for (const h of hlRows) {
    if (h.unitIndex > 0) {
      const item = ensureUnit(h.unitIndex, h.unitLabel || undefined);
      item.highlightsCount += 1;
    }
  }

  // 5. Compute composite mastery score per unit
  const units = Array.from(unitMap.values()).sort(
    (a, b) => a.unitIndex - b.unitIndex
  );

  const scoredValues: number[] = [];
  for (const u of units) {
    const signals: Array<{ score: number; weight: number }> = [];

    if (u.quizTotal > 0) {
      const qAcc = unitQuizWeightedScore.get(u.unitIndex);
      const qScore = qAcc
        ? Math.round(qAcc.weightedSum / qAcc.count)
        : Math.round((u.quizCorrect / u.quizTotal) * 100);
      signals.push({ score: qScore, weight: 0.45 });
    }
    if (u.latestFeynmanScore !== null) {
      signals.push({ score: u.latestFeynmanScore, weight: 0.35 });
    }

    const cardBucket = unitCardScores.get(u.unitIndex);
    if (cardBucket && cardBucket.scores.length > 0) {
      const avgCard =
        cardBucket.scores.reduce((s, x) => s + x, 0) / cardBucket.scores.length;
      if (cardBucket.stabilities.length > 0) {
        u.avgFlashcardStability = Number(
          (
            cardBucket.stabilities.reduce((s, x) => s + x, 0) /
            cardBucket.stabilities.length
          ).toFixed(1)
        );
      }
      signals.push({ score: Math.round(avgCard), weight: 0.25 });
    }

    if (signals.length > 0) {
      const totalWeight = signals.reduce((s, x) => s + x.weight, 0);
      const weighted =
        signals.reduce((s, x) => s + x.score * x.weight, 0) / totalWeight;
      u.masteryScore = Math.round(weighted);
      scoredValues.push(u.masteryScore);

      const quizHasMissed = (unitQuizMissedCount.get(u.unitIndex) || 0) > 0;
      const hasQuizWeakness =
        u.quizTotal > 0 &&
        quizHasMissed &&
        u.quizCorrect / u.quizTotal < 0.7;
      const hasActiveLapseWeakness =
        (cardBucket?.activeStrugglingCount || 0) > 0;
      const hasFeynmanWeakness =
        u.latestFeynmanScore !== null && u.latestFeynmanScore < 68;

      if (
        u.masteryScore < 65 ||
        hasQuizWeakness ||
        hasActiveLapseWeakness ||
        hasFeynmanWeakness
      ) {
        u.status = "weak";
      } else if (u.masteryScore < 82 || quizHasMissed || (u.quizTotal === 1 && signals.length === 1)) {
        u.status = "developing";
      } else {
        u.status = "strong";
      }
    } else {
      u.masteryScore = null;
      u.status = "untested";
    }
  }

  const weakSpots = units
    .filter((u) => u.status === "weak")
    .sort((a, b) => (a.masteryScore ?? 100) - (b.masteryScore ?? 100));

  const testedUnitsCount = scoredValues.length;
  const coveragePercent = Math.min(
    100,
    Math.round((testedUnitsCount / totalUnits) * 100)
  );

  const overallScore =
    scoredValues.length > 0
      ? Math.round(
          scoredValues.reduce((s, x) => s + x, 0) / scoredValues.length
        )
      : null;

  const { studyPlan, optionalSteps } = buildStudyPlan(
    units, weakSpots[0], currentUnit, totalUnits, dueFlashcardsCount, remainingMinutes,
    { maxSteps: tuning.studyPlanMaxSteps, minutesPerCard: tuning.studyPlanMinutesPerCard }
  );

  return {
    documentId,
    overallScore,
    coveragePercent,
    testedUnitsCount,
    totalUnits,
    currentUnit,
    dailyGoalMinutes,
    remainingMinutes,
    goalReached: Number(logged?.seconds ?? 0) >= dailyGoalMinutes * 60,
    optionalSteps,
    hasChatProvider,
    retentionRate7d,
    documentFeynmanScore,
    documentFeynmanVerdict,
    weakSpotCount: weakSpots.length,
    dueFlashcardsCount,
    cardLimits: {
      newStudiedToday: dailyStats.newStudiedToday, newLimit: dailyStats.newLimit,
      reviewsDoneToday: dailyStats.reviewsDoneToday, reviewLimit: dailyStats.reviewLimit,
      waitingNew: dailyStats.waitingNew, waitingReview: dailyStats.waitingReview,
    },
    waitingFlashcardsCount: dailyStats.rawDueCount - dueFlashcardsCount,
    totalQuizAttempts: attempts.length,
    totalFeynmanChecks: feynmanRows.length,
    units,
    weakSpots,
    studyPlan,
    embeddings: getDocumentEmbeddingStats(documentId),
  };
}
