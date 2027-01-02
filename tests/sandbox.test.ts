import fs from "fs";
import os from "os";
import path from "path";
import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { getDb, resetDbForTests, schema } from "@/db";
import { aiToolRegistry, resolveToolRiskLevel } from "@/core";
import {
  awaitClientSandboxExecution,
  buildSandboxTools,
  createSandboxSnapshot,
  deleteSandboxFile,
  detectLocalPythonRuntime,
  ensureSandboxPluginsRegistered,
  executeLocalPythonCode,
  executeLocalSandboxCommand,
  executeSandboxSql,
  exportSandboxZipBuffer,
  getSandboxNotebook,
  inspectSandboxSqlSchema,
  listSandboxFiles,
  listSandboxRuns,
  listSandboxSnapshots,
  normalizeSandboxRelativePath,
  patchSandboxFileText,
  readSandboxFileText,
  recordSandboxRun,
  renameSandboxFile,
  resolveClientSandboxExecution,
  restoreSandboxSnapshot,
  rewriteWindowsPythonCommand,
  saveSandboxNotebook,
  validateLocalSandboxCommand,
  writeSandboxFileText,
} from "@/features/sandbox/server";
import {
  buildMultiFilePreviewDoc,
  buildPyodideWorkerScript,
  bundleWorkspaceJsModules,
  PYODIDE_EXEC_PYTHON,
  PYODIDE_INIT_PYTHON,
  PYODIDE_RESET_PYTHON,
  transpileLightweightTs,
} from "@/features/sandbox";
import { spawnSync } from "child_process";

