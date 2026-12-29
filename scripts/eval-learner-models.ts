/**
 * Standalone Research Benchmark CLI for PageWise Longitudinal Learner Models.
 * Usage: npx tsx scripts/eval-learner-models.ts [seed]
 */
import { benchmarkLearnerEngines } from "../src/features/concepts/research-replay";

const seed = Number(process.argv[2]) || 42;
const report = benchmarkLearnerEngines(undefined, seed);

console.log(
  `\nPageWise Learner Model Benchmark (seed=${report.seed}, cohort=${report.cohortSize}, events=${report.totalEventsEvaluated})\n`
);
console.table(
  report.results.map((r) => ({
    Engine: `${r.engineId} (v${r.engineVersion})`,
    Predictions: r.predictionsCount,
    "AUC-ROC": r.aucRoc,
    "Brier (lower=better)": r.brierScore,
    "ECE (lower=better)": r.ece,
    "Prereq Recall": r.prereqRootCauseRecall,
  }))
);
