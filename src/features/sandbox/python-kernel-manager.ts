import fs from "fs";
import path from "path";
import { createId } from "@/lib/utils";
import type {
  DataFramePreviewPayload,
  KernelStatsSnapshot,
  KernelStreamEvent,
  KernelVariableInfo,
  PythonLspCompletionItem,
  PythonLspDiagnostic,
  PythonLspHoverResult,
} from "./ide-schemas";
import { detectLocalPythonRuntime } from "./local-python-detect";
import { killProcessTree, MAX_LOCAL_OUTPUT_CHARS } from "./local-runtime-service";
import {
  resolveSessionPythonExecutable,
  runCleanOneShotPythonStream,
  type StreamExecSummary,
} from "./python-kernel-helpers";
import {
  sendDaemonRequest,
  spawnPythonDaemonInstance,
  type DaemonInstance,
} from "./python-kernel-spawn";
import { getSandboxCapabilitiesStatus, recordSandboxRun } from "./runs-service";
import type { SandboxImageOutput } from "./schemas";
import type { SandboxScope } from "./workspace-fs-service";
import {
  ensureWorkspaceMirrored,
  getPersistentWorkspaceDir,
  syncDiskDeltasBackToWorkspace,
} from "./workspace-mirror-service";
import { updateWorkspaceInterpreterBySession } from "./workspace-registry-service";

const MAX_CONCURRENT_KERNELS = 6;
const CONTROL_TIMEOUT_MS = 12_000;

class PythonKernelPoolManager {
  private kernels = new Map<string, DaemonInstance>();
  private executing = new Set<string>();
  private cleanControls = new Map<string, { interrupt: () => void; stdin: (value: string) => void }>();
  private cleanupTimer: ReturnType<typeof setInterval> | null = null;
  private hooksInstalled = false;

  private ensureLifecycleHooks(): void {
    if (this.hooksInstalled) return;
    this.hooksInstalled = true;
    const shutdownAll = () => {
      for (const sid of Array.from(this.kernels.keys())) this.destroyKernel(sid);
    };
    process.once("beforeExit", shutdownAll);
    process.once("SIGTERM", shutdownAll);
    process.once("SIGINT", shutdownAll);

    this.cleanupTimer = setInterval(() => {
      const caps = getSandboxCapabilitiesStatus();
      const ttlMs = (caps.kernelIdleMinutes ?? 20) * 60_000;
      const now = Date.now();
      for (const [sid, inst] of this.kernels.entries()) {
        if (!inst.busy && now - inst.lastUsedAt > ttlMs) this.destroyKernel(sid);
      }
    }, 60_000);
    if (typeof this.cleanupTimer.unref === "function") this.cleanupTimer.unref();
  }

  private evictOldestIfFull(excludeSessionId: string): void {
    if (this.kernels.size < MAX_CONCURRENT_KERNELS) return;
    let oldestSid: string | null = null;
    let oldestTime = Infinity;
    for (const [sid, inst] of this.kernels.entries()) {
      if (sid === excludeSessionId || inst.busy) continue;
      if (inst.lastUsedAt < oldestTime) {
        oldestTime = inst.lastUsedAt;
        oldestSid = sid;
      }
    }
    if (oldestSid) this.destroyKernel(oldestSid);
  }

  public destroyKernel(sessionId: string): void {
    const inst = this.kernels.get(sessionId);
    if (!inst) return;
    this.kernels.delete(sessionId);
    for (const p of inst.pending.values()) {
      if (p.timer) clearTimeout(p.timer);
      p.reject(new Error("Python kernel terminated."));
    }
    inst.pending.clear();
    killProcessTree(inst.child);
  }

  public shutdownAllForTests(): void {
    for (const sid of Array.from(this.kernels.keys())) this.destroyKernel(sid);
    if (this.cleanupTimer) {
      clearInterval(this.cleanupTimer);
      this.cleanupTimer = null;
      this.hooksInstalled = false;
    }
  }

