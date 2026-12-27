import { and, eq } from "drizzle-orm";
import { getDb, schema } from "@/db";
import { createId, getTodayKey } from "@/lib/utils";
import { computeCalibrationMetrics, ratingToOutcomeScore } from "@/lib/learning/calibration";
import {
  gradeTransferProbe,
  recordLearningEvidence,
  resolveOrSeedUnitConcept,
  updateMisconceptionStatus,
} from "@/features/concepts/server";
import { updateOrReviewFlashcard } from "@/features/flashcards/server";
import { ApiError } from "@/shared/api/route-handler";
import {
  submitStudyStepSchema,
  type StudySessionReceipt,
  type StudySessionState,
  type StudySessionStepRecord,
  type SubmitStudyStepInput,
} from "./schemas";

const DAY_MS = 86_400_000;

function logActiveTimeToReadingLogs(
  documentId: string,
  deltaSeconds: number,
  nowMs: number
) {
  const safeDelta = Math.min(3600, Math.max(0, Math.trunc(deltaSeconds)));
  if (!safeDelta || !documentId) return;
  const db = getDb();
  const dateKey = getTodayKey();
  const existing = db
    .select()
    .from(schema.readingLogs)
    .where(
      and(
        eq(schema.readingLogs.dateKey, dateKey),
        eq(schema.readingLogs.documentId, documentId)
      )
    )
    .get();
  if (existing) {
    db.update(schema.readingLogs)
      .set({
        durationSeconds: existing.durationSeconds + safeDelta,
        updatedAt: nowMs,
      })
      .where(eq(schema.readingLogs.id, existing.id))
      .run();
  } else {
    db.insert(schema.readingLogs)
      .values({
        id: createId("rlog"),
        dateKey,
        documentId,
        durationSeconds: safeDelta,
        unitsRead: 0,
        updatedAt: nowMs,
      })
      .run();
  }
}

export function buildSessionReceipt(
  state: StudySessionState,
  completedSteps: StudySessionStepRecord[],
  activeSeconds: number,
  nowMs: number
): StudySessionReceipt {
  const calSamples = completedSteps
    .filter((s) => s.confidenceLevel !== null)
    .map((s) => ({
      confidenceLevel: s.confidenceLevel!,
      outcomeScore: s.outcomeScore,
    }));
  const cal = computeCalibrationMetrics(calSamples);
  const avgOutcomeScore =
    completedSteps.length > 0
      ? Math.round(
          (completedSteps.reduce((sum, s) => sum + s.outcomeScore, 0) /
            completedSteps.length) *
            100
        ) / 100
      : null;

  return {
    completedCount: completedSteps.length,
    totalPlanned: state.items.length,
    deferredCount: state.deferredCount,
    activeSeconds,
    verifiedPromotedCount: completedSteps.filter(
      (s) => s.promotedToTier === "verified"
    ).length,
    cramReadyPromotedCount: completedSteps.filter(
      (s) => s.promotedToTier === "cram_ready"
    ).length,
    misconceptionsResolvedCount: completedSteps.filter(
      (s) => s.resolvedMisconception
    ).length,
    leechesRepairedCount: completedSteps.filter((s) => s.repairedLeech).length,
    sessionKappa: cal.kappa,
    avgOutcomeScore,
    nextRecommendedReviewAt: nowMs + DAY_MS,
  };
}

