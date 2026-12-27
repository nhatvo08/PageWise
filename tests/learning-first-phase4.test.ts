import { afterEach, beforeEach, describe, expect, it } from "vitest";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { eq } from "drizzle-orm";
import { getDb, resetDbForTests, schema } from "@/db";
import { ingestDocument } from "@/lib/adapters";
import { getTodayKey } from "@/lib/utils";
import {
  computeCalibrationMetrics,
  computeDurableConceptsPerHour,
  shouldPromptReviewConfidence,
} from "@/lib/learning/calibration";
import {
  createManualConcept,
  generateTransferProbe,
  getConceptDetail,
  gradeTransferProbe,
  recordLearningEvidence,
} from "@/features/concepts/server";
import { POST as transferRoute } from "@/app/api/concepts/[id]/transfer/route";
import { createFlashcard, updateOrReviewFlashcard } from "@/features/flashcards/server";
import { gradeQuizAttempt } from "@/features/quiz/server";
import { getDashboardSummary } from "@/features/dashboard/server";

const DAY_MS = 86_400_000;

let tmpDir: string;
let documentId: string;
const prevDataDir = process.env.PAGEWISE_DATA_DIR;

beforeEach(async () => {
  tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), "pw-phase4-"));
  process.env.PAGEWISE_DATA_DIR = tmpDir;
  resetDbForTests();

  const doc = await ingestDocument({
    buffer: Buffer.from(
      "# Ngăn xếp LIFO\n\nNgăn xếp hoạt động theo nguyên tắc vào sau ra trước (LIFO), rất phù hợp cho undo và call stack."
    ),
    fileName: "dsa-phase4.md",
  });
  documentId = doc.id;
});

afterEach(() => {
  resetDbForTests();
  if (prevDataDir === undefined) delete process.env.PAGEWISE_DATA_DIR;
  else process.env.PAGEWISE_DATA_DIR = prevDataDir;
  fs.rmSync(tmpDir, { recursive: true, force: true });
});

describe("Phase 4: Calibration Engine (κ) & Low-Friction Sampling", () => {
  it("classifies calibrated, overconfident, underconfident, and insufficient samples accurately", () => {
    expect(computeCalibrationMetrics([]).status).toBe("insufficient");

    const calibrated = computeCalibrationMetrics([
      { confidenceLevel: 3, outcomeScore: 1 },
      { confidenceLevel: 3, outcomeScore: 0.9 },
      { confidenceLevel: 2, outcomeScore: 0.6 },
      { confidenceLevel: 1, outcomeScore: 0.2 },
      { confidenceLevel: 3, outcomeScore: 0.95 },
    ]);
    expect(calibrated.status).toBe("calibrated");
    expect(calibrated.kappa!).toBeGreaterThanOrEqual(0.95);

    const overconfident = computeCalibrationMetrics(
      Array.from({ length: 6 }, () => ({ confidenceLevel: 3, outcomeScore: 0 }))
    );
    expect(overconfident.status).toBe("overconfident");
    expect(overconfident.overconfidenceBias).toBeGreaterThan(0.2);
    expect(overconfident.kappa).toBe(0);

    const underconfident = computeCalibrationMetrics(
      Array.from({ length: 6 }, () => ({ confidenceLevel: 1, outcomeScore: 1 }))
    );
    expect(underconfident.status).toBe("underconfident");
    expect(underconfident.overconfidenceBias).toBeLessThan(-0.2);
  });

  it("samples ~25% of normal review cards, skips brand-new cards, and always prompts near >=6d checkpoint", () => {
    expect(
      shouldPromptReviewConfidence({ cardId: "c1", state: 0, scheduledDays: 0, lapses: 0, reps: 0 })
    ).toBe(false);
    expect(
      shouldPromptReviewConfidence({ cardId: "c1", state: 2, scheduledDays: 7, lapses: 0, reps: 3 })
    ).toBe(true);
    expect(
      shouldPromptReviewConfidence({ cardId: "c2", state: 2, scheduledDays: 2, lapses: 3, reps: 4 })
    ).toBe(true);

    let sampled = 0;
    for (let i = 0; i < 200; i += 1) {
      if (
        shouldPromptReviewConfidence({
          cardId: `card-${i}`,
          state: 2,
          scheduledDays: 3,
          lapses: 0,
          reps: 2,
        })
      ) {
        sampled += 1;
      }
    }
    expect(sampled).toBeGreaterThan(25);
    expect(sampled).toBeLessThan(85);
  });

  it("computes durableConceptsPerHour cleanly with minimum active-time guard", () => {
    expect(computeDurableConceptsPerHour(2, 120)).toBeNull(); // < 0.1 hr
    expect(computeDurableConceptsPerHour(6, 7200)).toBe(3); // 6 / 2h = 3.0
  });
});

