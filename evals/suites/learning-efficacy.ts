import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { eq } from "drizzle-orm";
import { getDb, getSqlite, resetDbForTests, schema } from "@/db";
import { ingestDocument } from "@/lib/adapters";
import { computeCalibrationMetrics } from "@/lib/learning/calibration";
import {
  buildScaffoldPromptBlock,
  resolveUnitScaffoldContext,
} from "@/lib/learning/scaffold";
import {
  createManualConcept,
  getMasteryOverview,
  recordLearningEvidence,
  recordMisconception,
} from "@/features/concepts/server";
import { createFlashcard } from "@/features/flashcards/server";
import {
  createOrResumeStudySession,
  triageStudySessionItems,
  updateStudySession,
  type TriageCardCandidate,
} from "@/features/study-session/server";
import {
  clampScore,
  roundNum,
  type EvalGate,
  type EvalMetric,
  type EvalSuite,
} from "../core";
import {
  CALIBRATION_ALIGNED_SAMPLES,
  CALIBRATION_ILLUSION_SAMPLES,
  LEARNING_GOLDEN_MARKDOWN,
} from "../datasets/learning-golden";

const DAY_MS = 86_400_000;

export const learningEfficacySuite: EvalSuite = {
  id: "learning-efficacy",
  name: "Learning Efficacy & 4 Falsification Tests",
  pillar: "ai_quality",
  minTier: "quick",
  description:
    "Enforces the 4 learning-science falsification tests (Content-Strip Offline Loop, Anti-Review-Debt Triage, Strict 2-Tier Verification, Calibration/Illusion Guard) and Fading Scaffold L4->L1 invariants.",

  async run() {
    const start = performance.now();
    const tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), "pw-eval-learning-"));
    const prevDataDir = process.env.PAGEWISE_DATA_DIR;

    try {
      resetDbForTests();
      process.env.PAGEWISE_DATA_DIR = tmpDir;
      getSqlite();
      const db = getDb();
      const now = Date.UTC(2026, 11, 26, 12, 0, 0);

      const doc = await ingestDocument({
        fileName: "learning-golden.md",
        buffer: Buffer.from(LEARNING_GOLDEN_MARKDOWN, "utf8"),
      });

      // ------------------------------------------------------------------
      // 1. Falsification Test 1: Content-Strip Offline Loop (0 AI providers)
      // ------------------------------------------------------------------
      const cStack = createManualConcept({
        documentId: doc.id,
        title: "Ngăn xếp LIFO",
        shortDefinition: "Vào sau ra trước O(1).",
        unitIndex: 1,
      });
      createManualConcept({
        documentId: doc.id,
        title: "Hàng đợi FIFO",
        shortDefinition: "Vào trước ra trước.",
        unitIndex: 2,
      });
      recordMisconception({
        conceptId: cStack.id,
        documentId: doc.id,
        patternSummary: "Nhầm LIFO với FIFO",
        correctModel: "LIFO lấy phần tử mới nhất ở đỉnh.",
        sourceType: "quiz",
      });
      const cardOk = createFlashcard({
        documentId: doc.id,
        unitIndex: 1,
        unitLabel: "Mục 1",
        front: "Stack order?",
        back: "LIFO",
        cardType: "qa",
      });
      const cardLeech = createFlashcard({
        documentId: doc.id,
        unitIndex: 2,
        unitLabel: "Mục 2",
        front: "Queue order?",
        back: "FIFO",
        cardType: "qa",
      });
      db.update(schema.flashcards)
        .set({ dueAt: now - 1000 })
        .where(eq(schema.flashcards.id, cardOk.id))
        .run();
      db.update(schema.flashcards)
        .set({ isLeech: 1, lapses: 6, dueAt: now - 1000 })
        .where(eq(schema.flashcards.id, cardLeech.id))
        .run();

      const started = createOrResumeStudySession(
        {
          scopeType: "document",
          scopeId: doc.id,
          learningMode: "deep_mastery",
          budgetMinutes: 10,
        },
        now
      );
      let sess = started.session;
      for (const item of started.session.items) {
        sess = await updateStudySession(
          sess.id,
          item.kind === "flashcard"
            ? {
                action: "complete_step",
                stepId: item.id,
                rating: "good",
                confidenceLevel: 3,
                activeDeltaSeconds: 20,
                locale: "vi",
              }
            : {
                action: "complete_step",
                stepId: item.id,
                learnerAnswer: "Phân biệt rõ LIFO (undo/call stack) và FIFO (hàng chờ BFS).",
                confidenceLevel: 3,
                selfScore: 0.95,
                resolved: true,
                activeDeltaSeconds: 45,
                locale: "vi",
              },
          now + 60_000
        );
      }

      const contentStripPass =
        sess.status === "completed" &&
        sess.receipt !== null &&
        sess.receipt.completedCount === started.session.items.length &&
        sess.receipt.misconceptionsResolvedCount >= 1 &&
        sess.receipt.leechesRepairedCount >= 1 &&
        getMasteryOverview({ documentId: doc.id }).activeMisconceptionsCount === 0;

      // ------------------------------------------------------------------
      // 2. Falsification Test 2: Review Debt Triage (250 overdue -> 10m cap)
      // ------------------------------------------------------------------
      const backlogCards: TriageCardCandidate[] = Array.from({ length: 250 }, (_, i) => ({
        id: `debt-${i}`,
        documentId: doc.id,
        documentTitle: doc.title,
        unitIndex: 1,
        unitLabel: "Mục 1",
        conceptId: `c-${i % 12}`,
        conceptTitle: `Concept ${i % 12}`,
        front: `Q${i}`,
        back: `A${i}`,
        cardType: "qa",
        state: 2,
        reps: 4,
        lapses: i < 4 ? 6 : 0,
        scheduledDays: 7,
        isLeech: i < 4,
        retrievability: i >= 4 && i < 24 ? 0.82 : 0.35,
        importanceWeight: 1,
        isExamUrgent: false,
      }));
      const triage = triageStudySessionItems({
        budgetMinutes: 10,
        learningMode: "deep_mastery",
        cards: backlogCards,
        misconceptions: [],
        transferCandidates: [],
        leechThreshold: 5,
      });
      const goldenCount = triage.selected.filter((s) => s.reasonTag === "golden_zone").length;
      const backlogCount = triage.selected.filter((s) => s.reasonTag === "backlog_recovery").length;
      const triagePass =
        triage.estimatedTotalSeconds <= 600 &&
        triage.deferredCount > 200 &&
        triage.divertedLeechCount === 4 &&
        goldenCount > backlogCount;

      // ------------------------------------------------------------------
      // 3. Falsification Test 3: Strict Verification (0% false positives)
      // ------------------------------------------------------------------
      const cVerify = createManualConcept({
        documentId: doc.id,
        title: "Chứng thực nghiêm ngặt",
        unitIndex: 1,
      });
      let falsePositives = 0;

      // (a) Assisted escape hatch -> NEVER verified
      const rA = recordLearningEvidence(
        {
          conceptId: cVerify.id,
          documentId: doc.id,
          eventType: "escape_hatch",
          assisted: true,
          outcomeScore: 1,
        },
        now
      );
      if (rA.concept?.masteryTier === "verified") falsePositives += 1;

      // (b) Immediate unassisted transfer (delay = 0h) -> NEVER verified
      const rB = recordLearningEvidence(
        {
          conceptId: cVerify.id,
          documentId: doc.id,
          eventType: "transfer_probe",
          assisted: false,
          outcomeScore: 1,
          delayHoursSincePrev: 0,
        },
        now + 1000
      );
      if (rB.concept?.masteryTier === "verified") falsePositives += 1;

      // (c) Exam cram 30h -> cram_ready ONLY, NEVER verified
      const rC = recordLearningEvidence(
        {
          conceptId: cVerify.id,
          documentId: doc.id,
          eventType: "transfer_probe",
          assisted: false,
          outcomeScore: 1,
          delayHoursSincePrev: 30,
          learningMode: "exam_cram",
        },
        now + 30 * 3_600_000
      );
      if (rC.concept?.masteryTier !== "cram_ready") falsePositives += 1;

      // (d) Genuine unassisted >=7d delayed recall with transfer -> VERIFIED
      const rD = recordLearningEvidence(
        {
          conceptId: cVerify.id,
          documentId: doc.id,
          eventType: "flashcard_review",
          assisted: false,
          confidenceLevel: 3,
          outcomeScore: 0.95,
          delayHoursSincePrev: 170,
          learningMode: "deep_mastery",
        },
        now + 10 * DAY_MS
      );
      const truePositiveVerified = rD.concept?.masteryTier === "verified";
      const verificationPass = falsePositives === 0 && truePositiveVerified;

      // ------------------------------------------------------------------
      // 4. Falsification Test 4: Calibration & Illusion of Fluency Guard
      // ------------------------------------------------------------------
      const illusionCal = computeCalibrationMetrics(CALIBRATION_ILLUSION_SAMPLES);
      const alignedCal = computeCalibrationMetrics(CALIBRATION_ALIGNED_SAMPLES);
      const illusionScaffold = resolveUnitScaffoldContext({
        concepts: [
          {
            id: "c-ill",
            title: "Test",
            masteryTier: "practicing",
            scaffoldLevel: 1,
            calibrationSamples: illusionCal.sampleCount,
            overconfidenceBias: illusionCal.overconfidenceBias,
          },
        ],
        activeMisconceptions: [],
      });
      const calibrationGuardPass =
        illusionCal.status === "overconfident" &&
        (illusionCal.kappa ?? 1) < 0.4 &&
        illusionCal.overconfidenceBias > 0.25 &&
        illusionScaffold.scaffoldLevel >= 2 &&
        alignedCal.status === "calibrated" &&
        (alignedCal.kappa ?? 0) >= 0.9;

      // ------------------------------------------------------------------
      // 5. Fading Scaffold L4 -> L1 & Escape Hatch prompt contract
      // ------------------------------------------------------------------
      const l4Prompt = buildScaffoldPromptBlock({
        locale: "vi",
        scaffoldLevel: 4,
        learningMode: "deep_mastery",
        retrievalFirst: true,
        escapeHatch: false,
        unitConcepts: [],
        activeMisconceptions: [],
        confusablePairs: [],
      });
      const l1Prompt = buildScaffoldPromptBlock({
        locale: "en",
        scaffoldLevel: 1,
        learningMode: "deep_mastery",
        retrievalFirst: true,
        escapeHatch: false,
        unitConcepts: [],
        activeMisconceptions: [],
        confusablePairs: [],
      });
      const escPrompt = buildScaffoldPromptBlock({
        locale: "vi",
        scaffoldLevel: 1,
        learningMode: "deep_mastery",
        retrievalFirst: true,
        escapeHatch: true,
        unitConcepts: [],
        activeMisconceptions: [],
        confusablePairs: [],
      });
      const scaffoldPass =
        l4Prompt.includes("L4") &&
        l1Prompt.includes("ZERO hints") &&
        escPrompt.includes("ESCAPE HATCH");

      const checksPassed = [
        contentStripPass,
        triagePass,
        verificationPass,
        calibrationGuardPass,
        scaffoldPass,
      ].filter(Boolean).length;
      const efficacyPassRate = roundNum(checksPassed / 5, 4);

      const gates: EvalGate[] = [
        {
          id: "learning.content_strip",
          label: "Falsification #1: Offline content-strip study loop = 100%",
          passed: contentStripPass,
          severity: "hard",
          details: contentStripPass
            ? `Completed ${sess.receipt?.completedCount} offline steps (0 AI), resolved misconception & leech`
            : "Offline study session failed to complete or resolve gaps",
        },
        {
          id: "learning.review_debt_triage",
          label: "Falsification #2: 250-card review debt triaged <= 10 min + leeches diverted",
          passed: triagePass,
          severity: "hard",
          details: `${triage.estimatedTotalSeconds}s/600s, deferred=${triage.deferredCount}, leechesDiverted=${triage.divertedLeechCount}, golden=${goldenCount} > backlog=${backlogCount}`,
        },
        {
          id: "learning.verification_strictness",
          label: "Falsification #3: Verified mastery false-positive rate = 0%",
          passed: verificationPass,
          severity: "hard",
          details: `falsePositives=${falsePositives}, verifiedOnDelayedTransfer=${truePositiveVerified}`,
        },
        {
          id: "learning.calibration_illusion_guard",
          label: "Falsification #4: Illusion of fluency detected & scaffold floor enforced",
          passed: calibrationGuardPass,
          severity: "hard",
          details: `illusionKappa=${illusionCal.kappa}, bias=${illusionCal.overconfidenceBias}, alignedKappa=${alignedCal.kappa}`,
        },
        {
          id: "learning.fading_scaffold",
          label: "Fading Scaffold L4->L1 & Escape Hatch prompt contracts",
          passed: scaffoldPass,
          severity: "hard",
          details: scaffoldPass
            ? "Verified L4, L1, and Escape Hatch bilingual prompt blocks"
            : "Scaffold prompt contract mismatch",
        },
      ];

      const metrics: EvalMetric[] = [
        {
          id: "ai.learning_efficacy.pass_rate",
          label: "Learning Efficacy Falsification Pass Rate",
          value: efficacyPassRate,
          unit: "ratio",
          direction: "higher",
          deltaMode: "absolute",
          failDelta: 0.01,
          target: "1.0",
        },
        {
          id: "ai.learning_efficacy.verification_false_positives",
          label: "Mastery Verification False Positives",
          value: falsePositives,
          unit: "count",
          direction: "lower",
          deltaMode: "absolute",
          failDelta: 0,
          target: "0",
        },
      ];

      const allHardPassed = gates.every((g) => g.passed);
      return {
        suiteId: this.id,
        name: this.name,
        pillar: this.pillar,
        minTier: this.minTier,
        status: allHardPassed ? "pass" : "fail",
        durationMs: Math.round(performance.now() - start),
        score: clampScore(efficacyPassRate * 100),
        metrics,
        gates,
      };
    } finally {
      resetDbForTests();
      if (prevDataDir === undefined) delete process.env.PAGEWISE_DATA_DIR;
      else process.env.PAGEWISE_DATA_DIR = prevDataDir;
      fs.rmSync(tmpDir, { recursive: true, force: true });
    }
  },
};
