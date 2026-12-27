#!/usr/bin/env tsx
import path from "node:path";
import { PILLAR_ORDER } from "./config";
import {
  compareAgainstBaseline,
  formatCliSummary,
  loadBaseline,
  loadLatestReport,
  promoteBaseline,
  runEvalSuites,
  type EvalTier,
  type PillarId,
} from "./core";
import { EVAL_SUITE_MANIFEST, loadEvalSuites } from "./suites/manifest";

const VALID_TIERS = new Set<EvalTier>(["quick", "standard", "deep"]);
const VALID_PILLARS = new Set<PillarId>(PILLAR_ORDER);
const VALID_SUITES = new Set<string>(EVAL_SUITE_MANIFEST.map((s) => s.id));

function parseArgs(argv: string[]) {
  const positionals: string[] = [];
  const flags = new Map<string, string | boolean>();

  for (const arg of argv) {
    if (arg.startsWith("--")) {
      const eq = arg.indexOf("=");
      if (eq !== -1) {
        flags.set(arg.slice(2, eq), arg.slice(eq + 1));
      } else {
        flags.set(arg.slice(2), true);
      }
    } else {
      positionals.push(arg);
    }
  }
  return { command: positionals[0] ?? "run", flags };
}

function getTier(flags: Map<string, string | boolean>): EvalTier {
  const raw = String(flags.get("tier") ?? "quick").toLowerCase() as EvalTier;
  if (!VALID_TIERS.has(raw)) {
    console.error(`[eval] Invalid --tier="${raw}". Use quick, standard, or deep.`);
    process.exit(2);
  }
  return raw;
}

function getPillars(flags: Map<string, string | boolean>): Set<PillarId> | undefined {
  const raw = flags.get("pillar");
  if (!raw || typeof raw !== "string") return undefined;
  const set = new Set<PillarId>();
  for (const part of raw.split(",").map((s) => s.trim()).filter(Boolean)) {
    if (!VALID_PILLARS.has(part as PillarId)) {
      console.error(
        `[eval] Invalid --pillar="${part}". Valid pillars: ${PILLAR_ORDER.join(", ")}`
      );
      process.exit(2);
    }
    set.add(part as PillarId);
  }
  return set.size > 0 ? set : undefined;
}

function getSuites(flags: Map<string, string | boolean>): Set<string> | undefined {
  const raw = flags.get("suite");
  if (!raw || typeof raw !== "string") return undefined;
  const set = new Set<string>();
  for (const part of raw.split(",").map((s) => s.trim()).filter(Boolean)) {
    if (!VALID_SUITES.has(part)) {
      console.error(
        `[eval] Invalid --suite="${part}". Valid suites: ${EVAL_SUITE_MANIFEST.map((s) => s.id).join(", ")}`
      );
      process.exit(2);
    }
    set.add(part);
  }
  return set.size > 0 ? set : undefined;
}

