import { RELEASE_MIN_SCORE, PILLAR_META, PILLAR_ORDER, TIER_ORDER } from "../config";
import type {
  BaselineFile,
  EvalRunContext,
  EvalRunReport,
  EvalSuiteResult,
  EvalTier,
  MetricDelta,
  PillarId,
  PillarSummary,
} from "./types";

export function shouldRunInTier(minTier: EvalTier, activeTier: EvalTier): boolean {
  if (activeTier === "longitudinal" || minTier === "longitudinal") return activeTier === minTier;
  return TIER_ORDER[minTier] <= TIER_ORDER[activeTier];
}

export function clampScore(value: number): number {
  if (!Number.isFinite(value)) return 0;
  return Number(Math.max(0, Math.min(100, value)).toFixed(1));
}

export function roundNum(value: number, decimals = 3): number {
  if (!Number.isFinite(value)) return 0;
  return Number(value.toFixed(decimals));
}

export function compareAgainstBaseline(
  suites: EvalSuiteResult[],
  baseline: BaselineFile | null
): {
  deltas: MetricDelta[];
  regressionFailures: string[];
  regressionWarnings: string[];
} {
  if (!baseline) {
    return { deltas: [], regressionFailures: [], regressionWarnings: [] };
  }

  const deltas: MetricDelta[] = [];
  const regressionFailures: string[] = [];
  const regressionWarnings: string[] = [];

  for (const suite of suites) {
    if (suite.status === "skip" || suite.status === "inconclusive") continue;
    for (const metric of suite.metrics) {
      const baseEntry = baseline.metrics[metric.id];
      if (!baseEntry) continue;

      const delta = roundNum(metric.value - baseEntry.value, 4);
      const deltaPercent =
        Math.abs(baseEntry.value) > 1e-9
          ? roundNum(((metric.value - baseEntry.value) / Math.abs(baseEntry.value)) * 100, 2)
          : null;

      let status: MetricDelta["status"] = "unchanged";
      let thresholdNote: string | undefined;

      if (metric.direction !== "neutral" && Math.abs(delta) > 1e-9) {
        const isWorse =
          (metric.direction === "higher" && delta < 0) ||
          (metric.direction === "lower" && delta > 0);

        if (!isWorse) {
          status = "improved";
        } else {
          const mode = metric.deltaMode ?? "absolute";
          const withinNoiseFloor =
            mode === "percent" &&
            metric.minAbsDelta !== undefined &&
            Math.abs(delta) < metric.minAbsDelta;
          const magnitude =
            mode === "percent"
              ? deltaPercent !== null
                ? Math.abs(deltaPercent)
                : Math.abs(delta)
              : Math.abs(delta);

          if (!withinNoiseFloor && metric.failDelta !== undefined && magnitude > metric.failDelta) {
            status = "regressed";
            thresholdNote = `exceeded failDelta (${metric.failDelta}${mode === "percent" ? "%" : metric.unit ? " " + metric.unit : ""})`;
            regressionFailures.push(
              `${metric.label} (${metric.id}): ${baseEntry.value} -> ${metric.value} ${metric.unit} (${thresholdNote})`
            );
          } else if (!withinNoiseFloor && metric.warnDelta !== undefined && magnitude > metric.warnDelta) {
            status = "warn";
            thresholdNote = `exceeded warnDelta (${metric.warnDelta}${mode === "percent" ? "%" : metric.unit ? " " + metric.unit : ""})`;
            regressionWarnings.push(
              `${metric.label} (${metric.id}): ${baseEntry.value} -> ${metric.value} ${metric.unit} (${thresholdNote})`
            );
          }
        }
      }

      deltas.push({
        metricId: metric.id,
        pillar: suite.pillar,
        label: metric.label,
        unit: metric.unit,
        baseline: baseEntry.value,
        current: metric.value,
        delta,
        deltaPercent,
        direction: metric.direction,
        status,
        thresholdNote,
      });
    }
  }

  return { deltas, regressionFailures, regressionWarnings };
}