  public async ensureKernel(scope: SandboxScope, overrideExe?: string): Promise<DaemonInstance> {
    const caps = getSandboxCapabilitiesStatus();
    if (!caps.localRuntimeAllowedByEnv) {
      throw new Error("Local Sandbox Runtime is disabled on public/cloud installations.");
    }
    if (!caps.localRuntimeEnabled) {
      throw new Error("Local Sandbox Runtime is disabled in Settings.");
    }
    ensureWorkspaceMirrored(scope);
    const exe = resolveSessionPythonExecutable(scope.sessionId, overrideExe);
    if (!exe) {
      throw new Error("No working local Python 3 interpreter found on PATH.");
    }
    const existing = this.kernels.get(scope.sessionId);
    if (
      existing &&
      !existing.child.killed &&
      existing.child.exitCode === null &&
      path.resolve(existing.executable).toLowerCase() === path.resolve(exe).toLowerCase()
    ) {
      existing.lastUsedAt = Date.now();
      await existing.readyPromise;
      return existing;
    }
    if (existing) this.destroyKernel(scope.sessionId);

    this.ensureLifecycleHooks();
    this.evictOldestIfFull(scope.sessionId);
    const fresh = spawnPythonDaemonInstance({
      sessionId: scope.sessionId,
      executable: exe,
      onTimeout: () => this.destroyKernel(scope.sessionId),
      onExited: (inst) => {
        if (this.kernels.get(scope.sessionId) === inst) this.kernels.delete(scope.sessionId);
      },
    });
    this.kernels.set(scope.sessionId, fresh);
    await fresh.readyPromise;
    return fresh;
  }

  public async streamExecute(args: {
    scope: SandboxScope;
    code: string;
    entryFile?: string;
    mode?: "warm" | "clean" | "cell" | "debug";
    breakpoints?: Record<string, number[]>;
    timeoutSec?: number;
    trigger?: "user" | "ai";
    onEvent: (ev: KernelStreamEvent) => void;
  }): Promise<StreamExecSummary> {
    const mode = args.mode ?? "warm";
    const sid = args.scope.sessionId;
    if (this.executing.has(sid)) {
      const error = "Python is already running in this session.";
      args.onEvent({ type: "stderr", text: error });
      args.onEvent({ type: "done", outcome: "error", durationMs: 0, error });
      return { outcome: "error", stdout: "", stderr: error, images: [], syncedFiles: [], durationMs: 0, error };
    }
    this.executing.add(sid);
    try {
      if (mode === "clean") {
        return await runCleanOneShotPythonStream({
          ...args,
          onControl: (control) => this.cleanControls.set(sid, control),
        });
      }
      return await this.executePersistent(args, mode);
    } finally {
      this.executing.delete(sid);
      this.cleanControls.delete(sid);
    }
  }

  private async executePersistent(
    args: Parameters<PythonKernelPoolManager["streamExecute"]>[0],
    mode: "warm" | "cell" | "debug"
  ): Promise<StreamExecSummary> {
    const caps = getSandboxCapabilitiesStatus();
    const timeoutMs =
      mode === "debug" ? 0 : Math.max(2_000, Math.min(300_000, (args.timeoutSec ?? caps.localTimeoutSec) * 1000));

    let inst: DaemonInstance;
    try {
      inst = await this.ensureKernel(args.scope);
    } catch (err) {
      const msg = err instanceof Error ? err.message : String(err);
      args.onEvent({ type: "stderr", text: msg });
      args.onEvent({ type: "done", outcome: "error", durationMs: 0, error: msg });
      return { outcome: "error", stdout: "", stderr: msg, images: [], syncedFiles: [], durationMs: 0, error: msg };
    }

    const reqId = createId("kexec");
    let stdoutAcc = "";
    let stderrAcc = "";
    const images: SandboxImageOutput[] = [];
    const startedAt = Date.now();
    inst.busy = true;
    inst.debugging = mode === "debug";

    try {
      const finalEv = await sendDaemonRequest(
        inst,
        { id: reqId, cmd: "exec", code: args.code, entryFile: args.entryFile, mode, breakpoints: args.breakpoints },
        {
          timeoutMs,
          onEvent: (ev) => {
            if (ev.type === "stdout") {
              if (stdoutAcc.length < MAX_LOCAL_OUTPUT_CHARS) stdoutAcc += ev.text;
              args.onEvent({ type: "stdout", text: ev.text });
            } else if (ev.type === "stderr") {
              if (stderrAcc.length < MAX_LOCAL_OUTPUT_CHARS) stderrAcc += ev.text;
              args.onEvent({ type: "stderr", text: ev.text });
            } else if (ev.type === "image") {
              images.push(ev.image);
              args.onEvent({ type: "image", image: ev.image });
            } else if (ev.type === "rich_html") {
              args.onEvent({ type: "rich_html", html: ev.html, title: ev.title });
            } else if (ev.type === "stdin_request") {
              args.onEvent({ type: "stdin_request", prompt: ev.prompt });
            } else if (ev.type === "debug_paused") {
              args.onEvent({ type: "debug_paused", state: ev.state });
            } else if (ev.type === "debug_resumed") {
              args.onEvent({ type: "debug_resumed" });
            }
          },
        }
      );

      const syncedFiles = syncDiskDeltasBackToWorkspace({
        scope: args.scope,
        workspaceDir: inst.workspaceDir,
        snapshotLabel: `Before Python: ${(args.entryFile || "snippet").slice(0, 40)}`,
      });
      if (syncedFiles.length > 0) args.onEvent({ type: "synced_files", files: syncedFiles });

      const doneEv = finalEv.type === "done" ? finalEv : null;
      const outcome = doneEv?.outcome ?? "ok";
      const durationMs = doneEv?.durationMs ?? Date.now() - startedAt;

      recordSandboxRun({
        sessionId: args.scope.sessionId,
        runtime: "python_local",
        trigger: args.trigger ?? "user",
        entryFile: args.entryFile ?? "",
        code: args.code,
        outcome: outcome === "interrupted" ? "error" : outcome,
        stdout: stdoutAcc.slice(0, MAX_LOCAL_OUTPUT_CHARS),
        stderr: stderrAcc.slice(0, MAX_LOCAL_OUTPUT_CHARS),
        durationMs,
        artifacts: {
          images,
          outputFiles: syncedFiles.map((rp) => ({ fileName: rp.split("/").pop() || rp, relativePath: rp })),
        },
      });

      args.onEvent({
        type: "done",
        outcome,
        durationMs,
        rssMb: doneEv?.rssMb,
        executionCount: doneEv?.executionCount,
        error: doneEv?.error,
      });

      return {
        outcome,
        stdout: stdoutAcc.slice(0, MAX_LOCAL_OUTPUT_CHARS),
        stderr: stderrAcc.slice(0, MAX_LOCAL_OUTPUT_CHARS),
        images,
        syncedFiles,
        durationMs,
        error: doneEv?.error,
      };
    } catch (err) {
      const msg = err instanceof Error ? err.message : String(err);
      const isTimeout = msg.toLowerCase().includes("timed out");
      if (isTimeout) await this.interruptKernel(args.scope.sessionId).catch(() => {});
      stderrAcc = stderrAcc ? `${stderrAcc}\n${msg}` : msg;
      args.onEvent({ type: "stderr", text: `\n${msg}` });
      args.onEvent({ type: "done", outcome: isTimeout ? "timeout" : "error", durationMs: Date.now() - startedAt, error: msg });
      return { outcome: isTimeout ? "timeout" : "error", stdout: stdoutAcc, stderr: stderrAcc, images, syncedFiles: [], durationMs: Date.now() - startedAt, error: msg };
    } finally {
      inst.busy = false;
      inst.debugging = false;
    }
  }

