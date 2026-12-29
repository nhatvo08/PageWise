import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { getDb, resetDbForTests, schema } from "../../src/db";
import {
  computeMethodEfficacyAnalytics,
  createLearningExperiment,
  evaluateExperimentById,
  generateHigherOrderTask,
  submitHigherOrderWork,
} from "../../src/features/efficacy/server";
import { clampScore, type EvalGate, type EvalMetric, type EvalSuite } from "../core";

export const pedagogyV2Suite: EvalSuite = {
  id: "pedagogy-v2",
  name: "Higher-Order Bloom (5-7) & Personal Efficacy Lab (N-of-1)",
  pillar: "learning",
  minTier: "quick",
  description:
    "Verifies Bloom stages 5-7 (Analyze/Evaluate/Create) self-rubric grading, Personal Claim promotion, Method Attribution lift, and N-of-1 experiment winner detection.",

  async run() {
    const start = performance.now();
    const prevDataDir = process.env.PAGEWISE_DATA_DIR;
    const tempDir = fs.mkdtempSync(path.join(os.tmpdir(), "pw-eval-eff-"));
    process.env.PAGEWISE_DATA_DIR = tempDir;
    resetDbForTests();

    const gates: EvalGate[] = [];
    const metrics: EvalMetric[] = [];

    try {
      const db = getDb();
      const now = Date.now();
      db.insert(schema.documents)
        .values({
          id: "doc_eval_eff",
          title: "Pedagogy Eval",
          fileType: "md",
          fileName: "p.md",
          filePath: "p.md",
          createdAt: now,
          lastOpenedAt: now,
        })
        .run();
      db.insert(schema.concepts)
        .values({
          id: "cnc_eval_eff",
          documentId: "doc_eval_eff",
          slug: "retrieval-practice",
          title: "Retrieval Practice",
          createdAt: now,
          updatedAt: now,
        })
        .run();

      // 1. Bloom 7 Create + self-rubric + Personal Claim promotion
      const task = generateHigherOrderTask({
        stage: "create",
        conceptIds: ["cnc_eval_eff"],
        locale: "en",
      });
      const sub = submitHigherOrderWork({
        stage: "create",
        conceptIds: task.conceptIds,
        documentId: task.documentId,
        courseId: null,
        promptText: task.promptText,
        rubric: task.rubric,
        learnerResponse:
          "Design an interleaved retrieval protocol combining delayed free recall with boundary counter-examples, falsifiable via 30-day retention comparison.",
        selfRubricScores: [2, 2, 2, 2],
        selfConfidence: 3,
        promoteToClaim: true,
        locale: "en",
      });
      const bloomOk = sub.evaluatedScore >= 0.85 && Boolean(sub.linkedClaimId);
      gates.push({
        id: "pedagogy_v2.higher_order_bloom_create",
        label: "Bloom Stage 7 Creation graded with rubric & promoted to Personal Claim",
        passed: bloomOk,
        severity: "hard",
      });

      // 2. Method Attribution + N-of-1 Self-Experiment winner detection
      for (let i = 0; i < 4; i += 1) {
        db.insert(schema.learningEvidenceEvents)
          .values([
            {
              id: `e_f_${i}`,
              conceptId: "cnc_eval_eff",
              documentId: "doc_eval_eff",
              eventType: "feynman",
              methodTag: "feynman",
              bloomStage: 2,
              assisted: 0,
              outcomeScore: 0.92,
              delayHoursSincePrev: 200,
              createdAt: now + i,
            },
            {
              id: `e_q_${i}`,
              conceptId: "cnc_eval_eff",
              documentId: "doc_eval_eff",
              eventType: "flashcard_review",
              methodTag: "fsrs_qa",
              bloomStage: 3,
              assisted: 0,
              outcomeScore: 0.58,
              delayHoursSincePrev: 200,
              createdAt: now + i,
            },
          ])
          .run();
      }
      const { bloomLadder, methodAttribution } = computeMethodEfficacyAnalytics();
      const exp = createLearningExperiment({
        title: "Eval N-of-1",
        hypothesis: "Feynman beats FSRS here",
        methodA: "feynman",
        methodB: "fsrs_qa",
        metricTarget: "outcome_score",
        scopeType: "global",
      });
      const evalRes = evaluateExperimentById(exp.id);
      const expOk =
        bloomLadder.length === 7 &&
        methodAttribution.length >= 3 &&
        evalRes.winner === "methodA";
      gates.push({
        id: "pedagogy_v2.nof1_efficacy_lab",
        label: "7-stage Bloom ladder, method attribution & N-of-1 experiment verdict",
        passed: expOk,
        severity: "hard",
        details: `winner=${evalRes.winner}, delta=${evalRes.deltaOutcome}`,
      });

      const passedCount = gates.filter((g) => g.passed).length;
      const passRate = gates.length > 0 ? passedCount / gates.length : 0;
      metrics.push({
        id: "pedagogy_v2.gate_pass_rate",
        label: "Higher-Order Bloom & Efficacy Lab Gate Pass Rate",
        value: Number(passRate.toFixed(3)),
        unit: "ratio",
        direction: "higher",
        warnDelta: 0.01,
        failDelta: 0.01,
      });

      return {
        suiteId: this.id,
        name: this.name,
        pillar: this.pillar,
        minTier: this.minTier,
        status: passedCount === gates.length ? "pass" : "fail",
        score: clampScore(passRate * 100),
        durationMs: Math.round(performance.now() - start),
        gates,
        metrics,
      };
    } finally {
      resetDbForTests();
      if (prevDataDir === undefined) delete process.env.PAGEWISE_DATA_DIR;
      else process.env.PAGEWISE_DATA_DIR = prevDataDir;
      fs.rmSync(tempDir, { recursive: true, force: true });
    }
  },
};
