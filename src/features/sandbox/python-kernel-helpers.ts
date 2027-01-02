import fs from "fs";
import path from "path";
import { spawn } from "child_process";
import { createId } from "@/lib/utils";
import type { KernelStreamEvent } from "./ide-schemas";
import { detectLocalPythonRuntime } from "./local-python-detect";
import { buildSanitizedEnv, killProcessTree, MAX_LOCAL_OUTPUT_CHARS } from "./local-runtime-service";
import type { DaemonEvent } from "./python-daemon-protocol";
import { buildPythonDaemonScript } from "./python-daemon-script";
import { getVenvPythonPath } from "./python-env-detect";
import { getSandboxCapabilitiesStatus, recordSandboxRun } from "./runs-service";
import type { SandboxImageOutput } from "./schemas";
import type { SandboxScope } from "./workspace-fs-service";
import {
  ensureWorkspaceMirrored,
  getPersistentWorkspaceDir,
  syncDiskDeltasBackToWorkspace,
} from "./workspace-mirror-service";
import { getSandboxWorkspaceBySessionId } from "./workspace-registry-service";

export function buildKernelEnv(
  workspaceDir: string,
  executable: string,
  allowNetwork: boolean
): NodeJS.ProcessEnv {
  const env = buildSanitizedEnv(workspaceDir, allowNetwork);
  const exeDir = path.dirname(executable);
  const existingPath = env.PATH ?? env.Path ?? "";
  env.PATH = existingPath ? `${exeDir}${path.delimiter}${existingPath}` : exeDir;
  const venvRoot = path.join(workspaceDir, ".venv");
  if (path.resolve(executable).toLowerCase().startsWith(path.resolve(venvRoot).toLowerCase())) {
    env.VIRTUAL_ENV = venvRoot;
  }
  return env;
}

export function resolveSessionPythonExecutable(
  sessionId: string,
  overrideExe?: string
): string | null {
  if (overrideExe && fs.existsSync(overrideExe)) return overrideExe;
  const wsMeta = getSandboxWorkspaceBySessionId(sessionId);
  if (wsMeta?.pythonExecutable && fs.existsSync(wsMeta.pythonExecutable)) {
    return wsMeta.pythonExecutable;
  }
  const wsDir = getPersistentWorkspaceDir(sessionId);
  const venvPy = getVenvPythonPath(wsDir);
  if (fs.existsSync(venvPy)) return venvPy;
  const detected = detectLocalPythonRuntime();
  return detected.available && detected.executable ? detected.executable : null;
}

export interface StreamExecSummary {
  outcome: "ok" | "error" | "timeout" | "interrupted";
  stdout: string;
  stderr: string;
  images: SandboxImageOutput[];
  syncedFiles: string[];
  durationMs: number;
  error?: string;
}