export async function executeStudySessionUpdate(
  state: StudySessionState,
  raw: SubmitStudyStepInput,
  reloadById: (id: string) => StudySessionState,
  nowMs = Date.now()
): Promise<StudySessionState> {
  const parsed = submitStudyStepSchema.parse(raw);
  const db = getDb();
  const sessionId = state.id;

  if (parsed.action === "abandon") {
    db.update(schema.studySessions)
      .set({ status: "abandoned", completedAt: nowMs })
      .where(eq(schema.studySessions.id, sessionId))
      .run();
    return reloadById(sessionId);
  }

  if (parsed.action === "finish") {
    const nextActive = state.activeSeconds + parsed.activeDeltaSeconds;
    const receipt = buildSessionReceipt(
      state,
      state.completedSteps,
      nextActive,
      nowMs
    );
    db.update(schema.studySessions)
      .set({
        status: "completed",
        activeSeconds: nextActive,
        receiptJson: JSON.stringify(receipt),
        completedAt: nowMs,
      })
      .where(eq(schema.studySessions.id, sessionId))
      .run();
    const firstDocId = state.items[0]?.documentId;
    if (firstDocId && parsed.activeDeltaSeconds > 0) {
      logActiveTimeToReadingLogs(firstDocId, parsed.activeDeltaSeconds, nowMs);
    }
    return reloadById(sessionId);
  }

  const item = state.items.find((i) => i.id === parsed.stepId);
  if (!item) throw new ApiError(404, "Session step not found");

  if (state.completedSteps.some((s) => s.stepId === item.id)) return state;

  let outcomeScore = 0;
  let passed = false;
  let promotedToTier: string | null = null;
  let resolvedMisconception = false;
  let repairedLeech = false;
  let feedback = "";

  if (item.kind === "flashcard" && item.flashcardId) {
    const rating = parsed.rating ?? "good";
    updateOrReviewFlashcard(item.flashcardId, {
      rating,
      hintUsed: parsed.hintUsed,
      confidenceLevel: parsed.confidenceLevel ?? undefined,
      responseMs: parsed.responseMs ?? undefined,
    });
    outcomeScore = ratingToOutcomeScore(rating);
    passed = rating !== "again";
  } else if (
    item.kind === "misconception_repair" ||
    item.kind === "leech_repair"
  ) {
    const score =
      typeof parsed.selfScore === "number"
        ? parsed.selfScore
        : parsed.resolved
          ? 0.9
          : 0.4;
    outcomeScore = Math.max(0, Math.min(1, score));
    passed = outcomeScore >= 0.7;

    const conceptId =
      item.conceptId ??
      resolveOrSeedUnitConcept(item.documentId, item.unitIndex);
    const ev = recordLearningEvidence(
      {
        conceptId,
        documentId: item.documentId,
        sessionId,
        eventType: "diagnostic_repair",
        assisted: false,
        confidenceLevel: parsed.confidenceLevel ?? null,
        outcomeScore,
        responseMs: parsed.responseMs ?? null,
        learningMode: state.learningMode,
        metadata: {
          kind: item.kind,
          learnerAnswer: (parsed.learnerAnswer || "").slice(0, 300),
        },
      },
      nowMs
    );
    promotedToTier = ev.concept?.masteryTier ?? null;

    if (passed && item.kind === "misconception_repair" && item.misconceptionId) {
      updateMisconceptionStatus(item.misconceptionId, "resolved", nowMs);
      resolvedMisconception = true;
    }
    if (passed && item.kind === "leech_repair" && item.flashcardId) {
      updateOrReviewFlashcard(item.flashcardId, { isLeech: false, rating: "good" });
      repairedLeech = true;
    }
  } else if (item.kind === "transfer_probe" && item.conceptId) {
    const graded = await gradeTransferProbe({
      conceptId: item.conceptId,
      scenario: parsed.scenario || item.conceptTitle,
      taskPrompt: parsed.taskPrompt || item.conceptTitle,
      rubric: parsed.rubric ?? [],
      learnerAnswer: parsed.learnerAnswer?.trim() || "Self-check",
      confidenceLevel: parsed.confidenceLevel ?? null,
      selfScore: parsed.selfScore ?? null,
      locale: parsed.locale,
    });
    outcomeScore = graded.score;
    passed = graded.passed;
    feedback = graded.feedback;
    promotedToTier = graded.concept?.masteryTier ?? null;
  }

  const record: StudySessionStepRecord = {
    stepId: item.id,
    kind: item.kind,
    conceptId: item.conceptId,
    outcomeScore,
    confidenceLevel: parsed.confidenceLevel ?? null,
    passed,
    promotedToTier,
    resolvedMisconception,
    repairedLeech,
    feedback,
    completedAt: nowMs,
  };

  const nextCompleted = [...state.completedSteps, record];
  const nextActiveSeconds = state.activeSeconds + parsed.activeDeltaSeconds;
  const allDone = nextCompleted.length >= state.items.length;
  const receipt = allDone
    ? buildSessionReceipt(state, nextCompleted, nextActiveSeconds, nowMs)
    : null;

  db.update(schema.studySessions)
    .set({
      status: allDone ? "completed" : "active",
      progressJson: JSON.stringify({ completedSteps: nextCompleted }),
      activeSeconds: nextActiveSeconds,
      receiptJson: receipt ? JSON.stringify(receipt) : null,
      completedAt: allDone ? nowMs : null,
    })
    .where(eq(schema.studySessions.id, sessionId))
    .run();

  if (parsed.activeDeltaSeconds > 0) {
    logActiveTimeToReadingLogs(item.documentId, parsed.activeDeltaSeconds, nowMs);
  }

  return reloadById(sessionId);
}
