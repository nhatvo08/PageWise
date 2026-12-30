import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { chromium } from "playwright-core";
import {
  shouldRunInTier,
  clampScore,
  execCommand,
  roundNum,
  type EvalGate,
  type EvalMetric,
  type EvalSuite,
} from "../core";

function hasPlaywrightChromium(): boolean {
  try {
    if (fs.existsSync(chromium.executablePath())) return true;
  } catch {
    // Fall back to Playwright browser cache inspection (e.g., --only-shell installs).
  }
  const cacheDirs = [
    process.env.PLAYWRIGHT_BROWSERS_PATH,
    process.platform === "win32"
      ? path.join(process.env.LOCALAPPDATA || os.homedir(), "ms-playwright")
      : process.platform === "darwin"
        ? path.join(os.homedir(), "Library", "Caches", "ms-playwright")
        : path.join(os.homedir(), ".cache", "ms-playwright"),
  ].filter((d): d is string => Boolean(d));
  for (const dir of cacheDirs) {
    try {
      if (fs.existsSync(dir) && fs.readdirSync(dir).some((entry) => entry.startsWith("chromium"))) {
        return true;
      }
    } catch {
      // Ignore unreadable cache dirs.
    }
  }
  return false;
}

function tailSummary(output: string): string {
  const lines = output
    .trim()
    .split(/\r?\n/)
    .map((l) => l.trim())
    .filter(Boolean);
  return lines.slice(-2).join(" | ").slice(0, 220);
}

