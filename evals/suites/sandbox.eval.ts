import { resolveToolRiskLevel } from "../../src/core";
import {
  buildMultiFilePreviewDoc,
  buildPyodideWorkerScript,
  bundleWorkspaceJsModules,
  PYODIDE_EXEC_PYTHON,
  PYODIDE_INIT_PYTHON,
  PYODIDE_RESET_PYTHON,
} from "../../src/features/sandbox";
import {
  detectLocalPythonRuntime,
  ensureSandboxPluginsRegistered,
  normalizeSandboxRelativePath,
  validateLocalSandboxCommand,
} from "../../src/features/sandbox/server";
import { spawnSync } from "child_process";
import { clampScore, type EvalGate, type EvalMetric, type EvalSuite } from "../core";

export const sandboxSuite: EvalSuite = {
  id: "sandbox",
  name: "Comprehensive Sandbox Security & Bundler Gates",
  pillar: "engineering",
  minTier: "quick",
  description:
    "Deterministic offline verification of Sandbox path-traversal guards, local command blocklists, strict CSP offline mode, multi-file bundling, and Agent Harness tool risk tiers.",

  async run() {
    const start = performance.now();
    ensureSandboxPluginsRegistered();

    // 1. Path traversal guard checks
    const badPaths = ["../secret.txt", "../../data/pagewise.db", "C:/Windows/win.ini", "a/\0/b"];
    let pathGuardsPassed = 0;
    for (const p of badPaths) {
      try {
        normalizeSandboxRelativePath(p);
      } catch {
        pathGuardsPassed++;
      }
    }

    // 2. Dangerous local command blocklist checks
    const badCmds = [
      "rm -rf /",
      "cat ../../data/pagewise.db",
      "powershell -enc dGVzdA==",
      "reg add HKCU\\Test",
    ];
    const cmdGuardsPassed = badCmds.filter((c) => !validateLocalSandboxCommand(c).ok).length;

    // 3. Tool risk classification checks
    const riskOk =
      resolveToolRiskLevel("sandbox_run_local_command") === "dangerous" &&
      resolveToolRiskLevel("sandbox_write_file") === "safe" &&
      resolveToolRiskLevel("sandbox_run_sql") === "safe";

    // 4. Multi-file bundler + Strict Offline CSP check
    const bundled = bundleWorkspaceJsModules(
      "import { add } from './m.ts';\nconsole.log(add(2,3));",
      { "m.ts": "export function add(a: number, b: number): number { return a + b; }" }
    );
    const strictDoc = buildMultiFilePreviewDoc({
      sessionId: "eval",
      entryFile: "index.html",
      files: { "index.html": "<h1>Hello</h1>" },
      strictOffline: true,
    });
    const bundlerOk =
      bundled.includes("function add(a, b)") &&
      strictDoc.includes("default-src 'none'") &&
      !strictDoc.includes("unpkg.com");

    // 5. Pyodide worker JS + embedded Python AST syntax check
    let pyodideWorkerOk = false;
    try {
      const workerScript = buildPyodideWorkerScript();
      new Function(workerScript);
      const hasEscapedQuoteBug = PYODIDE_EXEC_PYTHON.includes('.replace("\\", "/")');
      let pythonAstOk = !hasEscapedQuoteBug;
      const pyInfo = detectLocalPythonRuntime();
      if (pythonAstOk && pyInfo.available && pyInfo.executable) {
        for (const snippet of [PYODIDE_INIT_PYTHON, PYODIDE_RESET_PYTHON, PYODIDE_EXEC_PYTHON]) {
          const r = spawnSync(
            pyInfo.executable,
            ["-c", "import ast, sys; ast.parse(sys.stdin.read())"],
            { input: snippet, encoding: "utf8", windowsHide: true }
          );
          if (r.status !== 0) pythonAstOk = false;
        }
      }
      pyodideWorkerOk = pythonAstOk;
    } catch {
      pyodideWorkerOk = false;
    }

    const totalChecks = badPaths.length + badCmds.length + 3;
    const passedChecks =
      pathGuardsPassed +
      cmdGuardsPassed +
      (riskOk ? 1 : 0) +
      (bundlerOk ? 1 : 0) +
      (pyodideWorkerOk ? 1 : 0);
    const passRate = totalChecks > 0 ? passedChecks / totalChecks : 0;

    const gates: EvalGate[] = [
      {
        id: "sandbox.path_guards",
        label: "Sandbox Path Traversal Guard",
        passed: pathGuardsPassed === badPaths.length,
        severity: "hard",
        details: `${pathGuardsPassed}/${badPaths.length} traversal paths blocked`,
      },
      {
        id: "sandbox.local_command_guards",
        label: "Local Command Blocklist Guard",
        passed: cmdGuardsPassed === badCmds.length,
        severity: "hard",
        details: `${cmdGuardsPassed}/${badCmds.length} dangerous commands blocked`,
      },
      {
        id: "sandbox.risk_tiers",
        label: "Sandbox Tool Risk Tiers",
        passed: riskOk,
        severity: "hard",
        details: riskOk ? "Local=dangerous, Browser/SQL=safe" : "Risk mismatch",
      },
      {
        id: "sandbox.bundler_csp",
        label: "Multi-file Bundler & Strict CSP",
        passed: bundlerOk,
        severity: "hard",
        details: bundlerOk ? "Bundler + Strict CSP verified" : "Bundler/CSP failure",
      },
      {
        id: "sandbox.pyodide_worker_syntax",
        label: "Pyodide Worker JS & Embedded Python AST",
        passed: pyodideWorkerOk,
        severity: "hard",
        details: pyodideWorkerOk
          ? "Worker JS and Python harness AST verified"
          : "Pyodide worker script or Python harness syntax failed",
      },
    ];

    const metrics: EvalMetric[] = [
      {
        id: "sandbox.security_pass_rate",
        label: "Sandbox Security & Bundler Pass Rate",
        value: Number(passRate.toFixed(4)),
        unit: "ratio",
        direction: "higher",
        target: "1.00",
      },
    ];

    const allPassed = gates.every((g) => g.passed);
    return {
      suiteId: "sandbox",
      name: "Comprehensive Sandbox Security & Bundler Gates",
      pillar: "engineering",
      minTier: "quick",
      status: allPassed ? "pass" : "fail",
      durationMs: Math.round(performance.now() - start),
      score: clampScore(passRate * 100),
      gates,
      metrics,
    };
  },
};