  public async interruptKernel(sessionId: string): Promise<boolean> {
    const clean = this.cleanControls.get(sessionId);
    if (clean) {
      clean.interrupt();
      return true;
    }
    const inst = this.kernels.get(sessionId);
    if (!inst?.busy) return false;
    try {
      await sendDaemonRequest(inst, { id: createId("kint"), cmd: "interrupt" }, { timeoutMs: 2_500 });
      return true;
    } catch {
      return false;
    }
  }

  public async sendStdin(sessionId: string, value: string): Promise<boolean> {
    const clean = this.cleanControls.get(sessionId);
    if (clean) {
      clean.stdin(value);
      return true;
    }
    const inst = this.kernels.get(sessionId);
    if (!inst) return false;
    try {
      await sendDaemonRequest(inst, { id: createId("kstdin"), cmd: "stdin_reply", value }, { timeoutMs: 2_500 });
      return true;
    } catch {
      return false;
    }
  }

  public async sendDebugCommand(
    sessionId: string,
    command: "continue" | "next" | "step" | "return" | "stop",
    breakpoints?: Record<string, number[]>
  ): Promise<boolean> {
    const inst = this.kernels.get(sessionId);
    if (!inst) return false;
    try {
      await sendDaemonRequest(inst, { id: createId("kdbg"), cmd: "debug_cmd", command, breakpoints }, { timeoutMs: 2_500 });
      return true;
    } catch {
      return false;
    }
  }

  public async resetKernel(sessionId: string, hard = false): Promise<boolean> {
    this.cleanControls.get(sessionId)?.interrupt();
    const inst = this.kernels.get(sessionId);
    if (!inst) return true;
    if (hard || inst.busy) {
      this.destroyKernel(sessionId);
      return true;
    }
    try {
      await sendDaemonRequest(inst, { id: createId("krst"), cmd: "reset" }, { timeoutMs: 5_000 });
      return true;
    } catch {
      this.destroyKernel(sessionId);
      return true;
    }
  }

  public async switchInterpreter(sessionId: string, executable: string): Promise<KernelStatsSnapshot> {
    if (!fs.existsSync(executable)) throw new Error(`Python interpreter not found: ${executable}`);
    this.destroyKernel(sessionId);
    const wsDir = getPersistentWorkspaceDir(sessionId);
    const venvDir = path.join(wsDir, ".venv");
    const isVenv = path.resolve(executable).toLowerCase().startsWith(path.resolve(venvDir).toLowerCase());
    updateWorkspaceInterpreterBySession(sessionId, executable, isVenv ? venvDir : "");
    const inst = await this.ensureKernel({ sessionId }, executable);
    return this.getStats({ sessionId }, inst);
  }

