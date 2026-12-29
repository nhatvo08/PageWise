import { PILLAR_ORDER } from "../config";
import type { EvalRunReport, MetricDelta } from "./types";

function fmtDuration(ms: number): string {
  if (ms < 1000) return `${ms}ms`;
  return `${(ms / 1000).toFixed(1)}s`;
}

function fmtDelta(d: MetricDelta): string {
  const sign = d.delta > 0 ? "+" : "";
  const pct =
    d.deltaPercent !== null ? ` (${d.deltaPercent > 0 ? "+" : ""}${d.deltaPercent}%)` : "";
  const tag =
    d.status === "regressed"
      ? " [REGRESSED]"
      : d.status === "warn"
        ? " [WARN]"
        : d.status === "improved"
          ? " [IMPROVED]"
          : "";
  return `${sign}${d.delta}${d.unit ? " " + d.unit : ""}${pct}${tag}`;
}

function coverageLines(report: EvalRunReport): string[] {
  const c = report.coverage;
  const suites = PILLAR_ORDER.flatMap(id => report.pillars[id].suites);
  return [
    `Coverage${c.partial ? " (filtered)" : ""} — ${c.completed}/${c.planned} planned suites complete, ${Math.round(c.scoredWeight * 100)}% pillar weight scored. Score covers measured evidence only.`,
    `Outside tier — ${c.outOfTier.join(", ") || "none"}`,
    `Skipped gates — ${c.skippedGates.join(", ") || "none"}`,
    `Metrics without baseline — ${c.unbaselined.length}`,
    ...(report.baselineDisabled ? ["Baseline comparison disabled. This run cannot be promoted."] : []),
    ...(report.tier === "release" && c.partial ? ["Filtered Release cannot establish readiness. Run the complete tier."] : []),
    ...(report.tier === "release" && !report.baselineCommit ? ["Release requires a verified baseline."] : []),
    ...(report.tier === "release" && c.scoredWeight < 1 ? ["Release requires all ten pillars to be scored."] : []),
    ...suites.filter(s => c.missing.includes(s.suiteId)).map(s => `INCONCLUSIVE — ${s.suiteId} — ${s.notes?.join(" ") || "Incomplete evidence"}`),
    ...suites.flatMap(s => s.gates.filter(g => !g.skipped && !g.passed && g.severity === "soft").map(g => `WARN — ${g.label} ${g.details ?? ""}`)),
  ];
}

export function formatCliSummary(report: EvalRunReport): string {
  const lines: string[] = [];
  const badge = report.status.toUpperCase();
  const scoreStr =
    report.overallScore !== null ? `${report.overallScore}/100` : "N/A";

  lines.push("");
  lines.push("======================================================================");
  lines.push(
    ` PageWise Unified Eval | Tier: ${report.tier.toUpperCase()} | Status: ${badge} | Score: ${scoreStr}`
  );
  lines.push(
    ` Commit: ${report.gitCommit}${report.gitDirty ? " (dirty)" : ""} | Branch: ${report.gitBranch} | Time: ${fmtDuration(report.durationMs)}`
  );
  lines.push("======================================================================");
  lines.push("");
  lines.push(...coverageLines(report), "", "Pillar Scorecard:");
  lines.push(
    "  Pillar                         Status  Score    Hard Gates  Soft Gates  Time"
  );
  lines.push(
    "  -----------------------------  ------  -------  ----------  ----------  ------"
  );

  for (const pillarId of PILLAR_ORDER) {
    const p = report.pillars[pillarId];
    const name = p.label.padEnd(29).slice(0, 29);
    const st = p.status.toUpperCase().padEnd(6);
    const sc = (p.score !== null ? `${p.score}/100` : "-").padEnd(7);
    const hg = `${p.hardGatesPassed}/${p.hardGatesTotal}`.padEnd(10);
    const sg = `${p.softGatesPassed}/${p.softGatesTotal}`.padEnd(10);
    const tm = fmtDuration(p.durationMs);
    lines.push(`  ${name}  ${st}  ${sc}  ${hg}  ${sg}  ${tm}`);
  }

  if (report.hardGateFailures.length > 0) {
    lines.push("");
    lines.push("Hard Gate Failures (BLOCKING):");
    for (const f of report.hardGateFailures) lines.push(`  [X] ${f}`);
  }

  if (report.regressionFailures.length > 0) {
    lines.push("");
    lines.push("Baseline Regression Failures (BLOCKING):");
    for (const r of report.regressionFailures) lines.push(`  [X] ${r}`);
  }

  if (report.regressionWarnings.length > 0) {
    lines.push("");
    lines.push("Baseline Regression Warnings:");
    for (const w of report.regressionWarnings) lines.push(`  [!] ${w}`);
  }

  const deltaById = new Map(report.deltas.map((d) => [d.metricId, d]));
  lines.push("");
  lines.push("Key Metrics:");
  for (const pillarId of PILLAR_ORDER) {
    const p = report.pillars[pillarId];
    for (const suite of p.suites) {
      if (suite.status === "skip" || suite.metrics.length === 0) continue;
      for (const m of suite.metrics) {
        const d = deltaById.get(m.id);
        const val = `${m.value}${m.unit ? " " + m.unit : ""}`;
        const deltaPart = d ? ` | delta: ${fmtDelta(d)}` : "";
        lines.push(`  - ${m.id}: ${val}${deltaPart}`);
      }
    }
  }

  lines.push("");
  return lines.join("\n");
}