describe("Phase 4: Confidence Wiring, Transfer Probe & North Star Dashboard", () => {
  it("persists confidenceLevel & responseMs from Flashcard reviews and Quiz attempts into Evidence Ledger", async () => {
    const db = getDb();
    const concept = createManualConcept({
      documentId,
      title: "Ngăn xếp LIFO",
      unitIndex: 1,
    });

    const card = createFlashcard({
      documentId,
      unitIndex: 1,
      unitLabel: "Mục 1",
      front: "Ngăn xếp dùng thứ tự gì?",
      back: "LIFO",
      cardType: "qa",
    });

    updateOrReviewFlashcard(card.id, {
      rating: "good",
      confidenceLevel: 3,
      responseMs: 3200,
    });

    const revRow = db
      .select()
      .from(schema.flashcardReviews)
      .where(eq(schema.flashcardReviews.flashcardId, card.id))
      .get();
    expect(revRow?.confidenceLevel).toBe(3);
    expect(revRow?.responseMs).toBe(3200);

    db.insert(schema.quizzes)
      .values({
        id: "qz-p4",
        documentId,
        title: "Quiz P4",
        scopeLabel: "Mục 1",
        questionsJson: JSON.stringify([
          {
            id: "q1",
            type: "mcq",
            question: "LIFO là gì?",
            options: ["Vào sau ra trước", "Vào trước ra trước"],
            correctAnswer: "Vào sau ra trước",
            explanation: "Last In First Out.",
            unitIndex: 1,
            unitLabel: "Mục 1",
          },
        ]),
        createdAt: Date.now(),
      })
      .run();

    await gradeQuizAttempt({
      quizId: "qz-p4",
      locale: "vi",
      answers: { q1: "Vào sau ra trước" },
      confidences: { q1: 2 },
    });

    const detail = getConceptDetail(concept.id);
    expect(detail.recentEvidence.length).toBeGreaterThanOrEqual(2);
    expect(detail.recentEvidence.some((e) => e.eventType === "flashcard_review" && e.confidenceLevel === 3)).toBe(true);
    expect(detail.recentEvidence.some((e) => e.eventType === "quiz_item" && e.confidenceLevel === 2)).toBe(true);
  });

  it("runs Transfer Probe offline and via API route, capturing misconceptions on failure", async () => {
    const concept = createManualConcept({
      documentId,
      title: "Ngăn xếp LIFO",
      shortDefinition: "Phần tử vào sau cùng được lấy ra đầu tiên.",
      unitIndex: 1,
    });

    const gen = await generateTransferProbe({ conceptId: concept.id, locale: "vi" });
    expect(gen.source).toBe("offline_template");
    expect(gen.probe.rubric.length).toBeGreaterThanOrEqual(2);

    // Failing transfer logs a transfer misconception and keeps concept fragile
    const failed = await gradeTransferProbe({
      conceptId: concept.id,
      scenario: gen.probe.scenario,
      taskPrompt: gen.probe.taskPrompt,
      rubric: gen.probe.rubric,
      learnerAnswer: "Tôi không chắc lắm.",
      confidenceLevel: 3,
      selfScore: 0.2,
      locale: "vi",
    });
    expect(failed.passed).toBe(false);
    expect(failed.concept?.masteryTier).toBe("fragile");

    // API route smoke test
    const apiRes = await transferRoute(
      new Request(`http://localhost/api/concepts/${concept.id}/transfer`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ action: "generate", locale: "en" }),
      }),
      { params: Promise.resolve({ id: concept.id }) }
    );
    expect(apiRes.status).toBe(200);
    expect((await apiRes.json()).probe.conceptId).toBe(concept.id);
  });

  it("computes real North Star metrics on DashboardSummary (ΔC/t, 30d retention, κ)", () => {
    const db = getDb();
    const now = Date.now();

    const c = createManualConcept({
      documentId,
      title: "Ngăn xếp LIFO",
      unitIndex: 1,
    });

    // Achieve verified mastery (transfer + unassisted after >= 7d) + 5 calibrated samples
    recordLearningEvidence(
      {
        conceptId: c.id,
        documentId,
        eventType: "transfer_probe",
        assisted: false,
        confidenceLevel: 3,
        outcomeScore: 0.95,
        delayHoursSincePrev: 0,
      },
      now - 10 * DAY_MS
    );
    for (let i = 0; i < 4; i += 1) {
      recordLearningEvidence(
        {
          conceptId: c.id,
          documentId,
          eventType: "flashcard_review",
          assisted: false,
          confidenceLevel: 3,
          outcomeScore: 0.95,
          delayHoursSincePrev: 24,
        },
        now - (8 - i) * DAY_MS
      );
    }
    recordLearningEvidence(
      {
        conceptId: c.id,
        documentId,
        eventType: "flashcard_review",
        assisted: false,
        confidenceLevel: 3,
        outcomeScore: 1,
        delayHoursSincePrev: 180,
      },
      now - 1000
    );

    // Log 1 hour of active study today
    db.insert(schema.readingLogs)
      .values({
        id: "rlog-p4",
        dateKey: getTodayKey(),
        documentId,
        durationSeconds: 3600,
        unitsRead: 1,
        updatedAt: now,
      })
      .run();

    // Add a true 30-day unassisted review pair
    const card = createFlashcard({
      documentId,
      unitIndex: 1,
      unitLabel: "Mục 1",
      front: "Q30",
      back: "A30",
      cardType: "qa",
    });
    db.insert(schema.flashcardReviews)
      .values([
        {
          id: "r30-1",
          flashcardId: card.id,
          documentId,
          rating: "good",
          stateBefore: 0,
          stateAfter: 2,
          stabilityAfter: 30,
          difficultyAfter: 5,
          scheduledDays: 30,
          hintUsed: 0,
          reviewedAt: now - 32 * DAY_MS,
        },
        {
          id: "r30-2",
          flashcardId: card.id,
          documentId,
          rating: "good",
          stateBefore: 2,
          stateAfter: 2,
          stabilityAfter: 65,
          difficultyAfter: 4.8,
          scheduledDays: 65,
          hintUsed: 0,
          reviewedAt: now - 1 * DAY_MS,
        },
      ])
      .run();

    const summary = getDashboardSummary(now);
    expect(summary.northStar).toBeDefined();
    expect(summary.northStar?.verifiedConceptsCount).toBe(1);
    expect(summary.northStar?.durableConceptsPerHour).toBe(1);
    expect(summary.northStar?.retention30d).toEqual({
      rate: 100,
      passed: 1,
      eligible: 1,
      minDelayDays: 28,
    });
    expect(summary.northStar?.calibration.status).toBe("calibrated");
    expect(summary.northStar?.calibration.kappa).toBeGreaterThanOrEqual(0.95);
  });
});