export const functionalSuite: EvalSuite = {
  id: "functional-e2e",
  name: "Build, API Smoke & E2E Journeys",
  pillar: "functional",
  minTier: "standard",
  description:
    "Verifies production Next.js build, isolated SQLite API smoke (`smoke:local`), and Playwright E2E critical user journeys (`test:e2e`).",

  async run(ctx) {
    const start = performance.now();
    const buildDataDir = fs.mkdtempSync(path.join(os.tmpdir(), "pw-eval-build-"));

    try {
      const skipBuild = process.env.EVAL_SKIP_BUILD === "1";
      const runBuild = () =>
        execCommand("npm", ["run", "build"], {
          cwd: ctx.rootDir,
          env: { PAGEWISE_DATA_DIR: buildDataDir },
          timeoutMs: 600_000,
          streamOutput: ctx.verbose,
        });

      let buildRes = skipBuild
        ? { exitCode: 0, stdout: "Skipped via EVAL_SKIP_BUILD=1", stderr: "", durationMs: 0, timedOut: false }
        : await runBuild();

      // Recover once from stale/corrupted incremental `.next` artifacts (e.g. ENOENT pages-manifest.json on Windows)
      if (
        !skipBuild &&
        buildRes.exitCode !== 0 &&
        /ENOENT/i.test(buildRes.stderr + buildRes.stdout) &&
        /\.next[\\/]/i.test(buildRes.stderr + buildRes.stdout)
      ) {
        if (ctx.verbose) {
          console.log("[eval]   Detected stale `.next` artifact error; cleaning `.next` and retrying build once...");
        }
        fs.rmSync(path.join(ctx.rootDir, ".next"), { recursive: true, force: true });
        buildRes = await runBuild();
      }

      if (buildRes.exitCode !== 0) {
        return {
          suiteId: this.id,
          name: this.name,
          pillar: this.pillar,
          minTier: this.minTier,
          status: "fail",
          durationMs: Math.round(performance.now() - start),
          score: 0,
          metrics: [
            {
              id: "func.build.duration_ms",
              label: "Production Build Duration",
              value: buildRes.durationMs,
              unit: "ms",
              direction: "lower",
            },
          ],
          gates: [
            {
              id: "func.build",
              label: "Production `npm run build` succeeds",
              passed: false,
              severity: "hard",
              details: tailSummary(buildRes.stderr || buildRes.stdout),
            },
          ],
        };
      }

      const smokeLocalRes = await execCommand("npm", ["run", "smoke:local"], {
        cwd: ctx.rootDir,
        timeoutMs: 120_000,
        streamOutput: ctx.verbose,
      });

      const e2eRes = await execCommand("npm", ["run", "test:e2e"], {
        cwd: ctx.rootDir,
        timeoutMs: 180_000,
        streamOutput: ctx.verbose,
      });

      const canRunOfficeSmoke =
        process.platform === "win32" ||
        Boolean(process.env.PW_BROWSER) ||
        Boolean(process.env.CHROMIUM_EXECUTABLE_PATH) ||
        hasPlaywrightChromium();
      const officeSmokeRes =
        shouldRunInTier("deep", ctx.tier) && canRunOfficeSmoke
          ? await execCommand("npm", ["run", "smoke:office"], {
              cwd: ctx.rootDir,
              timeoutMs: 180_000,
              streamOutput: ctx.verbose,
            })
          : null;

      const gates: EvalGate[] = [
        {
          id: "func.build",
          label: "Production `npm run build` succeeds",
          passed: buildRes.exitCode === 0,
          severity: "hard",
          skipped: skipBuild,
          details: skipBuild
            ? "Reused existing build (EVAL_SKIP_BUILD=1)"
            : `Built in ${(buildRes.durationMs / 1000).toFixed(1)}s`,
        },
        {
          id: "func.smoke.local",
          label: "Local SQLite, API, Upload, Reader & XLSX smoke (`smoke:local`)",
          passed: smokeLocalRes.exitCode === 0,
          severity: "hard",
          details:
            smokeLocalRes.exitCode === 0
              ? `Passed (${(smokeLocalRes.durationMs / 1000).toFixed(1)}s)`
              : tailSummary(smokeLocalRes.stderr || smokeLocalRes.stdout),
        },
        {
          id: "func.e2e.ui_smoke",
          label: "Playwright end-to-end user journeys (`test:e2e`)",
          passed: e2eRes.exitCode === 0,
          severity: "hard",
          details:
            e2eRes.exitCode === 0
              ? `Passed (${(e2eRes.durationMs / 1000).toFixed(1)}s)`
              : tailSummary(e2eRes.stderr || e2eRes.stdout),
        },
        ...(officeSmokeRes
          ? [
              {
                id: "func.smoke.office",
                label: "Office Artifact Studio browser smoke (`smoke:office`)",
                passed: officeSmokeRes.exitCode === 0,
                severity: "hard" as const,
                details:
                  officeSmokeRes.exitCode === 0
                    ? `Passed (${(officeSmokeRes.durationMs / 1000).toFixed(1)}s)`
                    : tailSummary(officeSmokeRes.stderr || officeSmokeRes.stdout),
              },
            ]
          : shouldRunInTier("deep", ctx.tier) ? [{ id: "func.smoke.office", label: "Office smoke requires browser", skipped: true, severity: "hard" as const, passed: false }] : []),
      ];

      const passedCount = gates.filter((g) => !g.skipped && g.passed).length;
      const passRate = roundNum(passedCount / gates.filter((g) => !g.skipped).length, 4);

      const metrics: EvalMetric[] = [
        {
          id: "func.suites.pass_rate",
          label: "Functional & E2E Pass Rate",
          value: roundNum(passRate * 100, 1),
          unit: "%",
          direction: "higher",
          failDelta: 0.1,
          target: "100%",
        },
        ...(!skipBuild
          ? [
              {
                id: "func.build.duration_ms",
                label: "Production Build Duration",
                value: buildRes.durationMs,
                unit: "ms",
                direction: "lower" as const,
                deltaMode: "percent" as const,
                warnDelta: 30,
              },
            ]
          : []),
        {
          id: "func.e2e.duration_ms",
          label: "E2E Smoke Duration",
          value: e2eRes.durationMs,
          unit: "ms",
          direction: "lower",
          deltaMode: "percent",
          warnDelta: 35,
        },
      ];

      const allHardPassed = gates.every((g) => g.skipped || g.passed);

      return {
        suiteId: this.id,
        name: this.name,
        pillar: this.pillar,
        minTier: this.minTier,
        status: allHardPassed ? "pass" : "fail",
        durationMs: Math.round(performance.now() - start),
        score: clampScore(passRate * 100),
        metrics,
        gates,
      };
    } finally {
      fs.rmSync(buildDataDir, { recursive: true, force: true });
    }
  },
};
