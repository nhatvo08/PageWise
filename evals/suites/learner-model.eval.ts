import {
  benchmarkLearnerEngines,
  classifyMisconceptionCategory,
} from "../../src/features/concepts/server";
import { clampScore, type EvalGate, type EvalMetric, type EvalSuite } from "../core";

export const learnerModelSuite: EvalSuite = {
  id: "learner-model",
  name: "Longitudinal Learner Model v2 & Research Replay Benchmark",
  pillar: "learning",
  minTier: "quick",
  description:
    "Benchmarks Graph-Bayesian v2 vs Heuristic v1 on synthetic longitudinal cohorts (AUC-ROC, Brier, ECE, prerequisite root-cause recall) and bilingual error taxonomy.",

  async run() {
    const start = performance.now();
    const report = benchmarkLearnerEngines(
      ["heuristic-v1", "graph-bayesian-v2"],
      42
    );
    const v1 = report.results.find((r) => r.engineId === "heuristic-v1");
    const v2 = report.results.find((r) => r.engineId === "graph-bayesian-v2");

    const gates: EvalGate[] = [];
    const metrics: EvalMetric[] = [];

    const aucOk = Boolean(v2 && v2.aucRoc >= 0.75);
    gates.push({
      id: "learner_model.v2_auc_roc",
      label: "Graph-Bayesian v2 AUC-ROC >= 0.75 on synthetic longitudinal cohort",
      passed: aucOk,
      severity: "hard",
      details: v2 ? `v2=${v2.aucRoc}, v1=${v1?.aucRoc ?? 0}` : "Missing v2",
    });

    const prereqOk = Boolean(
      v2 && v1 && v2.prereqRootCauseRecall >= 0.9 && v2.prereqRootCauseRecall > v1.prereqRootCauseRecall
    );
    gates.push({
      id: "learner_model.v2_prereq_root_cause",
      label: "Graph-Bayesian v2 detects missing prerequisite root causes (>= 0.90)",
      passed: prereqOk,
      severity: "hard",
      details: v2
        ? `v2 recall=${v2.prereqRootCauseRecall}, v1 recall=${v1?.prereqRootCauseRecall ?? 0}`
        : "Missing v2",
    });

    const taxonomyOk =
      classifyMisconceptionCategory({ patternSummary: "Misses base case edge condition" }) ===
        "boundary_condition_miss" &&
      classifyMisconceptionCategory({ patternSummary: "Nhầm lẫn hai khái niệm" }) ===
        "confusable_swap";
    gates.push({
      id: "learner_model.bilingual_error_taxonomy",
      label: "Bilingual cognitive error taxonomy classifies VI/EN patterns",
      passed: taxonomyOk,
      severity: "hard",
    });

    if (v2) {
      metrics.push(
        {
          id: "learner_model.v2.auc_roc",
          label: "Learner Model v2 AUC-ROC",
          value: v2.aucRoc,
          unit: "ratio",
          direction: "higher",
          warnDelta: 0.03,
          failDelta: 0.05,
        },
        {
          id: "learner_model.v2.ece", label: "Expected Calibration Error", value: v2.ece,
          unit: "ratio", direction: "lower", warnDelta: .03, failDelta: .05,
        },
        {
          id: "learner_model.v2.brier",
          label: "Learner Model v2 Brier Score",
          value: v2.brierScore,
          unit: "score",
          direction: "lower",
          warnDelta: 0.03,
          failDelta: 0.05,
        },
        {
          id: "learner_model.v2.prereq_recall",
          label: "Learner Model v2 Prerequisite Root-Cause Recall",
          value: v2.prereqRootCauseRecall,
          unit: "ratio",
          direction: "higher",
          warnDelta: 0.05,
          failDelta: 0.1,
        }
      );
    }

    const passedCount = gates.filter((g) => g.passed).length;
    const passRate = gates.length > 0 ? passedCount / gates.length : 0;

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
  },
};
