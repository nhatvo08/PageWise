import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { afterEach, beforeEach, describe, expect, it } from "vitest";
import {
  aggregateReport,
  compareAgainstBaseline,
  formatMarkdownReport,
  loadBaseline,
  promoteBaseline,
  shouldRunInTier,
  type BaselineFile,
  type EvalSuiteResult,
} from "../evals/core";

let tmpRoot: string;

beforeEach(() => {
  tmpRoot = fs.mkdtempSync(path.join(os.tmpdir(), "pw-eval-core-test-"));
});

afterEach(() => {
  fs.rmSync(tmpRoot, { recursive: true, force: true });
});

describe("Unified Eval Core", () => {
  it("enforces tier hierarchy correctly", () => {
    expect(shouldRunInTier("quick", "quick")).toBe(true);
    expect(shouldRunInTier("standard", "quick")).toBe(false);
    expect(shouldRunInTier("standard", "standard")).toBe(true);
    expect(shouldRunInTier("deep", "standard")).toBe(false);
    expect(shouldRunInTier("deep", "deep")).toBe(true);
  });

  it("fails overall status when any hard gate fails even with high score", () => {
    const suites: EvalSuiteResult[] = [
      {
        suiteId: "ai-quality-offline",
        name: "AI Offline",
        pillar: "ai_quality",
        minTier: "quick",
        status: "fail",
        durationMs: 120,
        score: 92,
        metrics: [],
        gates: [
          {
            id: "ai.rag.recall",
            label: "Recall@5 >= 0.9",
            passed: false,
            severity: "hard",
            details: "0.82",
          },
        ],
      },
    ];

    const report = aggregateReport({
      ctx: {
        rootDir: tmpRoot,
        tier: "quick",
        runId: "test-run-1",
        outDir: path.join(tmpRoot, ".eval-results"),
        verbose: false,
      },
      suites,
      baseline: null,
      gitInfo: { commit: "abc1234", branch: "main", dirty: false },
      totalDurationMs: 120,
    });

    expect(report.status).toBe("fail");
    expect(report.hardGateFailures).toHaveLength(1);
    expect(report.pillars.ai_quality.status).toBe("fail");
    expect(report.pillars.ai_quality.score).toBe(92);
  });

  it("detects baseline regressions and improvements accurately", () => {
    const baseline: BaselineFile = {
      schemaVersion: 1,
      updatedAt: "2026-01-01T00:00:00.000Z",
      gitCommit: "base001",
      gitBranch: "main",
      tierCoverage: ["quick"],
      overallScore: 95,
      pillarScores: { ai_quality: 98, performance: 92 },
      metrics: {
        "ai.rag.recall_at_5": {
          pillar: "ai_quality",
          label: "RAG Recall@5",
          value: 0.96,
          unit: "ratio",
          direction: "higher",
        },
        "perf.rag.query_p95_ms": {
          pillar: "performance",
          label: "RAG Query Latency (p95)",
          value: 10,
          unit: "ms",
          direction: "lower",
        },
      },
    };

    const suites: EvalSuiteResult[] = [
      {
        suiteId: "ai-quality-offline",
        name: "AI Offline",
        pillar: "ai_quality",
        minTier: "quick",
        status: "pass",
        durationMs: 50,
        score: 90,
        gates: [],
        metrics: [
          {
            id: "ai.rag.recall_at_5",
            label: "RAG Recall@5",
            value: 0.88,
            unit: "ratio",
            direction: "higher",
            deltaMode: "absolute",
            warnDelta: 0.02,
            failDelta: 0.05,
          },
        ],
      },
      {
        suiteId: "performance-micro",
        name: "Perf Micro",
        pillar: "performance",
        minTier: "quick",
        status: "pass",
        durationMs: 50,
        score: 96,
        gates: [],
        metrics: [
          {
            id: "perf.rag.query_p95_ms",
            label: "RAG Query Latency (p95)",
            value: 7,
            unit: "ms",
            direction: "lower",
            deltaMode: "percent",
            warnDelta: 30,
            failDelta: 80,
          },
        ],
      },
    ];

    const { deltas, regressionFailures, regressionWarnings } =
      compareAgainstBaseline(suites, baseline);

    expect(regressionFailures).toHaveLength(1);
    expect(regressionWarnings).toHaveLength(0);
    expect(deltas.find((d) => d.metricId === "ai.rag.recall_at_5")?.status).toBe(
      "regressed"
    );
    expect(
      deltas.find((d) => d.metricId === "perf.rag.query_p95_ms")?.status
    ).toBe("improved");
  });

  it("ignores sub-millisecond timing jitter below minAbsDelta noise floor while still flagging real regressions", () => {
    const baseline: BaselineFile = {
      schemaVersion: 1,
      updatedAt: "2026-01-01T00:00:00.000Z",
      gitCommit: "base001",
      gitBranch: "main",
      tierCoverage: ["quick"],
      overallScore: 100,
      pillarScores: { performance: 100 },
      metrics: {
        "perf.rag.query_p95_ms": {
          pillar: "performance",
          label: "RAG Query Latency (p95)",
          value: 0.62,
          unit: "ms",
          direction: "lower",
        },
        "perf.api.ttfb_p95_ms": {
          pillar: "performance",
          label: "Local API TTFB (p95)",
          value: 10,
          unit: "ms",
          direction: "lower",
        },
      },
    };

    const suites: EvalSuiteResult[] = [
      {
        suiteId: "performance-micro",
        name: "Perf Micro",
        pillar: "performance",
        minTier: "quick",
        status: "pass",
        durationMs: 40,
        score: 100,
        gates: [],
        metrics: [
          {
            id: "perf.rag.query_p95_ms",
            label: "RAG Query Latency (p95)",
            value: 2.85,
            unit: "ms",
            direction: "lower",
            deltaMode: "percent",
            warnDelta: 40,
            failDelta: 100,
            minAbsDelta: 5,
          },
          {
            id: "perf.api.ttfb_p95_ms",
            label: "Local API TTFB (p95)",
            value: 45,
            unit: "ms",
            direction: "lower",
            deltaMode: "percent",
            warnDelta: 35,
            failDelta: 100,
            minAbsDelta: 20,
          },
        ],
      },
    ];

    const { deltas, regressionFailures, regressionWarnings } =
      compareAgainstBaseline(suites, baseline);

    expect(
      deltas.find((d) => d.metricId === "perf.rag.query_p95_ms")?.status
    ).toBe("unchanged");
    expect(
      deltas.find((d) => d.metricId === "perf.api.ttfb_p95_ms")?.status
    ).toBe("regressed");
    expect(regressionFailures).toHaveLength(1);
    expect(regressionWarnings).toHaveLength(0);
  });

  it("promotes passing report into baseline.json and appends history.jsonl", () => {
    const report = aggregateReport({
      ctx: {
        rootDir: tmpRoot,
        tier: "quick",
        runId: "test-run-2",
        outDir: path.join(tmpRoot, ".eval-results"),
        verbose: false,
      },
      suites: [
        {
          suiteId: "ai-quality-offline",
          name: "AI Offline",
          pillar: "ai_quality",
          minTier: "quick",
          status: "pass",
          durationMs: 100,
          score: 98.5,
          gates: [
            { id: "g1", label: "Gate 1", passed: true, severity: "hard" },
          ],
          metrics: [
            {
              id: "ai.rag.recall_at_5",
              label: "RAG Recall@5",
              value: 1,
              unit: "ratio",
              direction: "higher",
            },
          ],
        },
      ],
      baseline: null,
      gitInfo: { commit: "def5678", branch: "main", dirty: false },
      totalDurationMs: 100,
    });

    expect(() => promoteBaseline(tmpRoot, { ...report, baselineDisabled: true }))
      .toThrow("complete passing report");
    promoteBaseline(tmpRoot, report);
    const loaded = loadBaseline(tmpRoot);
    expect(loaded?.gitCommit).toBe("def5678");
    expect(loaded?.metrics["ai.rag.recall_at_5"]?.value).toBe(1);

    const historyLines = fs
      .readFileSync(path.join(tmpRoot, "evals", "history.jsonl"), "utf8")
      .trim()
      .split("\n");
    expect(historyLines).toHaveLength(1);
    expect(formatMarkdownReport(report)).toContain("PageWise Unified Eval Report");
  });
});
