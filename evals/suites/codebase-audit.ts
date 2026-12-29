import fs from "node:fs";
import path from "node:path";
import {
  analyzeCodeDuplication,
  analyzeComplexityAndHygiene,
  analyzeDependencies,
  analyzeModuleGraph,
  formatCodebaseAuditMarkdown,
} from "../codebase";
import { EVAL_BUDGETS } from "../config";
import {
  clampScore,
  execCommand,
  roundNum,
  type EvalGate,
  type EvalMetric,
  type EvalSuite,
} from "../core";

export const codebaseAuditSuite: EvalSuite = {
  id: "codebase-audit",
  name: "Codebase Cleanliness & Anti-Bloat Audit",
  pillar: "architecture",
  minTier: "quick",
  description:
    "AST-driven static audit preventing AI-induced code bloat: dead files, unused exports, code duplication, circular dependencies, function/component complexity, bloated API routes, type escape hatches, and unused npm dependencies.",

  async run(ctx) {
    const start = performance.now();
    const budgets = EVAL_BUDGETS.codebase;

    const graph = analyzeModuleGraph(ctx.rootDir);
    const diff = await execCommand("git", ["diff", "--name-only", "HEAD", "--", "src"], { cwd: ctx.rootDir });
    const changed = new Set(diff.stdout.split(/\r?\n/).filter(Boolean));
    const impacted = new Set(changed);
    let previous = -1;
    while (previous !== impacted.size) {
      previous = impacted.size;
      for (const [file, deps] of graph.runtimeImports) {
        if ([...deps].some(d => impacted.has(d))) impacted.add(file);
      }
    }
    const duplication = analyzeCodeDuplication(graph.srcFiles);
    const complexity = analyzeComplexityAndHygiene(ctx.rootDir, graph.srcFiles, {
      maxFileLoc: budgets.maxFileLoc,
      nearLimitFileLoc: budgets.nearLimitFileLoc,
      maxFunctionLoc: budgets.maxFunctionLoc,
      maxComponentLoc: budgets.maxComponentLoc,
      maxCyclomatic: budgets.maxCyclomatic,
      maxApiRouteLoc: budgets.maxApiRouteLoc,
    });
    const dependencies = analyzeDependencies(
      ctx.rootDir,
      graph.barePackageSpecifiers
    );

    const auditMarkdown = formatCodebaseAuditMarkdown({
      graph,
      duplication,
      complexity,
      dependencies,
    });

    let auditReportRelPath: string | null = null;
    try {
      fs.mkdirSync(ctx.outDir, { recursive: true });
      const auditPath = path.join(ctx.outDir, "codebase-audit.md");
      fs.writeFileSync(auditPath, auditMarkdown, "utf8");
      auditReportRelPath = path
        .relative(ctx.rootDir, auditPath)
        .split(path.sep)
        .join("/");
    } catch {
      // Non-fatal if outDir is read-only
    }

    const typeEscapeHatches =
      complexity.explicitAnyCount + complexity.tsSuppressionCount;

    const gates: EvalGate[] = [
      // --- Hard Gates (blocking) ---
      {
        id: "codebase.zero_explicit_any",
        label: `Zero explicit \`any\` in src/ (<= ${budgets.maxExplicitAnyHard})`,
        passed: complexity.explicitAnyCount <= budgets.maxExplicitAnyHard,
        severity: "hard",
        details: `${complexity.explicitAnyCount} occurrence(s)`,
      },
      {
        id: "codebase.zero_ts_suppressions",
        label: `Zero @ts-ignore / @ts-expect-error in src/ (<= ${budgets.maxTsSuppressionsHard})`,
        passed: complexity.tsSuppressionCount <= budgets.maxTsSuppressionsHard,
        severity: "hard",
        details: `${complexity.tsSuppressionCount} occurrence(s)`,
      },
      {
        id: "codebase.zero_unused_deps",
        label: `Zero unused production dependencies in package.json (<= ${budgets.maxUnusedDependenciesHard})`,
        passed:
          dependencies.unusedDependencies.length <=
          budgets.maxUnusedDependenciesHard,
        severity: "hard",
        details:
          dependencies.unusedDependencies.length === 0
            ? `All ${dependencies.declaredDependencies} declared dependencies are used`
            : `Unused: ${dependencies.unusedDependencies.join(", ")}`,
      },
      {
        id: "codebase.zero_raw_markdown",
        label: "No ad-hoc ReactMarkdown outside approved shared/viewer renderers",
        passed:
          complexity.rawReactMarkdownFiles.length <=
          budgets.maxRawReactMarkdownHard,
        severity: "hard",
        details:
          complexity.rawReactMarkdownFiles.length === 0
            ? "0 rogue react-markdown imports"
            : `Found in: ${complexity.rawReactMarkdownFiles.join(", ")}`,
      },
      {
        id: "codebase.feature_barrels",
        label: "Every feature slice has a public client barrel (index.ts)",
        passed:
          complexity.featuresMissingBarrel.length <=
          budgets.maxFeaturesMissingBarrelHard,
        severity: "hard",
        details:
          complexity.featuresMissingBarrel.length === 0
            ? "All feature directories have index.ts"
            : `Missing index.ts: ${complexity.featuresMissingBarrel.join(", ")}`,
      },
      {
        id: "codebase.dead_files_cap",
        label: `Dead/unreachable source files <= ${budgets.maxDeadFilesHard}`,
        passed: graph.deadFiles.length <= budgets.maxDeadFilesHard,
        severity: "hard",
        details:
          graph.deadFiles.length === 0
            ? "0 dead source files"
            : `${graph.deadFiles.length} dead file(s): ${graph.deadFiles.slice(0, 5).join(", ")}`,
      },
      {
        id: "codebase.duplication_cap",
        label: `Code duplication ratio <= ${budgets.maxDuplicationPercentHard}%`,
        passed:
          duplication.duplicationPercent <= budgets.maxDuplicationPercentHard,
        severity: "hard",
        details: `${duplication.duplicationPercent}% (${duplication.duplicatedLines} duplicated lines across ${duplication.duplicateClusters} pairs)`,
      },

      // --- Soft Gates (anti-bloat ratchet & debt visibility) ---
      {
        id: "codebase.dead_files_zero",
        label: `Zero dead/unreachable source files (target <= ${budgets.maxDeadFilesSoft})`,
        passed: graph.deadFiles.length <= budgets.maxDeadFilesSoft,
        severity: "soft",
        details:
          graph.deadFiles.length === 0
            ? "Clean — 0 dead files"
            : `${graph.deadFiles.length} dead file(s): ${graph.deadFiles.slice(0, 5).join(", ")}`,
      },
      {
        id: "codebase.duplication_target",
        label: `Code duplication ratio <= ${budgets.maxDuplicationPercentSoft}%`,
        passed:
          duplication.duplicationPercent <= budgets.maxDuplicationPercentSoft,
        severity: "soft",
        details: `${duplication.duplicationPercent}% (${duplication.duplicatedLines} lines)`,
      },
      {
        id: "codebase.runtime_cycles_budget",
        label: `Runtime circular dependency cycles <= ${budgets.maxRuntimeCyclesSoft}`,
        passed: graph.runtimeCycles.length <= budgets.maxRuntimeCyclesSoft,
        severity: "soft",
        details: `${graph.runtimeCycles.length} runtime cycle SCC(s)`,
      },
      {
        id: "codebase.unused_value_exports_budget",
        label: `Unused runtime exports <= ${budgets.maxUnusedValueExportsSoft}`,
        passed:
          graph.unusedValueExports.length <= budgets.maxUnusedValueExportsSoft,
        severity: "soft",
        details: `${graph.unusedValueExports.length} unused value export(s) (${graph.unusedTypeExports.length} unused type exports)`,
      },
      {
        id: "codebase.bloated_functions_budget",
        label: `Bloated functions/components (>${budgets.maxFunctionLoc}/${budgets.maxComponentLoc} LOC) <= ${budgets.maxBloatedFunctionsSoft}`,
        passed:
          complexity.bloatedFunctions.length <= budgets.maxBloatedFunctionsSoft,
        severity: "soft",
        details: `${complexity.bloatedFunctions.length} function(s) exceed length target`,
      },
      {
        id: "codebase.high_complexity_budget",
        label: `High-complexity functions (CC > ${budgets.maxCyclomatic}) <= ${budgets.maxHighComplexityFunctionsSoft}`,
        passed:
          complexity.highComplexityFunctions.length <=
          budgets.maxHighComplexityFunctionsSoft,
        severity: "soft",
        details: `${complexity.highComplexityFunctions.length} function(s) exceed cyclomatic ${budgets.maxCyclomatic}`,
      },
      {
        id: "codebase.bloated_api_routes_budget",
        label: `Bloated API routes (>${budgets.maxApiRouteLoc} LOC) <= ${budgets.maxBloatedApiRoutesSoft}`,
        passed:
          complexity.bloatedApiRoutes.length <= budgets.maxBloatedApiRoutesSoft,
        severity: "soft",
        details: `${complexity.bloatedApiRoutes.length} route(s) exceed ${budgets.maxApiRouteLoc} LOC`,
      },
      {
        id: "codebase.eslint_disables_budget",
        label: `ESLint disable comments <= ${budgets.maxEslintDisablesSoft}`,
        passed: complexity.eslintDisableCount <= budgets.maxEslintDisablesSoft,
        severity: "soft",
        details: `${complexity.eslintDisableCount} comment(s)`,
      },
    ];

    const metrics: EvalMetric[] = [
      ...(diff.exitCode === 0 ? [
        { id: "codebase.changed", label: "Tracked source changes vs HEAD", value: changed.size, unit: "files", direction: "neutral" as const },
        { id: "codebase.impact", label: "Changed and transitive runtime dependents", value: impacted.size, unit: "files", direction: "neutral" as const },
      ] : []),
      {
        id: "codebase.dead_files",
        label: "Dead / Unreachable Source Files",
        value: graph.deadFiles.length,
        unit: "files",
        direction: "lower",
        deltaMode: "absolute",
        warnDelta: 1,
        failDelta: 2,
        target: "0",
      },
      {
        id: "codebase.unused_value_exports",
        label: "Unused Runtime Exports",
        value: graph.unusedValueExports.length,
        unit: "symbols",
        direction: "lower",
        deltaMode: "absolute",
        warnDelta: 10,
        failDelta: 25,
        target: `<=${budgets.maxUnusedValueExportsSoft}`,
      },
      {
        id: "codebase.runtime_cycles",
        label: "Runtime Circular Dependency SCCs",
        value: graph.runtimeCycles.length,
        unit: "cycles",
        direction: "lower",
        deltaMode: "absolute",
        warnDelta: 1,
        failDelta: 1,
        target: `<=${budgets.maxRuntimeCyclesSoft}`,
      },
      {
        id: "codebase.duplication_percent",
        label: "Code Duplication Ratio",
        value: duplication.duplicationPercent,
        unit: "%",
        direction: "lower",
        deltaMode: "absolute",
        warnDelta: 0.25,
        failDelta: 0.75,
        target: `<=${budgets.maxDuplicationPercentSoft}%`,
      },
      {
        id: "codebase.bloated_functions",
        label: `Bloated Functions (>${budgets.maxFunctionLoc}/${budgets.maxComponentLoc} LOC)`,
        value: complexity.bloatedFunctions.length,
        unit: "fns",
        direction: "lower",
        deltaMode: "absolute",
        warnDelta: 8,
        failDelta: 20,
        target: `<=${budgets.maxBloatedFunctionsSoft}`,
      },
      {
        id: "codebase.high_complexity_functions",
        label: `High-Complexity Functions (CC>${budgets.maxCyclomatic})`,
        value: complexity.highComplexityFunctions.length,
        unit: "fns",
        direction: "lower",
        deltaMode: "absolute",
        warnDelta: 5,
        failDelta: 15,
        target: `<=${budgets.maxHighComplexityFunctionsSoft}`,
      },
      {
        id: "codebase.bloated_api_routes",
        label: `Bloated API Routes (>${budgets.maxApiRouteLoc} LOC)`,
        value: complexity.bloatedApiRoutes.length,
        unit: "routes",
        direction: "lower",
        deltaMode: "absolute",
        warnDelta: 1,
        failDelta: 2,
        target: `<=${budgets.maxBloatedApiRoutesSoft}`,
      },
      {
        id: "codebase.type_escape_hatches",
        label: "Type Escape Hatches (`any` + `@ts-*`)",
        value: typeEscapeHatches,
        unit: "count",
        direction: "lower",
        deltaMode: "absolute",
        failDelta: 0,
        target: "0",
      },
      {
        id: "codebase.eslint_disables",
        label: "ESLint Disable Comments",
        value: complexity.eslintDisableCount,
        unit: "count",
        direction: "lower",
        deltaMode: "absolute",
        warnDelta: 3,
        failDelta: 8,
        target: `<=${budgets.maxEslintDisablesSoft}`,
      },
      {
        id: "codebase.unused_dependencies",
        label: "Unused Production Dependencies",
        value: dependencies.unusedDependencies.length,
        unit: "pkgs",
        direction: "lower",
        deltaMode: "absolute",
        failDelta: 0,
        target: "0",
      },
      {
        id: "codebase.avg_file_loc",
        label: "Average Source File Size",
        value: complexity.avgFileLoc,
        unit: "LOC",
        direction: "lower",
        deltaMode: "absolute",
        warnDelta: 10,
        failDelta: 25,
        target: "<=180 LOC",
      },
      {
        id: "codebase.p95_file_loc",
        label: "P95 Source File Size",
        value: complexity.p95FileLoc,
        unit: "LOC",
        direction: "lower",
        deltaMode: "absolute",
        warnDelta: 15,
        failDelta: 35,
        target: "<=420 LOC",
      },
      {
        id: "codebase.total_src_loc",
        label: "Total Non-Blank Source LOC",
        value: complexity.totalSrcLoc,
        unit: "LOC",
        direction: "neutral",
        target: "tracked",
      },
    ];

    // Transparent 0-100 codebase cleanliness score:
    // 25 hygiene/types + 20 dead code + 20 duplication + 20 architecture + 15 complexity
    const hygieneScore =
      (typeEscapeHatches === 0 ? 10 : Math.max(0, 10 - typeEscapeHatches * 2)) +
      (dependencies.unusedDependencies.length === 0 ? 5 : 0) +
      (complexity.rawReactMarkdownFiles.length === 0 ? 5 : 0) +
      Math.max(0, 5 - Math.min(5, complexity.eslintDisableCount * 0.1));

    const deadCodeScore = Math.max(
      0,
      20 -
        Math.min(10, graph.deadFiles.length * 1.5) -
        Math.min(10, graph.unusedValueExports.length / 60)
    );

    const dupScore = Math.max(
      0,
      20 - Math.min(20, duplication.duplicationPercent * 10)
    );

    const archScore = Math.max(
      0,
      20 -
        Math.min(8, graph.runtimeCycles.length * 1.5) -
        Math.min(6, complexity.bloatedApiRoutes.length * 0.5) -
        Math.min(6, Math.max(0, complexity.p95FileLoc - 400) * 0.12)
    );

    const denom = Math.max(1, complexity.totalSrcFiles);
    const complexityScore = Math.max(
      0,
      15 -
        Math.min(8, (complexity.bloatedFunctions.length / denom) * 20) -
        Math.min(7, (complexity.highComplexityFunctions.length / denom) * 35)
    );

    const score = clampScore(
      roundNum(
        hygieneScore + deadCodeScore + dupScore + archScore + complexityScore,
        2
      )
    );

    const notes: string[] = [
      `Audited ${complexity.totalSrcFiles} src files (${complexity.totalSrcLoc.toLocaleString("en-US")} non-blank LOC, avg ${complexity.avgFileLoc}, p95 ${complexity.p95FileLoc}, ${complexity.nearLimitFiles.length} near-limit 351-450 LOC).`,
    ];
    if (auditReportRelPath) {
      notes.push(`Actionable hotspot report written to ${auditReportRelPath}`);
    }
    if (duplication.topDuplicates.length > 0) {
      const top = duplication.topDuplicates[0];
      notes.push(
        `Largest clone: ${top.lineCount} lines (${top.occurrences[0].relPath}:L${top.occurrences[0].startLine} <-> ${top.occurrences[1].relPath}:L${top.occurrences[1].startLine}).`
      );
    }

    const allHardPassed = gates
      .filter((g) => g.severity === "hard")
      .every((g) => g.passed);

    return {
      suiteId: this.id,
      name: this.name,
      pillar: this.pillar,
      minTier: this.minTier,
      status: allHardPassed ? "pass" : "fail",
      durationMs: Math.round(performance.now() - start),
      score,
      metrics,
      gates,
      notes,
      details: {
        deadFiles: graph.deadFiles,
        testOnlySrcFiles: graph.testOnlySrcFiles,
        unusedDependencies: dependencies.unusedDependencies,
        bloatedApiRoutes: complexity.bloatedApiRoutes,
        runtimeCyclesCount: graph.runtimeCycles.length,
        topDuplicates: duplication.topDuplicates.slice(0, 10),
        topComplexFunctions: complexity.highComplexityFunctions.slice(0, 10),
      },
    };
  },
};
