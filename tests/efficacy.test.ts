import { execFileSync } from "node:child_process";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { getDb, resetDbForTests, schema } from "@/db";
import { listKnowledgeClaims } from "@/features/memory/server";
import { ensureMemoryExporterRegistered } from "@/features/memory/server";
import { ensureLearnerResearchExporterRegistered } from "@/features/concepts/server";
import { ensureEpistemicExporterRegistered } from "@/features/epistemic/server";
import { exportOpenKnowledgeBundle } from "@/features/sovereignty/server";
import {
  assignConceptToExperimentArm,
  computeMethodEfficacyAnalytics,
  createLearningExperiment,
  ensureEfficacyExporterRegistered,
  evaluateExperimentById,
  generateHigherOrderTask,
  submitHigherOrderWork,
} from "@/features/efficacy/server";

let prevDataDir: string | undefined;
let tempDataDir = "";
let tempBundleDir = "";

beforeEach(() => {
  prevDataDir = process.env.PAGEWISE_DATA_DIR;
  tempDataDir = fs.mkdtempSync(path.join(os.tmpdir(), "pw-eff-data-"));
  tempBundleDir = fs.mkdtempSync(path.join(os.tmpdir(), "pw-eff-bundle-"));
  process.env.PAGEWISE_DATA_DIR = tempDataDir;
  resetDbForTests();
});

afterEach(() => {
  resetDbForTests();
  if (prevDataDir === undefined) delete process.env.PAGEWISE_DATA_DIR;
  else process.env.PAGEWISE_DATA_DIR = prevDataDir;
  fs.rmSync(tempDataDir, { recursive: true, force: true });
  fs.rmSync(tempBundleDir, { recursive: true, force: true });
});

function seedConcepts() {
  const db = getDb();
  const now = Date.now();
  db.insert(schema.documents)
    .values({
      id: "doc_eff_1",
      title: "Learning Science",
      fileType: "md",
      fileName: "ls.md",
      filePath: "ls.md",
      createdAt: now,
      lastOpenedAt: now,
    })
    .run();

  db.insert(schema.concepts)
    .values([
      {
        id: "cnc_eff_1",
        documentId: "doc_eff_1",
        slug: "spacing-effect",
        title: "Spacing Effect",
        createdAt: now,
        updatedAt: now,
      },
      {
        id: "cnc_eff_2",
        documentId: "doc_eff_1",
        slug: "interleaving",
        title: "Interleaving Practice",
        createdAt: now,
        updatedAt: now,
      },
    ])
    .run();
}

