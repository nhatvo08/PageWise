import { describe, expect, it } from "vitest";
import { PILLAR_META, PILLAR_ORDER } from "../evals/config";
import { childEnvironment, aggregateReport, formatMarkdownReport, shouldRunInTier, type EvalSuiteResult, type EvalTier } from "../evals/core";
import { goldenCorpus } from "../evals/datasets/benchmark";
import { studySchema } from "../evals/datasets/studies";
import { gradeAnswer, rankMetrics } from "../evals/suites/pipeline";
import { atomicCard, validOptions } from "../evals/suites/materials";
import { auc } from "../evals/suites/longitudinal";
import { computeNextConceptState } from "@/features/concepts/server";
import { masteryTests, retentionTests } from "../evals/suites/mutation";
import { computeDelayedRetention } from "@/lib/learning/retention";

const suite: EvalSuiteResult = { suiteId: "sample", name: "sample", minTier: "quick",
  pillar: "engineering", score: 100, durationMs: 1, status: "pass",
  gates: [{ id: "gate", label: "test", severity: "hard", passed: true }], metrics: [] };

function report(tier: EvalTier, suites: EvalSuiteResult[]) {
  return aggregateReport({ ctx: { rootDir: ".", outDir: ".", runId: "id", verbose: false, tier },
    suites, baseline: null, gitInfo: { dirty: false, branch: "test", commit: "test" }, totalDurationMs: 2 });
}

describe("Evidence and scope", () => {
  it("isolates eval secrets from child tasks", () => {
    const env = childEnvironment({ EVAL_LLM_API_KEY: "dummy", EVAL_JUDGE_API_KEY: "dummy", EVAL_UX_FILE: "dummy" });
    expect(Object.keys(env).some(key => /^EVAL_(LLM|JUDGE|UX)_/i.test(key))).toBe(false);
  });
  it("normalizes weights and keeps longitudinal data outside release", () => {
    expect(Object.values(PILLAR_META)).toHaveLength(10);
    expect(Object.values(PILLAR_META).reduce((s,p) => s+p.weight, 0)).toBeCloseTo(1);
    expect(shouldRunInTier("deep", "nightly")).toBe(true);
    expect(shouldRunInTier("nightly", "release")).toBe(true);
    expect(shouldRunInTier("longitudinal", "release")).toBe(false);
    expect(shouldRunInTier("quick", "longitudinal")).toBe(false);
  });
  it("requires complete release evidence before applying the quality floor", () => {
    const check = (score: number, partial = false) => aggregateReport({
      ctx: { rootDir: ".", outDir: ".", runId: "id", verbose: false, tier: "release",
        selectedPillars: partial ? new Set(PILLAR_ORDER) : undefined },
      suites: PILLAR_ORDER.map(pillar => ({ ...suite, suiteId: pillar, pillar, score })),
      baseline: { schemaVersion: 1, updatedAt: "", gitCommit: "test", gitBranch: "test",
        tierCoverage: ["standard"], overallScore: 100, metrics: {}, pillarScores: {} },
      gitInfo: { dirty: false, branch: "test", commit: "test" }, totalDurationMs: 2,
    });
    expect(check(90).status).toBe("pass");
    expect(check(89).status).toBe("fail");
    expect(check(100, true).status).toBe("inconclusive");
  });
  it("does not confuse out-of-tier with missing evidence", () => {
    const live = { ...suite, suiteId: "live", minTier: "deep" as const, status: "skip" as const, score: null };
    expect(report("quick", [suite, live]).status).toBe("pass");
    const deep = report("deep", [suite, live]);
    expect(deep.status).toBe("inconclusive");
    expect(deep.coverage.completed).toBe(1);
    expect(deep.pillars.engineering.status).toBe("inconclusive");
    expect(deep.pillars.engineering.score).toBe(100);
    expect(report("deep", [live]).pillars.engineering.status).toBe("inconclusive");
    expect(report("quick", [live]).pillars.engineering.status).toBe("skip");
    expect(report("quick", [{ ...suite, gates: [] }]).overallScore).toBeNull();
    expect(formatMarkdownReport(deep)).toContain("INCONCLUSIVE");
    expect(report("quick", []).status).toBe("inconclusive");
    expect(report("release", [suite]).status).toBe("inconclusive");
  });
  it("gives hard failures precedence and exposes skipped gates", () => {
    const gate = { ...suite.gates[0], passed: false };
    expect(report("quick", [{ ...suite, gates: [gate] }]).status).toBe("fail");
    expect(report("quick", [{ ...suite, gates: [{ ...gate, skipped: true }] }]).status).toBe("inconclusive");
    expect(report("quick", [{ ...suite, gates: [{ ...gate, severity: "soft" }] }]).status).toBe("warn");
  });
  it("keeps held-out experiments separate and all questions unique", () => {
    const all = goldenCorpus("release").flatMap(c => c.questions);
    expect(new Set(all.map(q => q.id)).size).toBe(1600);
    expect(new Set(all.map(q => q.question)).size).toBe(1600);
    expect(all.filter(q => q.category === "cross")).toHaveLength(200);
    expect(goldenCorpus("nightly").flatMap(c => c.questions).some(q => q.split === "holdout")).toBe(false);
  });
  it("separates correct answers from unsupported claims and wrong citations", () => {
    const { questions, sources } = goldenCorpus("quick")[0];
    const q = questions[0];
    const hits = sources.map(s => ({ id: s.id, content: s.body, anchor: s.body }));
    const result = gradeAnswer(q, { text: q.expectedAnswer, citations: ["wrong"] }, hits);
    expect(result.correct).toBe(true);
    expect(result.citationCorrect).toBe(false);
    expect(result.faithful).toBe(false);
    expect(rankMetrics(q, Array(5).fill(hits[0])).precision).toBe(.2);
    expect(rankMetrics(q, hits).ndcg).toBe(1);
    expect(rankMetrics(q, []).mrr).toBe(0);
  });
  it("rejects non-atomic and ambiguous learning items", () => {
    expect(atomicCard("What? Why?", "A", "What", "A")).toBe(false);
    expect(validOptions(["A", "A", "B"], "A", "A", "A")).toBe(false);
  });
  it("detects boundary mutants in actual retention logic", () => {
    expect(masteryTests(computeNextConceptState)).toBe(true);
    expect(masteryTests((state, event, issues, now) =>
      computeNextConceptState(state, { ...event, assisted: false }, issues, now))).toBe(false);
    expect(retentionTests(computeDelayedRetention)).toBe(true);
    expect(retentionTests((...args) => ({ ...computeDelayedRetention(...args), rate: 100 }))).toBe(false);
  });
  it("rejects unidentified consent, private fields and single-class AUC", () => {
    expect(studySchema.safeParse({ profiles: [] }).success).toBe(false);
    expect(studySchema.safeParse({ profiles: [], consent: true, source: "observed", name: "private" }).success).toBe(false);
    const positive = { prediction: .5, correct: true };
    expect(auc([positive])).toBeNull();
    expect(auc([positive, { ...positive, correct: false }])).toBe(.5);
    expect(auc([positive, { prediction: .1, correct: false }])).toBe(1);
  });
});
