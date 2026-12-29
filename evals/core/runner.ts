import fs from "node:fs";
import path from "node:path";
import { getGitInfo } from "./exec";
import { formatMarkdownReport } from "./reporter";
import { aggregateReport, shouldRunInTier } from "./scoring";
import { loadBaseline, resultsDir, saveRunReport } from "./storage";
import type {
  EvalRunContext,
  EvalRunReport,
  EvalSuite,
  EvalSuiteResult,
  EvalTier,
  PillarId,
} from "./types";

export interface RunEvalsOptions {
  rootDir: string;
  tier: EvalTier;
  suites: EvalSuite[];
  selectedPillars?: Set<PillarId>;
  selectedSuites?: Set<string>;
  verbose?: boolean;
  noBaseline?: boolean;
  writeOutputs?: boolean;
}

export async function runEvalSuites(opts: RunEvalsOptions): Promise<{
  report: EvalRunReport;
  markdown: string;
  paths?: { jsonPath: string; mdPath: string; archivePath: string };
}> {
  const start = performance.now();
  const now = new Date();
  const runId = now.toISOString().replace(/[:.]/g, "-");
  const outDir = resultsDir(opts.rootDir);

  const ctx: EvalRunContext = {
    rootDir: opts.rootDir,
    tier: opts.tier,
    runId,
    outDir,
    verbose: opts.verbose ?? false,
    selectedPillars: opts.selectedPillars,
    selectedSuites: opts.selectedSuites,
    noBaseline: opts.noBaseline ?? false,
  };

  const results: EvalSuiteResult[] = [];

  for (const suite of opts.suites) {
    if (ctx.selectedPillars && !ctx.selectedPillars.has(suite.pillar)) {
      continue;
    }
    if (ctx.selectedSuites && !ctx.selectedSuites.has(suite.id)) {
      continue;
    }

    if (!shouldRunInTier(suite.minTier, ctx.tier)) {
      results.push({
        suiteId: suite.id,
        name: suite.name,
        pillar: suite.pillar,
        minTier: suite.minTier,
        status: "skip",
        durationMs: 0,
        score: null,
        metrics: [],
        gates: [],
        notes: [`Skipped in "${ctx.tier}" tier (requires "${suite.minTier}").`],
      });
      continue;
    }

    if (ctx.verbose) {
      console.log(`[eval] Running suite "${suite.id}" (${suite.pillar})...`);
    }

    const suiteStart = performance.now();
    try {
      const res = await suite.run(ctx);
      if (res.suiteId !== suite.id || res.pillar !== suite.pillar || res.minTier !== suite.minTier ||
          res.metrics.some(m => !Number.isFinite(m.value)) || (res.score !== null && !Number.isFinite(res.score))) {
        throw new Error("Invalid suite metadata or measurement");
      }
      if (res.gates.some(g => !g.skipped && !g.passed && g.severity === "hard")) res.status = "fail";
      else if (res.status === "pass" && res.gates.some(g => g.skipped)) res.status = "inconclusive";
      else if (res.status === "pass" && res.gates.some(g => !g.passed)) res.status = "warn";
      results.push(res);
      if (ctx.verbose) {
        console.log(
          `[eval] Suite "${suite.id}" finished: ${res.status.toUpperCase()} (score=${res.score ?? "N/A"}, ${res.durationMs}ms)`
        );
      }
    } catch (err) {
      const msg = err instanceof Error ? err.message : String(err);
      results.push({
        suiteId: suite.id,
        name: suite.name,
        pillar: suite.pillar,
        minTier: suite.minTier,
        status: "fail",
        durationMs: Math.round(performance.now() - suiteStart),
        score: 0,
        metrics: [],
        gates: [
          {
            id: `${suite.id}.unhandled_exception`,
            label: "Suite executed without unhandled error",
            passed: false,
            severity: "hard",
            details: msg,
          },
        ],
      });
    }
  }

  const gitInfo = await getGitInfo(opts.rootDir);
  const baseline = ctx.noBaseline ? null : loadBaseline(opts.rootDir);
  const report = aggregateReport({
    ctx,
    suites: results,
    baseline,
    gitInfo,
    totalDurationMs: Math.round(performance.now() - start),
  });
  const markdown = formatMarkdownReport(report);

  let paths: { jsonPath: string; mdPath: string; archivePath: string } | undefined;
  if (opts.writeOutputs !== false) {
    paths = saveRunReport(opts.rootDir, report, markdown);
  }

  if (process.env.GITHUB_STEP_SUMMARY) {
    try {
      fs.appendFileSync(
        path.resolve(process.env.GITHUB_STEP_SUMMARY),
        "\n" + markdown + "\n",
        "utf8"
      );
    } catch {
      // Non-fatal in local environments
    }
  }

  return { report, markdown, paths };
}
