import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { spawn } from "node:child_process";
import { once } from "node:events";
import { createServer } from "node:net";
import { setTimeout as sleep } from "node:timers/promises";
import AxeBuilder from "@axe-core/playwright";
import { chromium } from "playwright-core";
import { EVAL_BUDGETS } from "../config";
import {
  childEnvironment,
  shouldRunInTier,
  clampScore,
  execCommand,
  type EvalGate,
  type EvalMetric,
  type EvalSuite,
} from "../core";

const CORE_ROUTES = [
  "/",
  "/study",
  "/mastery",
  "/library",
  "/courses",
  "/notes",
  "/chat",
  "/settings",
];

function launchBrowser() {
  const options =
    process.env.CHROMIUM_EXECUTABLE_PATH
      ? { executablePath: process.env.CHROMIUM_EXECUTABLE_PATH }
      : process.platform === "win32"
        ? { channel: "msedge" }
        : {};
  return chromium.launch({ ...options, env: childEnvironment() });
}

interface RouteAuditFinding {
  theme: string;
  route: string;
  viewport: string;
  overflowPx: number;
  keyboardFocus: boolean;
  consoleErrors: string[];
  pageErrors: string[];
  criticalSeriousA11y: Array<{ id: string; impact: string; nodes: number }>;
  moderateMinorA11yCount: number;
}

async function auditRoutesWithPlaywright(
  rootDir: string,
  expandedMatrix: boolean
): Promise<{
  findings: RouteAuditFinding[];
  totalConsoleErrors: number;
  totalPageErrors: number;
  overflowRoutes: number;
  criticalSeriousViolations: number;
  moderateMinorViolations: number;
}> {
  const host = "127.0.0.1";
  const sock = createServer().listen(0, host);
  await once(sock, "listening");
  const port = (sock.address() as { port: number }).port;
  await new Promise<void>((resolve) => sock.close(() => resolve()));

  const origin = `http://${host}:${port}`;
  const dataDir = fs.mkdtempSync(path.join(os.tmpdir(), "pw-eval-ux-"));
  const app = spawn(
    process.execPath,
    ["node_modules/next/dist/bin/next", "start", "-H", host, "-p", String(port)],
    {
      cwd: rootDir,
      env: {
        ...childEnvironment(),
        PAGEWISE_DATA_DIR: dataDir,
        PAGEWISE_HOST: host,
        PAGEWISE_SECRET: "",
      },
      stdio: "ignore",
      windowsHide: true,
    }
  );

  const findings: RouteAuditFinding[] = [];
  let totalConsoleErrors = 0;
  let totalPageErrors = 0;
  let overflowRoutes = 0;
  let criticalSeriousViolations = 0;
  let moderateMinorViolations = 0;

  try {
    let ready = false;
    for (let i = 0; i < 60; i++) {
      if (app.exitCode !== null) break;
      if (await fetch(origin + "/api/health").then((r) => r.ok).catch(() => false)) {
        ready = true;
        break;
      }
      await sleep(300);
    }
    if (!ready) throw new Error("Local server failed to start for UX/A11y audit.");

    const browser = await launchBrowser();
    try {
      const themes = expandedMatrix ? ["light", "dark", "sepia"] : ["light", "dark"];
      const viewports = expandedMatrix
        ? [
            { name: "desktop-1366", width: 1366, height: 768 },
            { name: "tablet-820", width: 820, height: 1180 },
            { name: "mobile-390", width: 390, height: 844 },
          ]
        : [
            { name: "desktop-1366", width: 1366, height: 768 },
            { name: "mobile-390", width: 390, height: 844 },
          ];

      for (const theme of themes) {
        const themeViewports = theme === "light" ? viewports : [viewports[0]];
        for (const vp of themeViewports) {
          const context = await browser.newContext({
            baseURL: origin,
            viewport: { width: vp.width, height: vp.height },
          });
          await context.addInitScript((t) => {
            localStorage.setItem("pw_theme", t);
          }, theme);
          const page = await context.newPage();
          page.setDefaultTimeout(20_000);

          for (const route of CORE_ROUTES) {
            const consoleErrors: string[] = [];
            const pageErrors: string[] = [];

            const onConsole = (msg: { type(): string; text(): string }) => {
              if (msg.type() === "error") consoleErrors.push(msg.text());
            };
            const onPageError = (err: Error) => pageErrors.push(err.message);

            page.on("console", onConsole);
            page.on("pageerror", onPageError);

            await page.goto(route, { waitUntil: "networkidle" }).catch(async () => {
              await page.goto(route, { waitUntil: "domcontentloaded" });
            });
            await page.waitForTimeout(350);

            const overflowPx = await page.evaluate(() =>
              Math.max(0, Math.round(document.documentElement.scrollWidth - window.innerWidth))
            );

            const criticalSeriousA11y: Array<{ id: string; impact: string; nodes: number }> = [];
            let moderateMinorA11yCount = 0;

            // Run axe-core WCAG 2.0/2.1 A + AA audit on desktop viewport for every theme x route
            if (vp.name === "desktop-1366") {
              const axeRes = await new AxeBuilder({ page })
                .withTags(["wcag2a", "wcag2aa", "wcag21a", "wcag21aa"])
                .analyze();

              for (const v of axeRes.violations) {
                const impact = v.impact ?? "minor";
                if (impact === "critical" || impact === "serious") {
                  criticalSeriousA11y.push({
                    id: v.id,
                    impact,
                    nodes: v.nodes.length,
                  });
                  criticalSeriousViolations += 1;
                } else {
                  moderateMinorA11yCount += 1;
                  moderateMinorViolations += 1;
                }
              }
            }

            await page.keyboard.press("Tab");
            const keyboardFocus = await page.evaluate(() => document.activeElement !== null &&
              document.activeElement !== document.body && document.activeElement.getClientRects().length > 0);
            page.off("console", onConsole);
            page.off("pageerror", onPageError);

            totalConsoleErrors += consoleErrors.length;
            totalPageErrors += pageErrors.length;
            if (overflowPx > 1) overflowRoutes += 1;

            findings.push({
              theme,
              route,
              viewport: vp.name,
              keyboardFocus,
              overflowPx,
              consoleErrors,
              pageErrors,
              criticalSeriousA11y,
              moderateMinorA11yCount,
            });
          }

          await context.close();
        }
      }
    } finally {
      await browser.close();
    }
  } finally {
    if (app.exitCode === null && !app.signalCode) {
      const exited = once(app, "exit");
      app.kill();
      await exited;
    }
    fs.rmSync(dataDir, { recursive: true, force: true });
  }

  return {
    findings,
    totalConsoleErrors,
    totalPageErrors,
    overflowRoutes,
    criticalSeriousViolations,
    moderateMinorViolations,
  };
}