export async function runCleanOneShotPythonStream(args: {
  scope: SandboxScope;
  code: string;
  entryFile?: string;
  timeoutSec?: number;
  trigger?: "user" | "ai";
  onControl?: (control: { interrupt: () => void; stdin: (value: string) => void }) => void;
  onEvent: (ev: KernelStreamEvent) => void;
}): Promise<StreamExecSummary> {
  const caps = getSandboxCapabilitiesStatus();
  if (!caps.localRuntimeAllowedByEnv || !caps.localRuntimeEnabled) {
    const msg = "Local Sandbox Runtime is disabled.";
    args.onEvent({ type: "stderr", text: msg });
    args.onEvent({ type: "done", outcome: "error", durationMs: 0, error: msg });
    return { outcome: "error", stdout: "", stderr: msg, images: [], syncedFiles: [], durationMs: 0, error: msg };
  }

  ensureWorkspaceMirrored(args.scope);
  const workspaceDir = getPersistentWorkspaceDir(args.scope.sessionId);
  const exe = resolveSessionPythonExecutable(args.scope.sessionId);
  if (!exe) {
    const msg = "No working local Python 3 interpreter found on PATH.";
    args.onEvent({ type: "stderr", text: msg });
    args.onEvent({ type: "done", outcome: "error", durationMs: 0, error: msg });
    return { outcome: "error", stdout: "", stderr: msg, images: [], syncedFiles: [], durationMs: 0, error: msg };
  }

  const runToken = createId("clean");
  const scriptPath = path.join(workspaceDir, `.pw_clean_${runToken}.py`);
  fs.writeFileSync(scriptPath, buildPythonDaemonScript(), "utf8");

  const env = buildKernelEnv(workspaceDir, exe, caps.localAllowNetwork);
  const timeoutMs = Math.max(2_000, Math.min(300_000, (args.timeoutSec ?? caps.localTimeoutSec) * 1000));
  const startedAt = Date.now();

  return new Promise<StreamExecSummary>((resolve) => {
    let stdoutAcc = "";
    let stderrAcc = "";
    const images: SandboxImageOutput[] = [];
    let buffer = "";
    let settled = false;
    let timedOut = false;

    const child = spawn(exe, ["-u", scriptPath, workspaceDir], {
      cwd: workspaceDir,
      env,
      shell: false,
      windowsHide: true,
      stdio: ["pipe", "pipe", "pipe"],
    });

    const cleanup = () => {
      try {
        if (fs.existsSync(scriptPath)) fs.unlinkSync(scriptPath);
      } catch {
        // non-fatal
      }
    };

    const finish = (
      outcome: "ok" | "error" | "timeout" | "interrupted",
      durationMs: number,
      rssMb?: number,
      errMsg?: string
    ) => {
      if (settled) return;
      settled = true;
      clearTimeout(timer);
      killProcessTree(child);
      cleanup();

      const syncedFiles = syncDiskDeltasBackToWorkspace({
        scope: args.scope,
        workspaceDir,
        snapshotLabel: `Before clean Python: ${(args.entryFile || "snippet").slice(0, 40)}`,
      });
      if (syncedFiles.length > 0) args.onEvent({ type: "synced_files", files: syncedFiles });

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

      args.onEvent({ type: "done", outcome, durationMs, rssMb, error: errMsg });
      resolve({
        outcome,
        stdout: stdoutAcc.slice(0, MAX_LOCAL_OUTPUT_CHARS),
        stderr: stderrAcc.slice(0, MAX_LOCAL_OUTPUT_CHARS),
        images,
        syncedFiles,
        durationMs,
        error: errMsg,
      });
    };

    const timer = setTimeout(() => {
      timedOut = true;
      const msg = `Clean Python execution timed out after ${Math.round(timeoutMs / 1000)}s.`;
      stderrAcc += (stderrAcc ? "\n" : "") + msg;
      args.onEvent({ type: "stderr", text: `\n${msg}` });
      finish("timeout", Date.now() - startedAt, undefined, msg);
    }, timeoutMs);

    child.stderr?.on("data", (chunk: Buffer) => {
      const txt = chunk.toString("utf8");
      if (stderrAcc.length < MAX_LOCAL_OUTPUT_CHARS) stderrAcc += txt;
    });

    args.onControl?.({
      interrupt: () => finish("interrupted", Date.now() - startedAt),
      stdin: (value) => {
        if (!settled && child.stdin?.writable) {
          child.stdin.write(JSON.stringify({ id: createId("input"), cmd: "stdin_reply", value }) + "\n");
        }
      },
    });
    child.stdout?.setEncoding("utf8");
    child.stdout?.on("data", (chunk: string) => {
      if (settled) return;
      buffer += chunk;
      let nl = buffer.indexOf("\n");
      while (nl !== -1) {
        const line = buffer.slice(0, nl).trim();
        buffer = buffer.slice(nl + 1);
        nl = buffer.indexOf("\n");
        if (!line) continue;
        let ev: DaemonEvent;
        try {
          ev = JSON.parse(line) as DaemonEvent;
        } catch {
          continue;
        }
        if (ev.type === "ready") {
          child.stdin?.write(
            `${JSON.stringify({ id: runToken, cmd: "exec", code: args.code, entryFile: args.entryFile, mode: "warm" })}\n`
          );
        } else if (ev.type === "stdout") {
          if (stdoutAcc.length < MAX_LOCAL_OUTPUT_CHARS) stdoutAcc += ev.text;
          args.onEvent({ type: "stdout", text: ev.text });
        } else if (ev.type === "stderr") {
          if (stderrAcc.length < MAX_LOCAL_OUTPUT_CHARS) stderrAcc += ev.text;
          args.onEvent({ type: "stderr", text: ev.text });
        } else if (ev.type === "image") {
          images.push(ev.image);
          args.onEvent({ type: "image", image: ev.image });
        } else if (ev.type === "stdin_request") {
          args.onEvent({ type: "stdin_request", prompt: ev.prompt });
        } else if (ev.type === "rich_html") {
          args.onEvent({ type: "rich_html", html: ev.html, title: ev.title });
        } else if (ev.type === "done") {
          finish(ev.outcome, ev.durationMs, ev.rssMb, ev.error);
        }
      }
    });

    child.on("error", (err) => finish("error", Date.now() - startedAt, undefined, err.message));
    child.on("close", (code) => {
      if (!settled && !timedOut) {
        finish(code === 0 ? "ok" : "error", Date.now() - startedAt, undefined, stderrAcc.slice(0, 300) || undefined);
      }
    });
  });
}