  public async getStats(scope: SandboxScope, existingInst?: DaemonInstance): Promise<KernelStatsSnapshot> {
    const inst = existingInst ?? this.kernels.get(scope.sessionId);
    if (!inst || inst.child.exitCode !== null) {
      const exe = resolveSessionPythonExecutable(scope.sessionId);
      const py = detectLocalPythonRuntime();
      return {
        alive: false, busy: false, debugging: false, pid: null, pythonVersion: py.version,
        executable: exe, rssMb: 0, executionCount: 0, loadedModulesCount: 0, lastDurationMs: 0, uptimeSec: 0,
      };
    }
    const ev = await sendDaemonRequest(inst, { id: createId("kstat"), cmd: "stats" }, { timeoutMs: 3_000 });
    return ev.type === "stats"
      ? ev.stats
      : { alive: true, busy: inst.busy, debugging: inst.debugging, pid: inst.pid, pythonVersion: inst.pythonVersion, executable: inst.executable, rssMb: 0, executionCount: 0, loadedModulesCount: 0, lastDurationMs: 0, uptimeSec: 0 };
  }

  public async inspectVariables(scope: SandboxScope): Promise<KernelVariableInfo[]> {
    const inst = this.kernels.get(scope.sessionId);
    if (!inst || inst.child.exitCode !== null) return [];
    const ev = await sendDaemonRequest(inst, { id: createId("kvar"), cmd: "inspect_vars" }, { timeoutMs: CONTROL_TIMEOUT_MS });
    return ev.type === "vars" ? ev.variables : [];
  }

  public async inspectDataFrame(args: {
    scope: SandboxScope; name: string; offset: number; limit: number; sortCol?: string; sortDir?: "asc" | "desc"; filter?: string;
  }): Promise<{ payload: DataFramePreviewPayload | null; error?: string }> {
    const inst = this.kernels.get(args.scope.sessionId);
    if (!inst || inst.child.exitCode !== null) {
      return { payload: null, error: "Python kernel is not active yet. Run code first." };
    }
    const ev = await sendDaemonRequest(
      inst,
      { id: createId("kdf"), cmd: "inspect_dataframe", name: args.name, offset: args.offset, limit: args.limit, sortCol: args.sortCol, sortDir: args.sortDir, filter: args.filter },
      { timeoutMs: CONTROL_TIMEOUT_MS }
    );
    return ev.type === "dataframe" ? { payload: ev.payload, error: ev.error } : { payload: null, error: "Unexpected response" };
  }

  public async complete(args: { scope: SandboxScope; code: string; line: number; col: number; filePath?: string }): Promise<PythonLspCompletionItem[]> {
    const inst = await this.ensureKernel(args.scope);
    const ev = await sendDaemonRequest(inst, { id: createId("kcmp"), cmd: "complete", code: args.code, line: args.line, col: args.col, filePath: args.filePath }, { timeoutMs: 4_000 });
    return ev.type === "complete" ? ev.items : [];
  }

  public async hover(args: { scope: SandboxScope; code: string; line: number; col: number; filePath?: string }): Promise<PythonLspHoverResult> {
    const inst = await this.ensureKernel(args.scope);
    const ev = await sendDaemonRequest(inst, { id: createId("khvr"), cmd: "hover", code: args.code, line: args.line, col: args.col, filePath: args.filePath }, { timeoutMs: 4_000 });
    return ev.type === "hover" ? ev.result : { found: false };
  }

  public async diagnostics(args: { scope: SandboxScope; code: string; filePath?: string }): Promise<PythonLspDiagnostic[]> {
    const inst = await this.ensureKernel(args.scope);
    const ev = await sendDaemonRequest(inst, { id: createId("kdiag"), cmd: "diagnostics", code: args.code, filePath: args.filePath }, { timeoutMs: 4_000 });
    return ev.type === "diagnostics" ? ev.diagnostics : [];
  }

  public getActiveExecutable(sessionId: string): string | null {
    return this.kernels.get(sessionId)?.executable ?? resolveSessionPythonExecutable(sessionId);
  }
}

const globalForKernelMgr = globalThis as typeof globalThis & {
  __pwPythonKernelManager?: PythonKernelPoolManager;
};

export function getPythonKernelManager(): PythonKernelPoolManager {
  if (!globalForKernelMgr.__pwPythonKernelManager) {
    globalForKernelMgr.__pwPythonKernelManager = new PythonKernelPoolManager();
  }
  return globalForKernelMgr.__pwPythonKernelManager;
}