export function aggregateReport(params: {
  ctx: EvalRunContext;
  suites: EvalSuiteResult[];
  baseline: BaselineFile | null;
  gitInfo: { commit: string; branch: string; dirty: boolean };
  totalDurationMs: number;
}): EvalRunReport {
  const { ctx, suites, baseline, gitInfo, totalDurationMs } = params;

  const pillars = {} as Record<PillarId, PillarSummary>;
  const hardGateFailures: string[] = [];

  const planned = suites.filter(s => shouldRunInTier(s.minTier, ctx.tier));
  const missing = planned.filter(s => s.status === "skip" || s.status === "inconclusive"
    || s.gates.some(g => g.skipped) || (!s.metrics.length && !s.gates.length));
  for (const pillarId of PILLAR_ORDER) {
    const meta = PILLAR_META[pillarId];
    const pSuites = suites.filter((s) => s.pillar === pillarId);
    const activeSuites = pSuites.filter((s) => s.status !== "skip");

    let hardPassed = 0;
    let hardTotal = 0;
    let softPassed = 0;
    let softTotal = 0;

    for (const s of activeSuites) {
      for (const g of s.gates) {
        if (g.skipped) continue;
        if (g.severity === "hard") {
          hardTotal += 1;
          if (g.passed) hardPassed += 1;
          else {
            hardGateFailures.push(
              `[${meta.shortLabel} / ${s.suiteId}] ${g.label}${g.details ? `: ${g.details}` : ""}`
            );
          }
        } else {
          softTotal += 1;
          if (g.passed) softPassed += 1;
        }
      }
    }

    const scoredSuites = activeSuites.filter(s => s.score !== null && !missing.includes(s));
    const score =
      scoredSuites.length > 0
        ? clampScore(
            scoredSuites.reduce((acc, s) => acc + (s.score ?? 0), 0) /
              scoredSuites.length
          )
        : null;

    const anyFailed =
      activeSuites.some((s) => s.status === "fail") || hardPassed < hardTotal;
    const status: PillarSummary["status"] =
      anyFailed ? "fail" : missing.some(s => s.pillar === pillarId) ? "inconclusive"
        : activeSuites.length === 0 ? "skip"
        : softPassed < softTotal || activeSuites.some(s => s.status === "warn") ? "warn" : "pass";

    pillars[pillarId] = {
      pillar: pillarId,
      label: meta.label,
      weight: meta.weight,
      status,
      score,
      hardGatesPassed: hardPassed,
      hardGatesTotal: hardTotal,
      softGatesPassed: softPassed,
      softGatesTotal: softTotal,
      durationMs: pSuites.reduce((sum, s) => sum + s.durationMs, 0),
      suites: pSuites,
    };
  }

  const { deltas, regressionFailures, regressionWarnings } = ctx.noBaseline
    ? { deltas: [], regressionFailures: [], regressionWarnings: [] }
    : compareAgainstBaseline(suites, baseline);

  // Weighted average across active scored pillars (normalized to active weights)
  let weightSum = 0;
  let weightedScore = 0;
  for (const pillarId of PILLAR_ORDER) {
    const p = pillars[pillarId];
    if (p.score !== null && p.status !== "skip") {
      weightSum += p.weight;
      weightedScore += p.score * p.weight;
    }
  }
  const overallScore =
    weightSum > 0 ? clampScore(weightedScore / weightSum) : null;

  const coverage = {
    planned: planned.length,
    completed: planned.length - missing.length,
    partial: Boolean(ctx.selectedPillars || ctx.selectedSuites),
    outOfTier: suites.filter(s => !planned.includes(s)).map(s => s.suiteId),
    missing: missing.map(s => s.suiteId),
    skippedGates: planned.flatMap(s => s.gates.filter(g => g.skipped).map(g => g.id)),
    unbaselined: planned.flatMap(s => s.metrics.filter(m => !baseline?.metrics[m.id]).map(m => m.id)),
    scoredWeight: roundNum(weightSum),
  };
  for (const d of deltas) {
    const p = pillars[d.pillar];
    if (d.status === "regressed") p.status = "fail";
    if (d.status === "warn" && p.status === "pass") p.status = "warn";
  }
  const release = ctx.tier === "release";
  const insufficient = !planned.length || !!missing.length ||
    (release && (coverage.partial || !baseline || ctx.noBaseline || coverage.scoredWeight < 1));
  if (release && !insufficient && overallScore !== null && overallScore < RELEASE_MIN_SCORE) {
    hardGateFailures.push(`Release quality score ${overallScore} < ${RELEASE_MIN_SCORE}`);
  }
  const warning = regressionWarnings.length || PILLAR_ORDER.some(id => pillars[id].status === "warn");
  const overallFailed =
    hardGateFailures.length > 0 ||
    regressionFailures.length > 0 ||
    PILLAR_ORDER.some((id) => pillars[id].status === "fail");

  return {
    schemaVersion: 1,
    runId: ctx.runId,
    timestamp: new Date().toISOString(),
    gitCommit: gitInfo.commit,
    gitBranch: gitInfo.branch,
    gitDirty: gitInfo.dirty,
    nodeVersion: process.version,
    platform: `${process.platform}-${process.arch}`,
    tier: ctx.tier,
    status: overallFailed ? "fail" : insufficient ? "inconclusive" : warning ? "warn" : "pass",
    coverage,
    overallScore,
    durationMs: totalDurationMs,
    hardGateFailures,
    regressionFailures,
    regressionWarnings,
    pillars,
    deltas,
    baselineCommit: baseline?.gitCommit ?? null,
    baselineDisabled: !!ctx.noBaseline,
  };
}
