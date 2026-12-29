import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { EVAL_BUDGETS } from "../config";
import {
  clampScore,
  execCommand,
  nodeBinScript,
  roundNum,
  type EvalGate,
  type EvalMetric,
  type EvalSuite,
} from "../core";

interface EslintFileReport {
  filePath: string;
  errorCount: number;
  warningCount: number;
  messages: Array<{ ruleId: string | null; severity: number; message: string }>;
}

interface VitestJsonReport {
  numTotalTestSuites?: number;
  numPassedTestSuites?: number;
  numFailedTestSuites?: number;
  numTotalTests?: number;
  numPassedTests?: number;
  numFailedTests?: number;
  success?: boolean;
  testResults?: { status: string; name: string; assertionResults: { fullName: string; status: string }[] }[];
}

function collectSourceFiles(dir: string, acc: string[] = []): string[] {
  if (!fs.existsSync(dir)) return acc;
  for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
    const full = path.join(dir, entry.name);
    if (entry.isDirectory()) collectSourceFiles(full, acc);
    else if (/\.(ts|tsx)$/.test(entry.name)) acc.push(full);
  }
  return acc;
}

function countNonBlankNonCommentLines(source: string): number {
  let count = 0;
  let inBlock = false;
  for (const rawLine of source.split(/\r?\n/)) {
    const line = rawLine.trim();
    if (!line) continue;
    if (inBlock) {
      if (line.includes("*/")) inBlock = false;
      continue;
    }
    if (line.startsWith("//")) continue;
    if (line.startsWith("/*")) {
      if (!line.includes("*/")) inBlock = true;
      continue;
    }
    count += 1;
  }
  return count;
}

function scanArchitecture(rootDir: string) {
  const srcFiles = collectSourceFiles(path.join(rootDir, "src"));
  let oversizedFiles = 0;
  let maxFileLines = 0;

  for (const file of srcFiles) {
    const lines = countNonBlankNonCommentLines(fs.readFileSync(file, "utf8"));
    if (lines > maxFileLines) maxFileLines = lines;
    if (lines > EVAL_BUDGETS.engineering.maxLineTarget) oversizedFiles += 1;
  }

  const viDir = path.join(rootDir, "src", "lib", "i18n", "locales", "vi");
  const enDir = path.join(rootDir, "src", "lib", "i18n", "locales", "en");
  const viFiles = fs.existsSync(viDir)
    ? fs.readdirSync(viDir).filter((f) => f.endsWith(".ts"))
    : [];
  const enSet = new Set(
    fs.existsSync(enDir)
      ? fs.readdirSync(enDir).filter((f) => f.endsWith(".ts"))
      : []
  );
  const missingEnLocales = viFiles.filter((f) => !enSet.has(f));

  const drizzleDir = path.join(rootDir, "drizzle");
  const migrationsCount = fs.existsSync(drizzleDir)
    ? fs.readdirSync(drizzleDir).filter((f) => f.endsWith(".sql")).length
    : 0;

  return {
    totalSrcFiles: srcFiles.length,
    oversizedFiles,
    maxFileLines,
    missingEnLocales,
    migrationsCount,
  };
}

