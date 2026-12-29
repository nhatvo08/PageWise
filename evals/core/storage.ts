import fs from "node:fs";
import path from "node:path";
import { compareAgainstBaseline } from "./scoring";
import { PILLAR_ORDER } from "../config";
import type {
  BaselineFile,
  EvalRunReport,
  EvalTier,
  HistoryRecord,
  PillarId,
} from "./types";

export function baselinePath(rootDir: string): string {
  return path.join(rootDir, "evals", "baseline.json");
}

export function historyPath(rootDir: string): string {
  return path.join(rootDir, "evals", "history.jsonl");
}

export function resultsDir(rootDir: string): string {
  return path.join(rootDir, ".eval-results");
}

export function loadBaseline(rootDir: string): BaselineFile | null {
  const file = baselinePath(rootDir);
  if (!fs.existsSync(file)) return null;
  try {
    const baseline = JSON.parse(fs.readFileSync(file, "utf8")) as BaselineFile;
    if (baseline.schemaVersion !== 1 || !baseline.metrics || !Object.keys(baseline.metrics).length ||
        Object.values(baseline.metrics).some(m => !Number.isFinite(m.value))) throw new Error();
    return baseline;
  } catch {
    throw new Error("Invalid eval baseline. Restore the verified baseline before running comparisons.");
  }
}

export function saveRunReport(
  rootDir: string,
  report: EvalRunReport,
  markdown: string
): { jsonPath: string; mdPath: string; archivePath: string } {
  const dir = resultsDir(rootDir);
  const runsDir = path.join(dir, "runs");
  fs.mkdirSync(runsDir, { recursive: true });

  const jsonPath = path.join(dir, `latest-${report.tier}.json`);
  const mdPath = path.join(dir, `latest-${report.tier}.md`);
  const archivePath = path.join(runsDir, `${report.runId}-${report.tier}.json`);

  const jsonContent = JSON.stringify(report, null, 2) + "\n";
  fs.writeFileSync(jsonPath, jsonContent, "utf8");
  fs.writeFileSync(mdPath, markdown, "utf8");
  fs.writeFileSync(archivePath, jsonContent, "utf8");

  return { jsonPath, mdPath, archivePath };
}

export function loadLatestReport(
  rootDir: string,
  tier: EvalTier
): EvalRunReport | null {
  const file = path.join(resultsDir(rootDir), `latest-${tier}.json`);
  if (!fs.existsSync(file)) return null;
  try {
    return JSON.parse(fs.readFileSync(file, "utf8")) as EvalRunReport;
  } catch {
    return null;
  }
}

export function modelComparison(rootDir: string) {
  const folder = path.join(resultsDir(rootDir), "runs");
  const rows: Record<string, unknown>[] = [];
  if (!fs.existsSync(folder)) return rows;
  for (const file of fs.readdirSync(folder).filter(f => /-(deep|nightly|release)\.json$/.test(f)).sort().reverse()) {
    const report = JSON.parse(fs.readFileSync(path.join(folder, file), "utf8")) as EvalRunReport;
    const live = report.pillars.ai_quality?.suites.find(s => s.suiteId === "ai-live-llm");
    if (!live?.details?.model) continue;
    const metric = (name: string) => live.metrics.find(m => m.id === "ai.live." + name)?.value ?? null;
    for (const group of ["all", "rag_qa", "quiz_gen", "flashcard_gen", "agent", "concept_graph", "vi", "en"]) {
      rows.push({ run: report.runId, tier: report.tier, model: live.details.model, judge: live.details.judge ?? null,
        status: live.status, group, n: metric(group + ".samples"), success: metric(group + ".success"),
        tokens: metric(group + ".tokens"), ms: metric(group + ".duration"), usdPerSuccess: metric(group + ".cost_per_success") });
    }
  }
  return rows;
}

export function promoteBaseline(
  rootDir: string,
  report: EvalRunReport
): { baseline: BaselineFile; historyRecord: HistoryRecord } {
  if (report.status !== "pass" || report.baselineDisabled !== false || !report.coverage || report.coverage.partial || report.coverage.missing.length) {
    throw new Error("Baseline promotion requires a complete passing report.");
  }
  const existing = loadBaseline(rootDir);
  const suites = PILLAR_ORDER.flatMap(id => report.pillars[id].suites);
  const comparison = compareAgainstBaseline(suites, existing);
  if (comparison.regressionFailures.length || comparison.regressionWarnings.length) {
    throw new Error("Report has regressed against the current baseline. Run the full tier again.");
  }
  const mergedMetrics = { ...(existing?.metrics ?? {}) };
  const mergedPillarScores: Partial<Record<PillarId, number>> = {
    ...(existing?.pillarScores ?? {}),
  };

  for (const pillarId of PILLAR_ORDER) {
    const p = report.pillars[pillarId];
    if (p.status !== "skip" && p.score !== null) {
      mergedPillarScores[pillarId] = p.score;
    }
    for (const suite of p.suites) {
      if (suite.status === "skip") continue;
      for (const m of suite.metrics) {
        mergedMetrics[m.id] = {
          pillar: pillarId,
          label: m.label,
          value: m.value,
          unit: m.unit,
          direction: m.direction,
        };
      }
    }
  }

  const tierSet = new Set<EvalTier>(existing?.tierCoverage ?? []);
  tierSet.add(report.tier);

  const baseline: BaselineFile = {
    schemaVersion: 1,
    updatedAt: report.timestamp,
    gitCommit: report.gitCommit,
    gitBranch: report.gitBranch,
    tierCoverage: Array.from(tierSet),
    overallScore: report.overallScore,
    pillarScores: mergedPillarScores,
    metrics: mergedMetrics,
  };

  fs.mkdirSync(path.dirname(baselinePath(rootDir)), { recursive: true });
  fs.writeFileSync(
    baselinePath(rootDir),
    JSON.stringify(baseline, null, 2) + "\n",
    "utf8"
  );

  const keyMetricIds = [
    "eng.vitest.passed",
    "eng.lint.warnings",
    "eng.arch.oversized_files",
    "codebase.dead_files",
    "codebase.unused_value_exports",
    "codebase.runtime_cycles",
    "codebase.duplication_percent",
    "codebase.bloated_functions",
    "codebase.high_complexity_functions",
    "codebase.total_src_loc",
    "ai.rag.recall_at_5",
    "ai.rag.mrr",
    "ai.rag.grounded_anchor_rate",
    "ai.office_qa.pass_rate",
    "perf.canvas.pan_culling_ms",
    "perf.rag.query_p95_ms",
    "perf.bundle.static_js_kb",
    "ux.a11y.critical_serious_violations",
  ];
  keyMetricIds.push(...Object.keys(mergedMetrics).filter(id => mergedMetrics[id].direction !== "neutral"));
  const keyMetrics: Record<string, number> = {};
  for (const id of keyMetricIds) {
    if (mergedMetrics[id]) keyMetrics[id] = mergedMetrics[id].value;
  }

  const historyRecord: HistoryRecord = {
    timestamp: report.timestamp,
    gitCommit: report.gitCommit,
    gitBranch: report.gitBranch,
    tier: report.tier,
    status: report.status,
    overallScore: report.overallScore,
    pillarScores: mergedPillarScores,
    keyMetrics,
  };

  fs.appendFileSync(
    historyPath(rootDir),
    JSON.stringify(historyRecord) + "\n",
    "utf8"
  );

  return { baseline, historyRecord };
}