export const uxA11ySuite: EvalSuite = {
  id: "ux-a11y",
  name: "UI/UX Regressions & WCAG Accessibility",
  pillar: "ux_a11y",
  minTier: "standard",
  description:
    "Runs responsive UI interaction regressions (`test:ui`), layout overflow & runtime error checks, and automated axe-core WCAG 2A/2AA accessibility audits across core routes.",

  async run(ctx) {
    const start = performance.now();
    const nextBuildIdPath = path.join(ctx.rootDir, ".next", "BUILD_ID");

    if (!fs.existsSync(nextBuildIdPath)) {
      return {
        suiteId: this.id,
        name: this.name,
        pillar: this.pillar,
        minTier: this.minTier,
        status: "fail",
        durationMs: Math.round(performance.now() - start),
        score: 0,
        metrics: [],
        gates: [
          {
            id: "ux.build_present",
            label: "Production `.next` build exists",
            passed: false,
            severity: "hard",
            details: "Run `npm run build` (or run via standard tier after functional suite).",
          },
        ],
      };
    }

    const uiRegRes = await execCommand("npm", ["run", "test:ui"], {
      cwd: ctx.rootDir,
      timeoutMs: 180_000,
      streamOutput: ctx.verbose,
    });

    const audit = await auditRoutesWithPlaywright(ctx.rootDir, shouldRunInTier("deep", ctx.tier));

    const auditedThemes = shouldRunInTier("deep", ctx.tier) ? ["light", "dark", "sepia"] : ["light", "dark"];
    const criticalSummary = audit.findings
      .flatMap((f) =>
        f.criticalSeriousA11y.map(
          (v) => `${f.theme}:${f.route}:${v.id}(${v.impact}, ${v.nodes}n)`
        )
      )
      .slice(0, 8)
      .join(", ");

    const overflowSummary = audit.findings
      .filter((f) => f.overflowPx > 1)
      .map((f) => `${f.theme}:${f.route}@${f.viewport}(+${f.overflowPx}px)`)
      .join(", ");

    const focusFailures = audit.findings.filter(f => !f.keyboardFocus);
    const gates: EvalGate[] = [
      { id: "ux.keyboard", label: "Tab reaches a visible focus target", severity: "soft",
        passed: !focusFailures.length, details: focusFailures.map(f => f.route).join(", ") },
      {
        id: "ux.ui_regressions",
        label: "Responsive UI regression suite (`test:ui`)",
        passed: uiRegRes.exitCode === 0,
        severity: "hard",
        details:
          uiRegRes.exitCode === 0
            ? `Passed (${(uiRegRes.durationMs / 1000).toFixed(1)}s)`
            : (uiRegRes.stderr || uiRegRes.stdout).trim().split("\n").slice(-2).join(" | "),
      },
      {
        id: "ux.runtime.zero_page_errors",
        label: "Zero uncaught page errors across core routes",
        passed: audit.totalPageErrors <= EVAL_BUDGETS.uxA11y.maxPageErrors,
        severity: "hard",
        details: `${audit.totalPageErrors} uncaught page error(s)`,
      },
      {
        id: "ux.runtime.zero_console_errors",
        label: "Zero console errors across core routes",
        passed: audit.totalConsoleErrors <= EVAL_BUDGETS.uxA11y.maxConsoleErrors,
        severity: "hard",
        details: `${audit.totalConsoleErrors} console error(s)`,
      },
      {
        id: "ux.layout.zero_overflow",
        label: "Zero horizontal overflow across desktop & mobile viewports",
        passed: audit.overflowRoutes <= EVAL_BUDGETS.uxA11y.maxHorizontalOverflowRoutes,
        severity: "hard",
        details:
          audit.overflowRoutes === 0
            ? `0/${audit.findings.length} route-viewport checks overflowed`
            : overflowSummary,
      },
      {
        id: "ux.a11y.wcag_critical_serious",
        label: `Zero critical/serious axe-core WCAG 2A/2AA violations (${auditedThemes.join("+")})`,
        passed:
          audit.criticalSeriousViolations <=
          EVAL_BUDGETS.uxA11y.maxAxeCriticalViolations +
            EVAL_BUDGETS.uxA11y.maxAxeSeriousViolations,
        severity: "hard",
        details:
          audit.criticalSeriousViolations === 0
            ? `0 critical/serious violations across ${CORE_ROUTES.length} routes x ${auditedThemes.length} themes`
            : `${audit.criticalSeriousViolations} violation(s): ${criticalSummary}`,
      },
      {
        id: "ux.a11y.moderate_budget",
        label: `Moderate/minor axe-core issues <= ${EVAL_BUDGETS.uxA11y.maxAxeModerateSoft}`,
        passed: audit.moderateMinorViolations <= EVAL_BUDGETS.uxA11y.maxAxeModerateSoft,
        severity: "soft",
        details: `${audit.moderateMinorViolations} moderate/minor rule hit(s)`,
      },
    ];

    const metrics: EvalMetric[] = [
      {
        id: "ux.keyboard.focus_failures", label: "No visible focus after Tab",
        value: focusFailures.length, unit: "checks", direction: "lower", target: "0",
      },
      {
        id: "ux.runtime.page_errors",
        label: "Uncaught Page Errors",
        value: audit.totalPageErrors,
        unit: "errors",
        direction: "lower",
        failDelta: 0,
        target: "0",
      },
      {
        id: "ux.runtime.console_errors",
        label: "Browser Console Errors",
        value: audit.totalConsoleErrors,
        unit: "errors",
        direction: "lower",
        failDelta: 0,
        target: "0",
      },
      {
        id: "ux.layout.overflow_routes",
        label: "Horizontal Overflow Checks Failed",
        value: audit.overflowRoutes,
        unit: "routes",
        direction: "lower",
        failDelta: 0,
        target: "0",
      },
      {
        id: "ux.a11y.critical_serious_violations",
        label: "WCAG Critical/Serious Violations",
        value: audit.criticalSeriousViolations,
        unit: "rules",
        direction: "lower",
        failDelta: 0,
        target: "0",
      },
      {
        id: "ux.a11y.moderate_minor_violations",
        label: "WCAG Moderate/Minor Violations",
        value: audit.moderateMinorViolations,
        unit: "rules",
        direction: "lower",
        warnDelta: 2,
        target: `<=${EVAL_BUDGETS.uxA11y.maxAxeModerateSoft}`,
      },
    ];

    const a11yPenalty =
      audit.criticalSeriousViolations * 6 + audit.moderateMinorViolations * 1.5;
    const score = clampScore(
      (uiRegRes.exitCode === 0 ? 30 : 0) +
        (audit.totalPageErrors === 0 && audit.totalConsoleErrors === 0 ? 25 : 0) +
        (audit.overflowRoutes === 0 ? 15 : 0) +
        Math.max(0, 30 - a11yPenalty)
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
        `Audited ${CORE_ROUTES.length} routes (${CORE_ROUTES.join(", ")}) across ${auditedThemes.join(", ")} themes with Playwright + axe-core WCAG 2A/2AA.`,
        ...(criticalSummary ? [`A11y critical/serious findings: ${criticalSummary}`] : []),
      ],
    };
  },
};