export const engineeringSuite: EvalSuite = {
  id: "engineering-health",
  name: "Engineering & Architecture Health",
  pillar: "engineering",
  minTier: "quick",
  description:
    "TypeScript strict typecheck, ESLint boundaries/rules, Vitest unit & integration suite, and codebase architecture health.",

  async run(ctx) {
    const start = performance.now();
    const tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), "pw-eval-eng-"));
    const eslintJsonPath = path.join(tmpDir, "eslint-report.json");
    const vitestJsonPath = path.join(tmpDir, "vitest-report.json");
    const testDataDir = path.join(tmpDir, "data");
    fs.mkdirSync(testDataDir, { recursive: true });

    try {
      const tscBin = nodeBinScript(ctx.rootDir, "typescript/bin/tsc");
      const eslintBin = nodeBinScript(ctx.rootDir, "eslint/bin/eslint.js");
      const vitestBin = nodeBinScript(ctx.rootDir, "vitest/vitest.mjs");

      const runTsc = execCommand(process.execPath, ["--max-old-space-size=8192", tscBin, "--noEmit"], {
        cwd: ctx.rootDir,
        timeoutMs: 360_000,
      }).then((res) => {
        if (ctx.verbose) console.log(`[eval]   tsc --noEmit: exit=${res.exitCode} (${res.durationMs}ms)`);
        return res;
      });

      // Allow memory-constrained machines to serialize the three checks.
      const serial = process.env.EVAL_SERIAL === "1" || os.freemem() < 6 * 1024 ** 3;
      if (serial) await runTsc;
      const runEslint = execCommand(
        process.execPath,
        [eslintBin, "--format", "json", "--output-file", eslintJsonPath, "."],
        {
          cwd: ctx.rootDir,
          timeoutMs: 360_000,
        }
      ).then((res) => {
        if (ctx.verbose) console.log(`[eval]   eslint: exit=${res.exitCode} (${res.durationMs}ms)`);
        return res;
      });

      if (serial) await runEslint;
      const runVitest = execCommand(
        process.execPath,
        [
          vitestBin,
          "run",
          "--reporter=json",
          `--outputFile=${vitestJsonPath}`,
        ],
        {
          cwd: ctx.rootDir,
          env: {
            PAGEWISE_DATA_DIR: testDataDir,
            NODE_OPTIONS: "--max-old-space-size=6144",
          },
          timeoutMs: 720_000,
        }
      ).then((res) => {
        if (ctx.verbose && res.exitCode) console.log(res.stderr.slice(-1500));
        if (ctx.verbose) console.log(`[eval]   vitest run: exit=${res.exitCode} (${res.durationMs}ms)`);
        return res;
      });

      const [tscRes, eslintRes, vitestRes] = await Promise.all([
        runTsc,
        runEslint,
        runVitest,
      ]);

      // Parse ESLint JSON output from file
      let lintErrors = 0;
      let lintWarnings = 0;
      let boundaryViolations = 0;
      let eslintParseOk = true;
      try {
        const rawEslint = fs.existsSync(eslintJsonPath)
          ? fs.readFileSync(eslintJsonPath, "utf8")
          : eslintRes.stdout;
        const jsonStart = rawEslint.indexOf("[");
        const parsed = JSON.parse(
          jsonStart >= 0 ? rawEslint.slice(jsonStart) : rawEslint
        ) as EslintFileReport[];
        for (const f of parsed) {
          lintErrors += f.errorCount;
          lintWarnings += f.warningCount;
          for (const m of f.messages) {
            if (m.ruleId === "no-restricted-imports" && m.severity === 2) {
              boundaryViolations += 1;
            }
          }
        }
      } catch {
        eslintParseOk = false;
        if (eslintRes.exitCode !== 0) lintErrors = 1;
      }

      // Parse Vitest JSON output
      const failingTests: string[] = [];
      let testsTotal = 0;
      let testsPassed = 0;
      let testsFailed = 0;
      let vitestPassed = false;
      if (fs.existsSync(vitestJsonPath)) {
        try {
          const parsed = JSON.parse(
            fs.readFileSync(vitestJsonPath, "utf8")
          ) as VitestJsonReport;
          for (const file of parsed.testResults ?? []) {
            if (file.status === "failed") failingTests.push(path.basename(file.name));
            for (const test of file.assertionResults) {
              if (test.status === "failed") failingTests.push(path.basename(file.name) + " / " + test.fullName);
            }
          }
          testsTotal = parsed.numTotalTests ?? 0;
          testsPassed = parsed.numPassedTests ?? 0;
          testsFailed = parsed.numFailedTests ?? 0;
          vitestPassed =
            vitestRes.exitCode === 0 &&
            testsFailed === 0 &&
            testsTotal > 0;
        } catch {
          vitestPassed = false;
        }
      }

      const executedTests = testsPassed + testsFailed;
      const skippedTests = Math.max(0, testsTotal - executedTests);
      const testPassRate =
        executedTests > 0 ? roundNum(testsPassed / executedTests, 4) : 0;
      const arch = scanArchitecture(ctx.rootDir);

      const gates: EvalGate[] = [
        {
          id: "eng.tsc",
          label: "TypeScript strict check (`tsc --noEmit`)",
          passed: tscRes.exitCode === 0,
          severity: "hard",
          details:
            tscRes.exitCode === 0
              ? `0 errors (${tscRes.durationMs}ms)`
              : (tscRes.stdout || tscRes.stderr).trim().split("\n").slice(0, 3).join(" | "),
        },
        {
          id: "eng.lint.errors",
          label: "ESLint zero errors",
          passed: eslintParseOk && lintErrors <= EVAL_BUDGETS.engineering.maxLintErrors,
          severity: "hard",
          details: `${lintErrors} error(s), ${lintWarnings} warning(s)`,
        },
        {
          id: "eng.arch.boundaries",
          label: "Feature & core boundary rules (`no-restricted-imports`)",
          passed: boundaryViolations === 0,
          severity: "hard",
          details: `${boundaryViolations} boundary violation(s)`,
        },
        {
          id: "eng.vitest",
          label: "Vitest unit & integration suite passes",
          passed: vitestPassed,
          severity: "hard",
          details: `${testsPassed}/${executedTests} passed, ${testsFailed} failed${skippedTests > 0 ? `, ${skippedTests} skipped` : ""} (${vitestRes.durationMs}ms) ${failingTests.slice(0, 6).join(", ")}`,
        },
        {
          id: "eng.i18n.parity",
          label: "i18n vi/en namespace file parity",
          passed: arch.missingEnLocales.length === 0,
          severity: "hard",
          details:
            arch.missingEnLocales.length === 0
              ? "All vi namespaces have matching en counterparts"
              : `Missing en files: ${arch.missingEnLocales.join(", ")}`,
        },
        {
          id: "eng.lint.warnings_budget",
          label: `ESLint warnings <= ${EVAL_BUDGETS.engineering.maxLintWarningsSoft}`,
          passed: lintWarnings <= EVAL_BUDGETS.engineering.maxLintWarningsSoft,
          severity: "soft",
          details: `${lintWarnings} warning(s)`,
        },
        {
          id: "eng.arch.oversized_budget",
          label: `Oversized files (>450 lines) <= ${EVAL_BUDGETS.engineering.maxOversizedFilesSoft}`,
          passed: arch.oversizedFiles <= EVAL_BUDGETS.engineering.maxOversizedFilesSoft,
          severity: "soft",
          details: `${arch.oversizedFiles}/${arch.totalSrcFiles} files exceed 450 LOC`,
        },
      ];

      const metrics: EvalMetric[] = [
        {
          id: "eng.vitest.passed",
          label: "Vitest Passed Tests",
          value: testsPassed,
          unit: "tests",
          direction: "higher",
          deltaMode: "absolute",
          warnDelta: 1,
          failDelta: 5,
          target: "100% pass",
        },
        {
          id: "eng.vitest.pass_rate",
          label: "Vitest Pass Rate",
          value: roundNum(testPassRate * 100, 2),
          unit: "%",
          direction: "higher",
          deltaMode: "absolute",
          failDelta: 0.01,
          target: "100%",
        },
        {
          id: "eng.lint.errors",
          label: "ESLint Errors",
          value: lintErrors,
          unit: "errors",
          direction: "lower",
          failDelta: 0,
          target: "0",
        },
        {
          id: "eng.lint.warnings",
          label: "ESLint Warnings",
          value: lintWarnings,
          unit: "warnings",
          direction: "lower",
          warnDelta: 3,
          failDelta: 10,
          target: `<=${EVAL_BUDGETS.engineering.maxLintWarningsSoft}`,
        },
        {
          id: "eng.arch.oversized_files",
          label: "Oversized Source Files (>450 LOC)",
          value: arch.oversizedFiles,
          unit: "files",
          direction: "lower",
          warnDelta: 2,
          failDelta: 5,
          target: `<=${EVAL_BUDGETS.engineering.maxOversizedFilesSoft}`,
        },
        {
          id: "eng.vitest.duration_ms",
          label: "Vitest Duration",
          value: vitestRes.durationMs,
          unit: "ms",
          direction: "lower",
          deltaMode: "percent",
          warnDelta: 30,
          target: "fast feedback",
        },
      ];

      // Transparent score (0-100):
      // 25 tsc + 20 lint 0-error + 30 vitest pass rate + 10 i18n parity + 15 code health
      const warningPenalty = Math.min(8, lintWarnings * 0.25);
      const sizePenalty = Math.min(7, arch.oversizedFiles * 0.35);
      const score = clampScore(
        (tscRes.exitCode === 0 ? 25 : 0) +
          (lintErrors === 0 && boundaryViolations === 0 ? 20 : 0) +
          testPassRate * 30 +
          (arch.missingEnLocales.length === 0 ? 10 : 0) +
          Math.max(0, 15 - warningPenalty - sizePenalty)
      );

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
        notes: [
          `Scanned ${arch.totalSrcFiles} TypeScript files in src/ (largest: ${arch.maxFileLines} LOC, ${arch.migrationsCount} Drizzle migrations).`,
        ],
      };
    } finally {
      fs.rmSync(tmpDir, { recursive: true, force: true });
    }
  },
};