async function main() {
  const rootDir = process.cwd();
  const { command, flags } = parseArgs(process.argv.slice(2));

  if (flags.get("help") || command === "help") {
    console.log(`PageWise Unified Eval CLI

Usage:
  npm run eval:quick                             Run Quick tier (engineering + codebase audit + offline AI + perf micro)
  npm run eval:codebase                          Run Codebase Cleanliness & Anti-Bloat Audit only (~5-10s)
  npm run eval:standard                          Run Standard tier (Quick + build/E2E + runtime perf + UX/A11y)
  npm run eval:deep                              Run Deep tier (Standard + Live LLM + expanded UX matrix)
  npm run eval -- --tier=<t> [--pillar=p1,p2] [--suite=s1,s2] [--verbose] [--json] [--no-baseline] [--update-baseline]
  npm run eval:compare -- [--tier=quick|standard|deep]
  npm run eval:baseline:update -- [--tier=quick|standard|deep] [--run]
  npm run eval -- list                           List all registered eval suites
`);
    return;
  }

  if (command === "list") {
    console.log("Registered PageWise Eval Suites:\n");
    for (const s of EVAL_SUITE_MANIFEST) {
      console.log(
        `  - ${s.id.padEnd(22)} pillar=${s.pillar.padEnd(12)} minTier=${s.minTier.padEnd(9)} ${s.name}`
      );
    }
    return;
  }

  if (command === "compare") {
    const tier = getTier(flags);
    const latest = loadLatestReport(rootDir, tier);
    const baseline = loadBaseline(rootDir);
    if (!latest) {
      console.error(
        `[eval] No latest report found for tier "${tier}". Run \`npm run eval:${tier}\` first.`
      );
      process.exit(1);
    }
    if (!baseline) {
      console.error(
        "[eval] No evals/baseline.json found. Run `npm run eval:baseline:update` after a passing run."
      );
      process.exit(1);
    }
    const allSuites = PILLAR_ORDER.flatMap((p) => latest.pillars[p].suites);
    const { deltas, regressionFailures, regressionWarnings } =
      compareAgainstBaseline(allSuites, baseline);
    console.log(
      `Comparing latest "${tier}" run (${latest.gitCommit}) vs baseline (${baseline.gitCommit}):\n`
    );
    for (const d of deltas) {
      const sign = d.delta > 0 ? "+" : "";
      console.log(
        `  ${d.metricId.padEnd(38)} ${String(d.baseline).padStart(8)} -> ${String(d.current).padStart(8)} ${d.unit.padEnd(8)} (${sign}${d.delta}) [${d.status.toUpperCase()}]`
      );
    }
    if (regressionWarnings.length > 0) {
      console.log("\nWarnings:\n  - " + regressionWarnings.join("\n  - "));
    }
    if (regressionFailures.length > 0) {
      console.error("\nRegressions:\n  - " + regressionFailures.join("\n  - "));
      process.exit(1);
    }
    return;
  }

  if (command === "update-baseline") {
    const tier = getTier(flags);
    const shouldRun = Boolean(flags.get("run"));
    let report = shouldRun ? null : loadLatestReport(rootDir, tier);

    if (!report) {
      const suites = await loadEvalSuites();
      const res = await runEvalSuites({
        rootDir,
        tier,
        suites,
        verbose: Boolean(flags.get("verbose")),
        noBaseline: true,
      });
      report = res.report;
      console.log(formatCliSummary(report));
    }

    if (report.status !== "pass" && !flags.get("allow-fail")) {
      console.error(
        `[eval] Refusing to promote failing "${tier}" report to baseline. Fix hard gates first (or pass --allow-fail only if intentional).`
      );
      process.exit(1);
    }

    const { baseline } = promoteBaseline(rootDir, report);
    console.log(
      `[eval] Updated evals/baseline.json (commit=${baseline.gitCommit}, tiers=${baseline.tierCoverage.join(",")}, metrics=${Object.keys(baseline.metrics).length}) and appended to evals/history.jsonl.`
    );
    return;
  }

  // Default: run eval suites
  const tier = getTier(flags);
  const selectedPillars = getPillars(flags);
  const selectedSuites = getSuites(flags);
  const verbose = Boolean(flags.get("verbose"));
  const noBaseline = Boolean(flags.get("no-baseline"));
  const asJson = Boolean(flags.get("json"));

  const suites = await loadEvalSuites({ selectedPillars, selectedSuites });
  const isPartialRun = Boolean(selectedPillars || selectedSuites);

  const { report, paths } = await runEvalSuites({
    rootDir,
    tier,
    suites,
    selectedPillars,
    selectedSuites,
    verbose,
    noBaseline,
    writeOutputs: !isPartialRun,
  });

  if (asJson) {
    console.log(JSON.stringify(report, null, 2));
  } else {
    console.log(formatCliSummary(report));
    if (paths) {
      console.log(
        `Reports written:\n  - JSON: ${path.relative(rootDir, paths.jsonPath)}\n  - Markdown: ${path.relative(rootDir, paths.mdPath)}`
      );
    } else if (selectedSuites?.has("codebase-audit")) {
      console.log(
        "Codebase audit report written:\n  - Markdown: .eval-results/codebase-audit.md"
      );
    }
  }

  if (flags.get("update-baseline")) {
    if (report.status !== "pass") {
      console.error("[eval] Cannot update baseline because eval status is FAIL.");
      process.exit(1);
    }
    const { baseline } = promoteBaseline(rootDir, report);
    console.log(
      `[eval] Promoted baseline (${Object.keys(baseline.metrics).length} metrics) -> evals/baseline.json`
    );
  }

  if (report.status !== "pass") {
    process.exit(1);
  }
}

main().catch((err) => {
  console.error("[eval] Fatal error:", err);
  process.exit(1);
});
