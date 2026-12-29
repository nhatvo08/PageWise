import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { learnerModelRegistry, type LearnerModelEngine } from "@/core";
import { getDb, resetDbForTests, schema } from "@/db";
import {
  benchmarkLearnerEngines,
  classifyMisconceptionCategory,
  evaluateLongitudinalLearnerModel,
  exportAnonymizedEventStream,
  graphBayesianV2Engine,
  heuristicV1Engine,
  syncLongitudinalCanonicalConcepts,
} from "@/features/concepts/server";

let prevDataDir: string | undefined;
let tempDataDir = "";

beforeEach(() => {
  prevDataDir = process.env.PAGEWISE_DATA_DIR;
  tempDataDir = fs.mkdtempSync(path.join(os.tmpdir(), "pw-lm-data-"));
  process.env.PAGEWISE_DATA_DIR = tempDataDir;
  resetDbForTests();
});

afterEach(() => {
  resetDbForTests();
  if (prevDataDir === undefined) delete process.env.PAGEWISE_DATA_DIR;
  else process.env.PAGEWISE_DATA_DIR = prevDataDir;
  fs.rmSync(tempDataDir, { recursive: true, force: true });
});

describe("Pillar 3 — Pluggable Longitudinal Learner Model & Research Harness", () => {
  it("supports registering external research engines into learnerModelRegistry", () => {
    const customEngine: LearnerModelEngine = {
      id: "test-irt-stub",
      name: "Test IRT Stub",
      version: "0.1.0",
      description: "Custom pluggable research engine stub",
      estimate: (input) => ({
        ...heuristicV1Engine.estimate(input),
        engineId: "test-irt-stub",
        engineVersion: "0.1.0",
      }),
      predictNextOutcome: () => 0.55,
    };

    const dispose = learnerModelRegistry.register(customEngine);
    try {
      const diag = evaluateLongitudinalLearnerModel({ engineId: "test-irt-stub" });
      expect(diag.snapshot.engineId).toBe("test-irt-stub");
      expect(diag.availableEngines.some((e) => e.id === "test-irt-stub")).toBe(true);
    } finally {
      dispose();
    }
  });

  it("propagates prerequisite gaps, detects illusion of competence, and classifies recurring errors", () => {
    const db = getDb();
    const now = Date.now();
    const day = 86_400_000;

    db.insert(schema.courses)
      .values([
        { id: "c_1", title: "Algorithms Year 1", createdAt: now, updatedAt: now },
        { id: "c_2", title: "Systems Year 2", createdAt: now, updatedAt: now },
      ])
      .run();

    db.insert(schema.documents)
      .values([
        {
          id: "d_1",
          title: "Discrete Math Secret Title",
          fileType: "md",
          fileName: "d1.md",
          filePath: "d1.md",
          createdAt: now,
          lastOpenedAt: now,
        },
        {
          id: "d_2",
          title: "Distributed Systems",
          fileType: "md",
          fileName: "d2.md",
          filePath: "d2.md",
          createdAt: now,
          lastOpenedAt: now,
        },
      ])
      .run();

    db.insert(schema.concepts)
      .values([
        {
          id: "cnc_pre",
          documentId: "d_1",
          courseId: "c_1",
          slug: "induction",
          title: "Mathematical Induction",
          createdAt: now - 10 * day,
          updatedAt: now - 2 * day,
        },
        {
          id: "cnc_dep",
          documentId: "d_2",
          courseId: "c_2",
          slug: "loop-invariant",
          title: "Loop Invariant Proof",
          createdAt: now - 5 * day,
          updatedAt: now,
        },
        {
          id: "cnc_pre_year2",
          documentId: "d_2",
          courseId: "c_2",
          slug: "induction",
          title: "Mathematical Induction",
          createdAt: now - 1 * day,
          updatedAt: now,
        },
      ])
      .run();

    db.insert(schema.conceptEdges)
      .values({
        id: "edge_1",
        sourceConceptId: "cnc_pre",
        targetConceptId: "cnc_dep",
        relationType: "prerequisite",
        weight: 1.2,
        createdAt: now,
      })
      .run();

    // Repeated high-confidence failures on prerequisite & downstream
    db.insert(schema.learningEvidenceEvents)
      .values([
        {
          id: "ev_1",
          conceptId: "cnc_pre",
          documentId: "d_1",
          courseId: "c_1",
          eventType: "quiz_item",
          assisted: 0,
          confidenceLevel: 3,
          outcomeScore: 0.1,
          transferScope: "near",
          createdAt: now - 4 * day,
        },
        {
          id: "ev_2",
          conceptId: "cnc_dep",
          documentId: "d_2",
          courseId: "c_2",
          eventType: "transfer_probe",
          assisted: 0,
          confidenceLevel: 3,
          outcomeScore: 0.2,
          transferScope: "far",
          createdAt: now - 1 * day,
        },
      ])
      .run();

    db.insert(schema.misconceptions)
      .values({
        id: "misc_1",
        conceptId: "cnc_pre",
        documentId: "d_1",
        patternSummary: "Skips the base case boundary condition n=0",
        sourceType: "quiz",
        severity: "high",
        status: "active",
        occurrences: 3,
        lastSeenAt: now,
        createdAt: now,
      })
      .run();

    // Cross-course canonical linker unites Mathematical Induction across d_1/c_1 and d_2/c_2
    const syncRes = syncLongitudinalCanonicalConcepts();
    expect(syncRes.canonicalCount).toBe(2);
    expect(syncRes.linkedConceptsCount).toBe(3);

    const diag = evaluateLongitudinalLearnerModel({
      engineId: graphBayesianV2Engine.id,
      nowMs: now,
    });
    expect(diag.snapshot.missingPrerequisites.length).toBeGreaterThanOrEqual(1);
    expect(diag.snapshot.missingPrerequisites[0].prerequisiteConceptId).toBe(
      "cnc_pre"
    );
    expect(diag.snapshot.illusionConcepts.length).toBeGreaterThanOrEqual(1);
    expect(diag.snapshot.recurringErrors[0].category).toBe(
      "boundary_condition_miss"
    );
    expect(
      diag.canonicalConcepts.some(
        (c) => c.slug === "mathematical-induction" && c.documentCount === 2 && c.courseCount === 2
      )
    ).toBe(true);

    // Anonymized research export must NOT leak raw document titles or IDs
    const anon = exportAnonymizedEventStream("unit-test-salt");
    expect(anon.eventCount).toBe(2);
    expect(anon.eventsJsonl).not.toContain("Discrete Math Secret Title");
    expect(anon.eventsJsonl).not.toContain("cnc_pre");
  });

  it("classifies bilingual cognitive errors and benchmarks Graph-Bayesian v2 ahead of v1", () => {
    expect(
      classifyMisconceptionCategory({
        patternSummary: "Nhầm lẫn giữa LIFO và FIFO",
      })
    ).toBe("confusable_swap");
    expect(
      classifyMisconceptionCategory({
        patternSummary: "Đảo ngược quan hệ nhân quả trong tương quan",
      })
    ).toBe("causal_reversal");

    const report = benchmarkLearnerEngines(
      ["heuristic-v1", "graph-bayesian-v2"],
      42
    );
    const v1 = report.results.find((r) => r.engineId === "heuristic-v1")!;
    const v2 = report.results.find((r) => r.engineId === "graph-bayesian-v2")!;

    expect(v2.aucRoc).toBeGreaterThanOrEqual(0.75);
    expect(v2.prereqRootCauseRecall).toBe(1);
    expect(v2.prereqRootCauseRecall).toBeGreaterThan(v1.prereqRootCauseRecall);
  });
});