describe("Comprehensive AI & User Sandbox", () => {
  let tmpDir: string;
  let prevDataDir: string | undefined;
  let prevPublic: string | undefined;
  let sessionId: string;
  let courseSessionId: string;

  beforeEach(() => {
    prevDataDir = process.env.PAGEWISE_DATA_DIR;
    prevPublic = process.env.PAGEWISE_PUBLIC;
    delete process.env.PAGEWISE_PUBLIC;
    tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), "pw-sandbox-test-"));
    process.env.PAGEWISE_DATA_DIR = tmpDir;
    resetDbForTests();

    const db = getDb();
    const now = Date.now();
    sessionId = "sess_sandbox_1";
    db.insert(schema.chatSessions)
      .values({
        id: sessionId,
        kind: "standalone",
        title: "Sandbox Test Session",
        createdAt: now,
        updatedAt: now,
      })
      .run();

    db.insert(schema.courses)
      .values({
        id: "course_sb_1",
        title: "Sandbox Course",
        createdAt: now,
        updatedAt: now,
      })
      .run();

    courseSessionId = "csess_sandbox_1";
    db.insert(schema.courseChatSessions)
      .values({
        id: courseSessionId,
        courseId: "course_sb_1",
        title: "Course Sandbox Chat",
        createdAt: now,
        updatedAt: now,
      })
      .run();
  });

  afterEach(() => {
    resetDbForTests();
    if (prevDataDir === undefined) delete process.env.PAGEWISE_DATA_DIR;
    else process.env.PAGEWISE_DATA_DIR = prevDataDir;
    if (prevPublic === undefined) delete process.env.PAGEWISE_PUBLIC;
    else process.env.PAGEWISE_PUBLIC = prevPublic;
    fs.rmSync(tmpDir, { recursive: true, force: true });
  });

  it("supports unified read-write FS CRUD, patching, renaming, ZIP export, and Course sessions", async () => {
    const scope = { sessionId };
    writeSandboxFileText({ scope, relativePath: "src/app.py", content: "x = 1\nprint(x)\n" });
    expect(listSandboxFiles(scope).map((f) => f.relativePath)).toEqual(["src/app.py"]);

    patchSandboxFileText({
      scope,
      relativePath: "src/app.py",
      edits: [{ find: "x = 1", replace: "x = 42" }],
    });
    expect(readSandboxFileText(scope, "src/app.py").content).toContain("x = 42");

    renameSandboxFile({ scope, oldPath: "src/app.py", newPath: "main.py" });
    expect(listSandboxFiles(scope).map((f) => f.relativePath)).toEqual(["main.py"]);

    const zip = await exportSandboxZipBuffer(scope);
    expect(zip.byteLength).toBeGreaterThan(40);

    // Reject path traversal
    expect(() => normalizeSandboxRelativePath("../../etc/passwd")).toThrow();
    expect(() => normalizeSandboxRelativePath("C:/Windows/win.ini")).toThrow();

    // Course chat sessions share the same unified FS cleanly
    const courseScope = { sessionId: courseSessionId };
    writeSandboxFileText({ scope: courseScope, relativePath: "lab.py", content: "print('course')" });
    expect(readSandboxFileText(courseScope, "lab.py").content).toBe("print('course')");
  });

  it("creates snapshots and restores edited or deleted files cleanly", () => {
    const scope = { sessionId };
    writeSandboxFileText({ scope, relativePath: "a.txt", content: "v1" });
    writeSandboxFileText({ scope, relativePath: "b.txt", content: "keep" });

    const snap = createSandboxSnapshot({ scope, label: "Checkpoint 1", source: "user" });
    expect(snap.fileCount).toBe(2);

    writeSandboxFileText({ scope, relativePath: "a.txt", content: "v2-broken" });
    deleteSandboxFile(scope, "b.txt");
    writeSandboxFileText({ scope, relativePath: "extra.txt", content: "remove-me" });

    const restored = restoreSandboxSnapshot({ scope, snapshotId: snap.id });
    expect(restored.restoredCount).toBe(2);
    expect(listSandboxFiles(scope).map((f) => f.relativePath)).toEqual(["a.txt", "b.txt"]);
    expect(readSandboxFileText(scope, "a.txt").content).toBe("v1");
    expect(readSandboxFileText(scope, "b.txt").content).toBe("keep");
    expect(listSandboxSnapshots(sessionId).length).toBeGreaterThanOrEqual(2);
  });

  it("auto-loads CSV and JSON workspace files into the SQL sandbox and exports query CSV", () => {
    const scope = { sessionId };
    writeSandboxFileText({
      scope,
      relativePath: "sales.csv",
      content: "region,revenue\nAPAC,100\nAPAC,250\nEMEA,180\n",
    });
    writeSandboxFileText({
      scope,
      relativePath: "targets.json",
      content: JSON.stringify([
        { region: "APAC", goal: 300 },
        { region: "EMEA", goal: 200 },
      ]),
    });

    const tables = inspectSandboxSqlSchema(scope);
    expect(tables.map((t) => t.name).sort()).toEqual(["sales", "targets"]);

    const res = executeSandboxSql({
      scope,
      sql: "SELECT s.region, SUM(s.revenue) AS total, t.goal FROM sales s JOIN targets t ON s.region = t.region GROUP BY s.region ORDER BY total DESC;",
      exportCsvPath: "output/summary.csv",
    });
    expect(res.ok).toBe(true);
    expect(res.tables[0].rows).toEqual([
      ["APAC", 350, 300],
      ["EMEA", 180, 200],
    ]);
    expect(res.exportedPath).toBe("output/summary.csv");
    expect(readSandboxFileText(scope, "output/summary.csv").content).toContain("APAC,350,300");

    // Security: ATTACH DATABASE must be blocked
    const blocked = executeSandboxSql({
      scope,
      sql: "ATTACH DATABASE './data/pagewise.db' AS host;",
    });
    expect(blocked.ok).toBe(false);
  });

  it("enforces Local Runtime security guards and syncs created files back to Workspace", async () => {
    const scope = { sessionId };
    expect(validateLocalSandboxCommand("rm -rf /").ok).toBe(false);
    expect(validateLocalSandboxCommand("cat ../../data/pagewise.db").ok).toBe(false);
    expect(validateLocalSandboxCommand("powershell -enc AAAA").ok).toBe(false);

    // Public mode blocks local runtime unconditionally
    process.env.PAGEWISE_PUBLIC = "1";
    const pubBlocked = await executeLocalSandboxCommand({
      scope,
      command: "node -e \"console.log(1)\"",
      bypassSettingCheck: true,
    });
    expect(pubBlocked.ok).toBe(false);
    delete process.env.PAGEWISE_PUBLIC;

    // Isolated execution with secret scrubbing & output sync
    process.env.PAGEWISE_TEST_SECRET = "should_not_leak";
    const res = await executeLocalSandboxCommand({
      scope,
      command:
        "node -e \"const fs=require('fs'); console.log('secret=' + (process.env.PAGEWISE_TEST_SECRET||'none')); fs.writeFileSync('local_out.txt','synced-ok');\"",
      bypassSettingCheck: true,
    });
    delete process.env.PAGEWISE_TEST_SECRET;
    expect(res.ok).toBe(true);
    expect(res.stdout).toContain("secret=none");
    expect(res.syncedFiles).toContain("local_out.txt");
    expect(readSandboxFileText(scope, "local_out.txt").content).toBe("synced-ok");
  });

  it("resolves live bidirectional client-tool bridge and records runs + notebooks", async () => {
    const pending = awaitClientSandboxExecution({
      runId: "run_live_1",
      toolCallId: "tc_py_1",
      timeoutMs: 5_000,
    });

    const resolved = resolveClientSandboxExecution("run_live_1", {
      toolCallId: "tc_py_1",
      outcome: "ok",
      stdout: "42\n",
      stderr: "",
      images: [],
      outputFiles: [],
      durationMs: 120,
    });
    expect(resolved).toBe(true);
    const payload = await pending;
    expect(payload?.stdout).toBe("42\n");

    recordSandboxRun({
      sessionId,
      runtime: "pyodide",
      trigger: "user",
      entryFile: "analysis.py",
      code: "print(42)",
      outcome: "ok",
      stdout: "42\n",
      durationMs: 120,
    });
    expect(listSandboxRuns(sessionId)).toHaveLength(1);

    saveSandboxNotebook(sessionId, [
      { id: "c1", kind: "python", source: "x = 10" },
      { id: "c2", kind: "sql", source: "SELECT 1;" },
    ]);
    expect(getSandboxNotebook(sessionId)).toHaveLength(2);
  });

  it("bundles multi-file React/HTML preview with strict offline CSP and transpiles TS modules", () => {
    const bundledTs = bundleWorkspaceJsModules(
      "import { double } from './math.ts';\nconst out: number = double(21);\nconsole.log(out);",
      { "math.ts": "export function double(n: number): number { return n * 2; }" },
      "main.ts"
    );
    expect(bundledTs).toContain("function double(n)");
    expect(transpileLightweightTs("const x: string = 'ok' as string;")).not.toContain(": string");

    const previewReact = buildMultiFilePreviewDoc({
      sessionId,
      entryFile: "App.tsx",
      files: {
        "styles.css": ".hero { color: red; }",
        "Badge.tsx": "export function Badge() { return <span>Hi</span>; }",
        "App.tsx": "import './styles.css';\nimport { Badge } from './Badge.tsx';\nexport default function App(){ return <Badge/>; }",
      },
      strictOffline: false,
    });
    expect(previewReact).toContain(".hero { color: red; }");
    expect(previewReact).toContain("function Badge()");

    const strictReact = buildMultiFilePreviewDoc({
      sessionId,
      entryFile: "App.tsx",
      files: { "App.tsx": "export default function App(){ return <div/>; }" },
      strictOffline: true,
    });
    expect(strictReact).toContain("Strict Offline Mode");
    expect(strictReact).toContain("default-src 'none'");
  });

  it("registers Sandbox plugins & risk tiers accurately (dangerous for Local, safe for Browser)", async () => {
    ensureSandboxPluginsRegistered();
    expect(aiToolRegistry.has("sandbox.tools")).toBe(true);
    expect(resolveToolRiskLevel("sandbox_run_local_command")).toBe("dangerous");
    expect(resolveToolRiskLevel("sandbox_write_file")).toBe("safe");
    expect(resolveToolRiskLevel("run_workspace_python")).toBe("safe");
    expect(resolveToolRiskLevel("sandbox_run_sql")).toBe("safe");

    const tools = buildSandboxTools({ sessionId, locale: "en" });
    expect(tools.sandbox_write_file).toBeDefined();
    expect(tools.run_workspace_js).toBeDefined();
    expect(tools.run_workspace_python).toBeDefined();
    expect(tools.sandbox_run_sql).toBeDefined();
    expect(tools.sandbox_preview_web).toBeDefined();
    // Local-first default exposes local shell tool on local installs (always dangerous/approval-gated)
    expect(tools.sandbox_run_local_command).toBeDefined();

    // Public/cloud mode removes local shell tool unconditionally
    process.env.PAGEWISE_PUBLIC = "1";
    const cloudTools = buildSandboxTools({ sessionId, locale: "en" });
    expect(cloudTools.sandbox_run_local_command).toBeUndefined();
    delete process.env.PAGEWISE_PUBLIC;
  });

  it("generates valid Pyodide worker JS and syntax-valid embedded Python harness scripts", () => {
    const workerScript = buildPyodideWorkerScript();
    // Valid JavaScript syntax check
    expect(() => new Function(workerScript)).not.toThrow();
    // Must not contain double-escape corruption like .replace("\", "/")
    expect(PYODIDE_EXEC_PYTHON).not.toContain('.replace("\\", "/")');
    expect(workerScript).toContain("loadPyodide");
    expect(workerScript).toContain("micropip");

    const pyInfo = detectLocalPythonRuntime();
    if (pyInfo.available && pyInfo.executable) {
      for (const snippet of [PYODIDE_INIT_PYTHON, PYODIDE_RESET_PYTHON, PYODIDE_EXEC_PYTHON]) {
        const res = spawnSync(
          pyInfo.executable,
          ["-c", "import ast, sys; ast.parse(sys.stdin.read())"],
          { input: snippet, encoding: "utf8", windowsHide: true }
        );
        expect(res.status, res.stderr).toBe(0);
      }
    }
  });

  it("executes local Python with /workspace mapping, REPL expr output, binary sync-back, and python3 Windows rewrite", async () => {
    const pyInfo = detectLocalPythonRuntime();
    if (!pyInfo.available) return;

    const scope = { sessionId };
    writeSandboxFileText({
      scope,
      relativePath: "data/scores.csv",
      content: "topic,score\nMath,88\nAI,96\n",
    });

    // 1. Local Python runner with /workspace + /output path aliasing & REPL expression display
    const pyRes = await executeLocalPythonCode({
      scope,
      code: [
        "import csv",
        "with open('/workspace/data/scores.csv', encoding='utf-8') as f:",
        "    rows = list(csv.DictReader(f))",
        "with open('/output/binary.bin', 'wb') as out:",
        "    out.write(bytes([0, 1, 2, 255]))",
        "print('rows:', len(rows))",
        "sum(int(r['score']) for r in rows)",
      ].join("\n"),
      bypassSettingCheck: true,
    });
    expect(pyRes.ok, pyRes.stderr).toBe(true);
    expect(pyRes.outcome).toBe("ok");
    expect(pyRes.stdout).toContain("rows: 2");
    expect(pyRes.stdout).toContain("184");
    expect(pyRes.syncedFiles).toContain("output/binary.bin");

    // 2. Clean SystemExit(0) preserves stdout and stays outcome=ok
    const exitRes = await executeLocalPythonCode({
      scope,
      code: "import sys\nprint('before-exit')\nsys.exit(0)",
      bypassSettingCheck: true,
    });
    expect(exitRes.ok).toBe(true);
    expect(exitRes.stdout).toContain("before-exit");

    // 3. Clean input() error message and focused traceback
    const inputRes = await executeLocalPythonCode({
      scope,
      code: "input('prompt: ')",
      bypassSettingCheck: true,
    });
    expect(inputRes.ok).toBe(false);
    expect(inputRes.stderr).toContain("EOFError");
    expect(inputRes.stderr).toContain("<pagewise-python>");

    // 4. Local terminal command `python3 -c ...` works even on Windows with broken Store stub
    const cmdRes = await executeLocalSandboxCommand({
      scope,
      command: 'python3 -c "print(6 * 7)"',
      bypassSettingCheck: true,
    });
    expect(cmdRes.ok, cmdRes.stderr).toBe(true);
    expect(cmdRes.stdout.trim()).toBe("42");

    // 5. Public/cloud mode blocks executeLocalPythonCode unconditionally
    process.env.PAGEWISE_PUBLIC = "1";
    const blockedPy = await executeLocalPythonCode({
      scope,
      code: "print(1)",
      bypassSettingCheck: true,
    });
    delete process.env.PAGEWISE_PUBLIC;
    expect(blockedPy.ok).toBe(false);

    // 6. Verify rewriteWindowsPythonCommand behavior directly
    if (process.platform === "win32") {
      const rewritten = rewriteWindowsPythonCommand("python3 script.py && echo python3_ok", {
        available: true,
        command: "python",
        prefixArgs: [],
        executable: "C:\\Python314\\python.exe",
        version: "3.14.8",
        python3BrokenOnWindows: true,
      });
      expect(rewritten).toBe("C:\\Python314\\python.exe script.py && echo python3_ok");
    }
  });
});
