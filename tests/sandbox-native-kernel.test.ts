import fs from "fs";
import os from "os";
import path from "path";
import { spawnSync } from "child_process";
import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { getDb, resetDbForTests, schema } from "@/db";
import {
  buildPythonDaemonScript,
  clearPythonEnvCaches,
  clearWorkspaceMirrorCache,
  createSandboxWorkspace,
  deleteSandboxWorkspace,
  detectLocalPythonRuntime,
  detectUvBinary,
  discoverPythonEnvironments,
  getPythonKernelManager,
  listSandboxWorkspaces,
  readSandboxFileText,
  updateSandboxWorkspace,
  validatePackageSpec,
  writeSandboxFileText,
} from "@/features/sandbox/server";
import type { KernelStreamEvent } from "@/features/sandbox/server";

describe("Native-Speed Persistent Python Kernel & IDE Services", () => {
  let tmpDir: string;
  let prevDataDir: string | undefined;
  let prevPublic: string | undefined;
  let sessionId: string;

  it("routes clean stdin and stop to the isolated run while preserving the warm interpreter", async () => {
    if (!detectLocalPythonRuntime().available) return;
    const mgr = getPythonKernelManager();
    const scope = { sessionId };
    const warm = await mgr.streamExecute({ scope, code: "value = 81", onEvent: () => {} });
    expect(warm.outcome, warm.stderr).toBe("ok");
    const echo = await mgr.streamExecute({
      scope, mode: "clean", code: "print(input('name?'))", timeoutSec: 5,
      onEvent: (ev) => { if (ev.type === "stdin_request") void mgr.sendStdin(sessionId, "Tiếng Việt"); },
    });
    expect(echo.stdout).toContain("Tiếng Việt");
    const stopped = await mgr.streamExecute({
      scope, mode: "clean", code: "input()", timeoutSec: 5,
      onEvent: (ev) => { if (ev.type === "stdin_request") void mgr.interruptKernel(sessionId); },
    });
    expect(stopped.outcome).toBe("interrupted");
    let chunks = 0;
    const result = await mgr.streamExecute({
      scope, code: "print(value)\nfor i in range(30000): print('abcd')",
      onEvent: (ev) => { if (ev.type === "stdout") chunks++; },
    });
    expect(result.stdout.startsWith("81")).toBe(true);
    expect(result.stdout.length).toBe(64_000);
    expect(chunks).toBeLessThan(100);
  }, 25_000);

  beforeEach(() => {
    prevDataDir = process.env.PAGEWISE_DATA_DIR;
    prevPublic = process.env.PAGEWISE_PUBLIC;
    delete process.env.PAGEWISE_PUBLIC;
    tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), "pw-native-py-"));
    process.env.PAGEWISE_DATA_DIR = tmpDir;
    resetDbForTests();
    clearWorkspaceMirrorCache();
    clearPythonEnvCaches();

    const db = getDb();
    const now = Date.now();
    sessionId = "sess_native_py_1";
    db.insert(schema.chatSessions)
      .values({
        id: sessionId,
        kind: "standalone",
        title: "Native Python Test",
        createdAt: now,
        updatedAt: now,
      })
      .run();
  });

  afterEach(() => {
    getPythonKernelManager().shutdownAllForTests();
    clearWorkspaceMirrorCache();
    resetDbForTests();
    if (prevDataDir === undefined) delete process.env.PAGEWISE_DATA_DIR;
    else process.env.PAGEWISE_DATA_DIR = prevDataDir;
    if (prevPublic === undefined) delete process.env.PAGEWISE_PUBLIC;
    else process.env.PAGEWISE_PUBLIC = prevPublic;
    fs.rmSync(tmpDir, { recursive: true, force: true });
  });

  it("produces syntax-valid embedded Python daemon scripts", () => {
    const script = buildPythonDaemonScript();
    const py = detectLocalPythonRuntime();
    if (!py.available || !py.executable) return;
    const check = spawnSync(
      py.executable,
      ["-c", "import ast, sys; ast.parse(sys.stdin.read())"],
      { input: script, encoding: "utf8", windowsHide: true }
    );
    expect(check.status, check.stderr).toBe(0);
  });

  it("manages standalone /sandbox workspaces cleanly without polluting standalone chat sessions", () => {
    const ws = createSandboxWorkspace({
      name: "ML Experiment",
      description: "Testing native Python IDE",
      locale: "en",
    });
    expect(ws.id).toMatch(/^sbw_/);
    expect(ws.fileCount).toBeGreaterThanOrEqual(1);
    expect(listSandboxWorkspaces().map((w) => w.id)).toContain(ws.id);

    // Backing session must have kind='sandbox', NOT 'standalone'
    const sessRow = getDb()
      .select()
      .from(schema.chatSessions)
      .where(schema.chatSessions.id ? undefined : undefined)
      .all()
      .find((s) => s.id === ws.sessionId);
    expect(sessRow?.kind).toBe("sandbox");

    const updated = updateSandboxWorkspace({
      id: ws.id,
      name: "Renamed ML Lab",
      openTabs: ["main.py", "utils.py"],
      breakpoints: { "main.py": [3, 7] },
    });
    expect(updated?.name).toBe("Renamed ML Lab");
    expect(updated?.openTabs).toEqual(["main.py", "utils.py"]);
    expect(updated?.breakpoints).toEqual({ "main.py": [3, 7] });

    expect(deleteSandboxWorkspace(ws.id)).toBe(true);
    expect(listSandboxWorkspaces().some((w) => w.id === ws.id)).toBe(false);
  });

  it("validates package specifiers safely and discovers host Python environments", () => {
    expect(validatePackageSpec("numpy>=1.26")).toBe(true);
    expect(validatePackageSpec("ruff")).toBe(true);
    expect(validatePackageSpec("uvicorn[standard]==0.30.0")).toBe(true);
    expect(validatePackageSpec("--index-url=http://evil")).toBe(false);
    expect(validatePackageSpec("numpy; rm -rf /")).toBe(false);
    expect(validatePackageSpec("pkg && whoami")).toBe(false);

    const py = detectLocalPythonRuntime();
    if (!py.available) return;

    const envs = discoverPythonEnvironments({ sessionId, forceRefresh: true });
    expect(envs.length).toBeGreaterThanOrEqual(1);
    expect(envs[0].version).toMatch(/^\d+\.\d+/);
    const uv = detectUvBinary();
    expect(typeof uv.available).toBe("boolean");
  });

  it("runs persistent Python kernel with warm RAM state, streaming stdout, fast rerun, and incremental file sync", async () => {
    const py = detectLocalPythonRuntime();
    if (!py.available) return;

    const mgr = getPythonKernelManager();
    const scope = { sessionId };
    writeSandboxFileText({
      scope,
      relativePath: "helper.py",
      content: "def triple(x):\n    return x * 3\n",
    });

    const events1: KernelStreamEvent[] = [];
    const r1 = await mgr.streamExecute({
      scope,
      code: [
        "import helper",
        "base_val = helper.triple(14)",
        "print('step1:', base_val)",
        "with open('/output/result.txt', 'w', encoding='utf-8') as f:",
        "    f.write(str(base_val))",
        "base_val",
      ].join("\n"),
      entryFile: "main.py",
      onEvent: (ev) => events1.push(ev),
    });
    expect(r1.outcome, r1.stderr).toBe("ok");
    expect(r1.stdout).toContain("step1: 42");
    expect(r1.syncedFiles).toContain("output/result.txt");
    expect(readSandboxFileText(scope, "output/result.txt").content).toBe("42");

    // Second warm run reuses `base_val` in RAM and finishes rapidly
    const r2 = await mgr.streamExecute({
      scope,
      code: "result_val = base_val + 8\nprint(result_val)\nresult_val",
      entryFile: "main.py",
      onEvent: () => {},
    });
    expect(r2.outcome, r2.stderr).toBe("ok");
    expect(r2.stdout).toContain("50");
    expect(r2.durationMs).toBeLessThan(1_000);

    // Inspect live RAM variables
    const vars = await mgr.inspectVariables(scope);
    expect(vars.some((v) => v.name === "base_val" && v.repr === "42")).toBe(true);
    expect(vars.some((v) => v.name === "result_val" && v.repr === "50")).toBe(true);

    // Stats report alive daemon & execution count >= 2
    const stats = await mgr.getStats(scope);
    expect(stats.alive).toBe(true);
    expect(stats.executionCount).toBeGreaterThanOrEqual(2);

    // Clean one-shot run must NOT see `base_val` from warm kernel
    const cleanRes = await mgr.streamExecute({
      scope,
      code: "print('base_val' in globals())",
      mode: "clean",
      onEvent: () => {},
    });
    expect(cleanRes.outcome, cleanRes.stderr).toBe("ok");
    expect(cleanRes.stdout.trim()).toBe("False");
  });

  it("supports Windows-safe Interrupt without killing kernel and interactive stdin/input()", async () => {
    const py = detectLocalPythonRuntime();
    if (!py.available) return;

    const mgr = getPythonKernelManager();
    const scope = { sessionId };

    // Seed a variable to verify it survives Interrupt!
    await mgr.streamExecute({
      scope,
      code: "keep_me = 'alive_after_ctrl_c'",
      onEvent: () => {},
    });

    // 1. Interrupt an infinite loop cleanly via control channel
    let interruptedSent = false;
    const loopRes = await mgr.streamExecute({
      scope,
      code: "import time\nfor i in range(1000):\n    print('tick', i, flush=True)\n    time.sleep(0.05)",
      onEvent: (ev) => {
        if (ev.type === "stdout" && !interruptedSent) {
          interruptedSent = true;
          void mgr.interruptKernel(sessionId);
        }
      },
    });
    expect(loopRes.outcome).toBe("interrupted");
    expect(loopRes.stderr).toContain("KeyboardInterrupt");

    // Verify kernel stayed warm and `keep_me` is still intact!
    const afterInt = await mgr.streamExecute({
      scope,
      code: "print(keep_me)",
      onEvent: () => {},
    });
    expect(afterInt.outcome, afterInt.stderr).toBe("ok");
    expect(afterInt.stdout.trim()).toBe("alive_after_ctrl_c");

    // 2. Interactive stdin/input()
    const stdinRes = await mgr.streamExecute({
      scope,
      code: "who = input('Name? ')\nprint('Hello ' + who)",
      onEvent: (ev) => {
        if (ev.type === "stdin_request") {
          void mgr.sendStdin(sessionId, "PageWise");
        }
      },
    });
    expect(stdinRes.outcome, stdinRes.stderr).toBe("ok");
    expect(stdinRes.stdout).toContain("Hello PageWise");
  });

  it("supports built-in AST/live LSP (complete, hover, diagnostics), DataFrame inspection, and Step Debugger", async () => {
    const py = detectLocalPythonRuntime();
    if (!py.available) return;

    const mgr = getPythonKernelManager();
    const scope = { sessionId };

    // Seed tabular data + custom function
    const seed = await mgr.streamExecute({
      scope,
      code: [
        "def compute_score(x, bonus=10):",
        "    '''Adds bonus to x.'''",
        "    return x + bonus",
        "records = [{'city': 'Hanoi', 'val': 90}, {'city': 'Saigon', 'val': 95}]",
      ].join("\n"),
      onEvent: () => {},
    });
    expect(seed.outcome, seed.stderr).toBe("ok");

    // DataFrame / list[dict] inspection with filter + sort
    const df = await mgr.inspectDataFrame({
      scope,
      name: "records",
      offset: 0,
      limit: 10,
      sortCol: "val",
      sortDir: "desc",
    });
    expect(df.error).toBeFalsy();
    expect(df.payload?.totalRows).toBe(2);
    expect(df.payload?.rows[0][0]).toBe("Saigon");

    // LSP autocomplete + hover + syntax diagnostics
    const comps = await mgr.complete({
      scope,
      code: "comp",
      line: 1,
      col: 4,
    });
    expect(comps.some((c) => c.label === "compute_score")).toBe(true);

    const hover = await mgr.hover({
      scope,
      code: "compute_score(5)",
      line: 1,
      col: 4,
    });
    expect(hover.found).toBe(true);
    expect(hover.signature).toContain("compute_score");

    const diags = await mgr.diagnostics({
      scope,
      code: "def broken(:\n    pass\n",
    });
    expect(diags.length).toBeGreaterThanOrEqual(1);
    expect(diags[0].severity).toBe("error");

    // Step Debugger: pause at breakpoint on line 2, inspect local `a`, then continue
    const pausedLines: number[] = [];
    let sawLocalA = false;
    const dbgRes = await mgr.streamExecute({
      scope,
      code: "a = 10\nb = a * 2\nprint('dbg:', b)\n",
      entryFile: "dbg.py",
      mode: "debug",
      breakpoints: { "dbg.py": [2] },
      onEvent: (ev) => {
        if (ev.type === "debug_paused") {
          pausedLines.push(ev.state.line);
          if (ev.state.frames[0]?.locals.some((v) => v.name === "a" && v.repr === "10")) {
            sawLocalA = true;
          }
          void mgr.sendDebugCommand(sessionId, "continue");
        }
      },
    });
    expect(dbgRes.outcome, dbgRes.stderr).toBe("ok");
    expect(pausedLines).toContain(2);
    expect(sawLocalA).toBe(true);
    expect(dbgRes.stdout).toContain("dbg: 20");
  });

  it("blocks persistent kernel unconditionally in PAGEWISE_PUBLIC=1 cloud mode", async () => {
    process.env.PAGEWISE_PUBLIC = "1";
    const mgr = getPythonKernelManager();
    const res = await mgr.streamExecute({
      scope: { sessionId },
      code: "print(1)",
      onEvent: () => {},
    });
    expect(res.outcome).toBe("error");
    expect(res.stderr).toContain("disabled on public/cloud");
  });
});