describe("Pillar 2 (v2) & Phase 6 — Higher-Order Bloom, Efficacy Lab & 20-Year CLI Verifier", () => {
  it("generates and grades Bloom stages 5-7, tags learning evidence, and promotes creations to Personal Claims", () => {
    seedConcepts();

    const task = generateHigherOrderTask({
      stage: "create",
      conceptIds: ["cnc_eff_1", "cnc_eff_2"],
      locale: "en",
    });
    expect(task.bloomStageNumber).toBe(7);
    expect(task.rubric.length).toBe(4);

    const sub = submitHigherOrderWork({
      stage: "create",
      conceptIds: task.conceptIds,
      documentId: task.documentId,
      courseId: task.courseId,
      promptText: task.promptText,
      rubric: task.rubric,
      learnerResponse:
        "Hybrid spacing + interleaving schedules difficult transfer problems at expanding intervals while mixing confusable concepts to force discrimination. A falsifiable test compares 30-day far-transfer recall against blocked practice.",
      selfRubricScores: [2, 2, 2, 2],
      selfConfidence: 3,
      promoteToClaim: true,
      locale: "en",
    });

    expect(sub.evaluatedScore).toBeGreaterThanOrEqual(0.9);
    expect(sub.linkedClaimId).toBeTruthy();

    // Promoted thesis exists in Personal Intellectual Memory (Pillar 1)
    const claims = listKnowledgeClaims();
    expect(claims.some((c) => c.id === sub.linkedClaimId)).toBe(true);

    // Bloom 7 evidence appears in 7-stage ladder & method attribution
    const { bloomLadder, methodAttribution } = computeMethodEfficacyAnalytics();
    const stage7 = bloomLadder.find((s) => s.stageNumber === 7)!;
    expect(stage7.evidenceCount).toBe(2);
    expect(methodAttribution.some((m) => m.methodTag === "create")).toBe(true);
  });

  it("runs N-of-1 Self-Experiments with deterministic 50/50 assignment and compares Arm A vs Arm B", () => {
    seedConcepts();
    const db = getDb();
    const now = Date.now();

    // Deterministic arm assignment is stable
    const arm1 = assignConceptToExperimentArm("exp_1", 42, "cnc_eff_1");
    const arm2 = assignConceptToExperimentArm("exp_1", 42, "cnc_eff_1");
    expect(arm1).toBe(arm2);

    // Seed 4 Feynman events (avg ~0.90) vs 4 FSRS events (avg ~0.60)
    for (let i = 0; i < 4; i += 1) {
      db.insert(schema.learningEvidenceEvents)
        .values([
          {
            id: `ev_fey_${i}`,
            conceptId: "cnc_eff_1",
            documentId: "doc_eff_1",
            eventType: "feynman",
            methodTag: "feynman",
            bloomStage: 2,
            assisted: 0,
            confidenceLevel: 3,
            outcomeScore: 0.9,
            delayHoursSincePrev: 200,
            createdAt: now + i,
          },
          {
            id: `ev_fsrs_${i}`,
            conceptId: "cnc_eff_2",
            documentId: "doc_eff_1",
            eventType: "flashcard_review",
            methodTag: "fsrs_qa",
            bloomStage: 3,
            assisted: 0,
            confidenceLevel: 2,
            outcomeScore: 0.6,
            delayHoursSincePrev: 200,
            createdAt: now + i,
          },
        ])
        .run();
    }

    const exp = createLearningExperiment({
      title: "Feynman vs FSRS Delayed Recall",
      hypothesis: "Feynman improves 7d delayed outcome.",
      methodA: "feynman",
      methodB: "fsrs_qa",
      metricTarget: "outcome_score",
      scopeType: "global",
    });

    const evalRes = evaluateExperimentById(exp.id);
    expect(evalRes.armA.sampleCount).toBe(4);
    expect(evalRes.armB.sampleCount).toBe(4);
    expect(evalRes.winner).toBe("methodA");
    expect(evalRes.deltaOutcome).toBeGreaterThanOrEqual(0.25);
  });

  it("exports all 5 pillars into pwkb-v1 and verifies with standalone zero-dependency scripts/verify-pwkb.mjs", () => {
    seedConcepts();
    ensureMemoryExporterRegistered();
    ensureLearnerResearchExporterRegistered();
    ensureEpistemicExporterRegistered();
    ensureEfficacyExporterRegistered();

    const outDir = path.join(tempBundleDir, "pwkb-all-5-pillars");
    const exported = exportOpenKnowledgeBundle({ targetDir: outDir });
    expect(exported.manifest.itemCounts.extensionFiles).toBeGreaterThanOrEqual(11);

    const scriptPath = path.resolve(process.cwd(), "scripts", "verify-pwkb.mjs");
    const stdout = execFileSync(process.execPath, [scriptPath, outDir], {
      encoding: "utf8",
    });
    expect(stdout).toContain("OK: pwkb-v1 bundle verified");

    // Tamper 1 file -> standalone verifier MUST exit non-zero!
    fs.appendFileSync(path.join(outDir, "SCHEMA.md"), "TAMPER");
    expect(() =>
      execFileSync(process.execPath, [scriptPath, outDir], { stdio: "pipe" })
    ).toThrow();
  });
});
