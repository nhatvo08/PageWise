import type { ComplexityAndHygieneAnalysis } from "./complexity";
import type { DependencyAuditResult } from "./dependencies";
import type { DuplicationAnalysis } from "./duplication";
import type { ModuleGraphAnalysis } from "./graph";

export interface CodebaseAuditBundle {
  graph: ModuleGraphAnalysis;
  duplication: DuplicationAnalysis;
  complexity: ComplexityAndHygieneAnalysis;
  dependencies: DependencyAuditResult;
}

export function formatCodebaseAuditMarkdown(bundle: CodebaseAuditBundle): string {
  const { graph, duplication, complexity, dependencies } = bundle;
  const lines: string[] = [];

  lines.push("# PageWise Codebase Cleanliness & Anti-Bloat Audit");
  lines.push("");
  lines.push("## Summary");
  lines.push("");
  lines.push("| Dimension | Value |");
  lines.push("| :--- | ---: |");
  lines.push(`| Source files (\`src/**/*.ts(x)\`) | ${complexity.totalSrcFiles} |`);
  lines.push(`| Total non-blank LOC in \`src/\` | ${complexity.totalSrcLoc.toLocaleString("en-US")} |`);
  lines.push(`| Average / P95 / Max file LOC | ${complexity.avgFileLoc} / ${complexity.p95FileLoc} / ${complexity.maxFileLoc} |`);
  lines.push(`| Dead / unreachable source files | ${graph.deadFiles.length} |`);
  lines.push(`| Test-only \`src/\` files | ${graph.testOnlySrcFiles.length} |`);
  lines.push(`| Unused exported symbols (value / type) | ${graph.unusedValueExports.length} / ${graph.unusedTypeExports.length} (${graph.unusedExports.length} total) |`);
  lines.push(`| Runtime circular dependency cycles | ${graph.runtimeCycles.length} |`);
  lines.push(`| Duplicated code ratio | ${duplication.duplicationPercent}% (${duplication.duplicatedLines} lines, ${duplication.duplicateClusters} pairs) |`);
  lines.push(`| Oversized functions / High-complexity functions | ${complexity.bloatedFunctions.length} / ${complexity.highComplexityFunctions.length} |`);
  lines.push(`| Bloated API routes | ${complexity.bloatedApiRoutes.length} |`);
  lines.push(`| Type escape hatches (\`any\` / \`@ts-*\` / \`eslint-disable\`) | ${complexity.explicitAnyCount} / ${complexity.tsSuppressionCount} / ${complexity.eslintDisableCount} |`);
  lines.push(`| Unused production dependencies | ${dependencies.unusedDependencies.length}/${dependencies.declaredDependencies} |`);
  lines.push("");

  if (graph.deadFiles.length > 0) {
    lines.push("## Dead / Unreachable Source Files");
    lines.push("");
    for (const f of graph.deadFiles.slice(0, 40)) {
      lines.push(`- \`${f}\``);
    }
    if (graph.deadFiles.length > 40) {
      lines.push(`- _...and ${graph.deadFiles.length - 40} more_`);
    }
    lines.push("");
  }

  if (graph.runtimeCycles.length > 0) {
    lines.push("## Runtime Circular Dependencies");
    lines.push("");
    for (const cycle of graph.runtimeCycles.slice(0, 20)) {
      const preview = cycle
        .slice(0, 10)
        .map((f) => `\`${f}\``)
        .join(" <-> ");
      const tail =
        cycle.length > 10 ? ` _... (+${cycle.length - 10} more files)_` : "";
      lines.push(`- (${cycle.length} files) ${preview}${tail}`);
    }
    lines.push("");
  }

  if (graph.unusedValueExports.length > 0) {
    lines.push("## Top Unused Runtime Exports (Value Symbols)");
    lines.push("");
    lines.push("| File | Line | Symbol | Re-export |");
    lines.push("| :--- | ---: | :--- | :---: |");
    for (const sym of graph.unusedValueExports.slice(0, 40)) {
      lines.push(
        `| \`${sym.relPath}\` | ${sym.line} | \`${sym.name}\` | ${sym.isReExport ? "yes" : "no"} |`
      );
    }
    if (graph.unusedValueExports.length > 40) {
      lines.push("");
      lines.push(
        `_...and ${graph.unusedValueExports.length - 40} more unused value exports (${graph.unusedTypeExports.length} unused type exports)._`
      );
    }
    lines.push("");
  }

  if (duplication.topDuplicates.length > 0) {
    lines.push("## Top Code Duplication Hotspots");
    lines.push("");
    lines.push("| Lines | Tokens | Location A | Location B |");
    lines.push("| ---: | ---: | :--- | :--- |");
    for (const dup of duplication.topDuplicates.slice(0, 20)) {
      const [a, b] = dup.occurrences;
      lines.push(
        `| ${dup.lineCount} | ${dup.tokenCount} | \`${a.relPath}:L${a.startLine}-L${a.endLine}\` | \`${b.relPath}:L${b.startLine}-L${b.endLine}\` |`
      );
    }
    lines.push("");
  }

  if (complexity.highComplexityFunctions.length > 0) {
    lines.push("## Highest Complexity Functions");
    lines.push("");
    lines.push("| File | Line | Function | Cyclomatic | LOC | Max Nesting |");
    lines.push("| :--- | ---: | :--- | ---: | ---: | ---: |");
    for (const fn of complexity.highComplexityFunctions.slice(0, 20)) {
      lines.push(
        `| \`${fn.relPath}\` | ${fn.line} | \`${fn.name}\` | ${fn.cyclomatic} | ${fn.lines} | ${fn.maxNesting} |`
      );
    }
    lines.push("");
  }

  if (complexity.bloatedFunctions.length > 0) {
    lines.push("## Longest Functions & Components");
    lines.push("");
    lines.push("| File | Line | Function | LOC | Cyclomatic |");
    lines.push("| :--- | ---: | :--- | ---: | ---: |");
    for (const fn of complexity.bloatedFunctions.slice(0, 20)) {
      lines.push(
        `| \`${fn.relPath}\` | ${fn.line} | \`${fn.name}\` | ${fn.lines} | ${fn.cyclomatic} |`
      );
    }
    lines.push("");
  }

  if (complexity.bloatedApiRoutes.length > 0) {
    lines.push("## Bloated API Route Handlers");
    lines.push("");
    lines.push("| Route File | Non-blank LOC |");
    lines.push("| :--- | ---: |");
    for (const r of complexity.bloatedApiRoutes.slice(0, 20)) {
      lines.push(`| \`${r.relPath}\` | ${r.loc} |`);
    }
    lines.push("");
  }

  if (complexity.topEscapeHatchFiles.length > 0) {
    lines.push("## Type Safety Escape Hatch Hotspots");
    lines.push("");
    lines.push("| File | `any` | `@ts-*` | `eslint-disable` |");
    lines.push("| :--- | ---: | ---: | ---: |");
    for (const f of complexity.topEscapeHatchFiles.slice(0, 15)) {
      lines.push(
        `| \`${f.relPath}\` | ${f.anyCount} | ${f.tsSuppressions} | ${f.eslintDisables} |`
      );
    }
    lines.push("");
  }

  if (dependencies.unusedDependencies.length > 0) {
    lines.push("## Unused Production Dependencies");
    lines.push("");
    for (const dep of dependencies.unusedDependencies) {
      lines.push(`- \`${dep}\``);
    }
    lines.push("");
  }

  return lines.join("\n");
}
