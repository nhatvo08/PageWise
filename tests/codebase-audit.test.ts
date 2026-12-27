import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { afterEach, beforeEach, describe, expect, it } from "vitest";
import {
  analyzeCodeDuplication,
  analyzeComplexityAndHygiene,
  analyzeDependencies,
  analyzeModuleGraph,
  formatCodebaseAuditMarkdown,
} from "../evals/codebase";
import { codebaseAuditSuite } from "../evals/suites/codebase-audit";
import { EVAL_SUITE_MANIFEST } from "../evals/suites/manifest";

let tmpRoot: string;

function writeFixture(relPath: string, content: string) {
  const full = path.join(tmpRoot, relPath);
  fs.mkdirSync(path.dirname(full), { recursive: true });
  fs.writeFileSync(full, content, "utf8");
}

beforeEach(() => {
  tmpRoot = fs.mkdtempSync(path.join(os.tmpdir(), "pw-codebase-audit-test-"));
});

afterEach(() => {
  fs.rmSync(tmpRoot, { recursive: true, force: true });
});

describe("Codebase Cleanliness & Anti-Bloat Audit", () => {
  it("keeps EVAL_SUITE_MANIFEST in sync with evals/suites/index.ts", () => {
    const indexSrc = fs.readFileSync(
      path.resolve(process.cwd(), "evals", "suites", "index.ts"),
      "utf8"
    );
    const arrayMatch = indexSrc.match(/EVAL_SUITES[^=]*=\s*\[([\s\S]*?)\]/);
    const registeredIdentifiers = (arrayMatch?.[1] ?? "")
      .split(",")
      .map((s) => s.trim())
      .filter(Boolean);
    expect(EVAL_SUITE_MANIFEST).toHaveLength(registeredIdentifiers.length);
    expect(EVAL_SUITE_MANIFEST.map((m) => m.id)).toContain("codebase-audit");
  });

  it("detects dead files, unused value exports, and runtime circular dependencies without false positives", () => {
    writeFixture(
      "package.json",
      JSON.stringify({
        name: "fixture",
        dependencies: {
          zod: "^4.0.0",
          "unused-pkg": "^1.0.0",
          react: "^19.0.0",
        },
      })
    );
    writeFixture(
      "src/app/page.tsx",
      `import { z } from "zod";
import { usedHelper } from "@/lib/helpers";
import { cycleA } from "@/lib/cycle-a";
import type { DynamicOnlyType } from "@/lib/types-only";

export const metadata = { title: "Home" };

export default function HomePage() {
  const _x: DynamicOnlyType = { ok: true };
  const _t: import("@/lib/inline-type").InlineRef = { id: 1 };
  return z.string().parse(usedHelper() + cycleA() + String(_x.ok) + String(_t.id));
}
`
    );
    writeFixture(
      "src/lib/helpers.ts",
      `export function usedHelper() { return "ok"; }
export function deadExportedHelper() { return "unused"; }
export type UnusedHelperType = { a: number };
`
    );
    writeFixture(
      "src/lib/types-only.ts",
      `export interface DynamicOnlyType { ok: boolean; }\n`
    );
    writeFixture(
      "src/lib/inline-type.ts",
      `export interface InlineRef { id: number; }\n`
    );
    writeFixture(
      "src/lib/orphan.ts",
      `export function completelyUnused() { return 42; }\n`
    );
    writeFixture(
      "src/lib/cycle-a.ts",
      `import { cycleB } from "./cycle-b";
export function cycleA() { return cycleB(); }
`
    );
    writeFixture(
      "src/lib/cycle-b.ts",
      `import { cycleA } from "./cycle-a";
export function cycleB() { return typeof cycleA === "function" ? "b" : ""; }
`
    );

    const graph = analyzeModuleGraph(tmpRoot);
    const deps = analyzeDependencies(tmpRoot, graph.barePackageSpecifiers);

    expect(graph.deadFiles).toEqual(["src/lib/orphan.ts"]);
    expect(graph.unusedValueExports.map((s) => s.name)).toEqual([
      "deadExportedHelper",
    ]);
    expect(graph.unusedTypeExports.map((s) => s.name)).toEqual([
      "UnusedHelperType",
    ]);
    expect(graph.runtimeCycles).toEqual([
      ["src/lib/cycle-a.ts", "src/lib/cycle-b.ts"],
    ]);
    expect(deps.unusedDependencies).toEqual(["unused-pkg"]);
  });

  it("detects copy-pasted code blocks across files while ignoring locale files", () => {
    const duplicatedBody = `export function computeScore(items: Array<{ score: number; weight: number }>) {
  let weightedSum = 0;
  let totalWeight = 0;
  for (const item of items) {
    if (item.weight <= 0) continue;
    const clamped = Math.max(0, Math.min(100, item.score));
    weightedSum += clamped * item.weight;
    totalWeight += item.weight;
  }
  if (totalWeight === 0) return 0;
  const average = weightedSum / totalWeight;
  return Number(average.toFixed(2));
}
`;
    writeFixture("src/lib/a.ts", duplicatedBody);
    writeFixture("src/lib/b.ts", duplicatedBody);
    writeFixture("src/lib/i18n/locales/vi/common.ts", duplicatedBody);
    writeFixture("src/lib/i18n/locales/en/common.ts", duplicatedBody);

    const graph = analyzeModuleGraph(tmpRoot);
    const dup = analyzeCodeDuplication(graph.srcFiles);

    expect(dup.duplicateClusters).toBeGreaterThanOrEqual(1);
    expect(dup.duplicatedLines).toBeGreaterThanOrEqual(10);
    expect(dup.duplicationPercent).toBeGreaterThan(20);
    expect(
      dup.topDuplicates[0]?.occurrences.every(
        (o) => !o.relPath.includes("/locales/")
      )
    ).toBe(true);
  });

  it("flags explicit any, ts suppressions, bloated API routes, high complexity, and raw ReactMarkdown", () => {
    const branches = Array.from(
      { length: 40 },
      (_, i) => `  if (x === ${i}) return ${i};`
    ).join("\n");
    writeFixture(
      "src/lib/complex.ts",
      `// @ts-ignore bad escape
// eslint-disable-next-line no-console
export function giantSwitch(x: any): number {
${branches}
  return -1;
}
`
    );
    const routeLines = Array.from(
      { length: 160 },
      (_, i) => `const line${i} = ${i};`
    ).join("\n");
    writeFixture(
      "src/app/api/heavy/route.ts",
      `export async function GET() {
${routeLines}
  return Response.json({ ok: line0 });
}
`
    );
    writeFixture(
      "src/features/demo/components/BadMd.tsx",
      `import ReactMarkdown from "react-markdown";
export function BadMd({ text }: { text: string }) {
  return <ReactMarkdown>{text}</ReactMarkdown>;
}
`
    );

    const graph = analyzeModuleGraph(tmpRoot);
    const comp = analyzeComplexityAndHygiene(tmpRoot, graph.srcFiles, {
      maxFileLoc: 450,
      nearLimitFileLoc: 350,
      maxFunctionLoc: 150,
      maxComponentLoc: 250,
      maxCyclomatic: 35,
      maxApiRouteLoc: 150,
    });

    expect(comp.explicitAnyCount).toBe(1);
    expect(comp.tsSuppressionCount).toBe(1);
    expect(comp.eslintDisableCount).toBe(1);
    expect(comp.highComplexityFunctions).toHaveLength(1);
    expect(comp.highComplexityFunctions[0]?.name).toBe("giantSwitch");
    expect(comp.bloatedApiRoutes.map((r) => r.relPath)).toEqual([
      "src/app/api/heavy/route.ts",
    ]);
    expect(comp.rawReactMarkdownFiles).toEqual([
      "src/features/demo/components/BadMd.tsx",
    ]);
    expect(comp.featuresMissingBarrel).toEqual(["src/features/demo"]);

    const md = formatCodebaseAuditMarkdown({
      graph,
      duplication: analyzeCodeDuplication(graph.srcFiles),
      complexity: comp,
      dependencies: analyzeDependencies(tmpRoot, graph.barePackageSpecifiers),
    });
    expect(md).toContain("PageWise Codebase Cleanliness & Anti-Bloat Audit");
    expect(md).toContain("giantSwitch");
  });

  it("passes cleanly on a lean, well-structured fixture via codebaseAuditSuite", async () => {
    writeFixture(
      "package.json",
      JSON.stringify({ name: "clean-fixture", dependencies: { zod: "^4.0.0" } })
    );
    writeFixture(
      "src/features/sample/index.ts",
      `export { greet } from "./greet";\n`
    );
    writeFixture(
      "src/features/sample/greet.ts",
      `import { z } from "zod";
export function greet(name: string): string {
  return "Hi " + z.string().parse(name);
}
`
    );
    writeFixture(
      "src/app/page.tsx",
      `import { greet } from "@/features/sample";
export default function Page() {
  return greet("PageWise");
}
`
    );

    const outDir = path.join(tmpRoot, ".eval-results");
    const result = await codebaseAuditSuite.run({
      rootDir: tmpRoot,
      tier: "quick",
      runId: "test-clean",
      outDir,
      verbose: false,
    });

    expect(result.status).toBe("pass");
    expect(result.score).toBe(100);
    expect(result.gates.every((g) => g.passed)).toBe(true);
    expect(fs.existsSync(path.join(outDir, "codebase-audit.md"))).toBe(true);
  });
});