export function formatMarkdownReport(report: EvalRunReport): string {
  const lines: string[] = [];
  const icon = report.status.toUpperCase();
  const scoreStr =
    report.overallScore !== null ? `**${report.overallScore}/100**` : "N/A";

  lines.push(`# PageWise Unified Eval Report (${report.tier.toUpperCase()})`);
  lines.push("");
  lines.push(
    `- **Status**: \`${icon}\` | **Overall Score**: ${scoreStr} | **Duration**: ${fmtDuration(report.durationMs)}`
  );
  lines.push(
    `- **Commit**: \`${report.gitCommit}\`${report.gitDirty ? " (dirty working tree)" : ""} on \`${report.gitBranch}\` | **Baseline**: ${report.baselineCommit ? `\`${report.baselineCommit}\`` : "_none_"}`
  );
  lines.push(
    `- **Runtime**: Node \`${report.nodeVersion}\` on \`${report.platform}\` | **Run ID**: \`${report.runId}\``
  );
  lines.push("");

  lines.push("## Evidence coverage", "", ...coverageLines(report).map(l => "- " + l), "", "## Pillar Scorecard");
  lines.push("");
  lines.push("| Pillar | Status | Score | Hard Gates | Soft Gates | Duration |");
  lines.push("| :--- | :---: | :---: | :---: | :---: | :---: |");
  for (const pillarId of PILLAR_ORDER) {
    const p = report.pillars[pillarId];
    const sc = p.score !== null ? `${p.score}/100` : "-";
    lines.push(
      `| ${p.label} | \`${p.status.toUpperCase()}\` | ${sc} | ${p.hardGatesPassed}/${p.hardGatesTotal} | ${p.softGatesPassed}/${p.softGatesTotal} | ${fmtDuration(p.durationMs)} |`
    );
  }
  lines.push("");

  if (report.hardGateFailures.length > 0 || report.regressionFailures.length > 0) {
    lines.push("## Blocking Failures");
    lines.push("");
    for (const f of report.hardGateFailures) lines.push(`- **Hard Gate**: ${f}`);
    for (const r of report.regressionFailures) lines.push(`- **Regression**: ${r}`);
    lines.push("");
  }

  if (report.regressionWarnings.length > 0) {
    lines.push("## Regression Warnings");
    lines.push("");
    for (const w of report.regressionWarnings) lines.push(`- ${w}`);
    lines.push("");
  }

  const deltaById = new Map(report.deltas.map((d) => [d.metricId, d]));
  lines.push("## Metrics & Baseline Deltas");
  lines.push("");
  lines.push("| Metric | Value | Baseline | Delta | Target |");
  lines.push("| :--- | ---: | ---: | :--- | :--- |");
  for (const pillarId of PILLAR_ORDER) {
    const p = report.pillars[pillarId];
    for (const suite of p.suites) {
      if (suite.status === "skip") continue;
      for (const m of suite.metrics) {
        const d = deltaById.get(m.id);
        const val = `${m.value}${m.unit ? " " + m.unit : ""}`;
        const baseVal = d ? `${d.baseline}${d.unit ? " " + d.unit : ""}` : "-";
        const deltaStr = d ? fmtDelta(d) : "-";
        lines.push(
          `| ${m.label} (\`${m.id}\`) | ${val} | ${baseVal} | ${deltaStr} | ${m.target ?? "-"} |`
        );
      }
    }
  }
  lines.push("");

  lines.push("## Gate Details");
  lines.push("");
  for (const pillarId of PILLAR_ORDER) {
    const p = report.pillars[pillarId];
    for (const suite of p.suites) {
      lines.push(`### ${suite.name} (\`${suite.suiteId}\`) — \`${suite.status.toUpperCase()}\``);
      lines.push("");
      if (suite.gates.length === 0) {
        lines.push("_No gates recorded._");
      } else {
        for (const g of suite.gates) {
          const state = g.skipped ? "SKIP" : g.passed ? "PASS" : "FAIL";
          const sev = g.severity === "hard" ? "HARD" : "SOFT";
          lines.push(
            `- [${state}] (${sev}) **${g.label}**${g.details ? ` — ${g.details}` : ""}`
          );
        }
      }
      if (suite.notes && suite.notes.length > 0) {
        lines.push("");
        for (const note of suite.notes) lines.push(`> ${note}`);
      }
      lines.push("");
    }
  }

  return lines.join("\n");
}
