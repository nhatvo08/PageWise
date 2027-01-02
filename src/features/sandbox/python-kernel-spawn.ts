import fs from "fs";
import path from "path";
import { spawn, type ChildProcess } from "child_process";
import type { DaemonEvent, DaemonRequest } from "./python-daemon-protocol";
import { buildPythonDaemonScript } from "./python-daemon-script";
import { buildKernelEnv } from "./python-kernel-helpers";
import { getSandboxCapabilitiesStatus } from "./runs-service";
import { getPersistentWorkspaceDir } from "./workspace-mirror-fs";

export interface PendingRequest {
  onEvent?: (ev: DaemonEvent) => void;
  resolve: (ev: DaemonEvent) => void;
  reject: (err: Error) => void;
  timer?: ReturnType<typeof setTimeout>;
}

export interface DaemonInstance {
  sessionId: string;
  workspaceDir: string;
  executable: string;
  pythonVersion: string | null;
  child: ChildProcess;
  readyPromise: Promise<void>;
  buffer: string;
  pending: Map<string, PendingRequest>;
  lastUsedAt: number;
  busy: boolean;
  debugging: boolean;
  pid: number | null;
}

export function spawnPythonDaemonInstance(args: {
  sessionId: string;
  executable: string;
  onTimeout: () => void;
  onExited: (inst: DaemonInstance) => void;
}): DaemonInstance {
  const { sessionId, executable, onTimeout, onExited } = args;
  const workspaceDir = getPersistentWorkspaceDir(sessionId);
  const daemonScriptPath = path.join(workspaceDir, ".pw_kernel_daemon.py");
  fs.writeFileSync(daemonScriptPath, buildPythonDaemonScript(), "utf8");

  const caps = getSandboxCapabilitiesStatus();
  const env = buildKernelEnv(workspaceDir, executable, caps.localAllowNetwork);

  const child = spawn(executable, ["-u", daemonScriptPath, workspaceDir], {
    cwd: workspaceDir,
    env,
    shell: false,
    windowsHide: true,
    stdio: ["pipe", "pipe", "pipe"],
  });

  let resolveReady!: () => void;
  let rejectReady!: (err: Error) => void;
  const readyPromise = new Promise<void>((res, rej) => {
    resolveReady = res;
    rejectReady = rej;
  });

  const inst: DaemonInstance = {
    sessionId,
    workspaceDir,
    executable,
    pythonVersion: null,
    child,
    readyPromise,
    buffer: "",
    pending: new Map(),
    lastUsedAt: Date.now(),
    busy: false,
    debugging: false,
    pid: child.pid ?? null,
  };

  const readyTimer = setTimeout(() => {
    rejectReady(new Error("Timed out starting local Python kernel daemon."));
    onTimeout();
  }, 15_000);

  let stderrBoot = "";
  child.stderr?.on("data", (chunk: Buffer) => {
    if (stderrBoot.length < 4000) stderrBoot += chunk.toString("utf8");
  });

  child.stdout?.setEncoding("utf8");
  child.stdout?.on("data", (chunk: string) => {
    inst.buffer += chunk;
    let nl = inst.buffer.indexOf("\n");
    while (nl !== -1) {
      const line = inst.buffer.slice(0, nl).trim();
      inst.buffer = inst.buffer.slice(nl + 1);
      nl = inst.buffer.indexOf("\n");
      if (!line) continue;
      let ev: DaemonEvent;
      try {
        ev = JSON.parse(line) as DaemonEvent;
      } catch {
        continue;
      }
      if (ev.type === "ready") {
        clearTimeout(readyTimer);
        inst.pid = ev.pid;
        inst.pythonVersion = ev.pythonVersion;
        resolveReady();
        continue;
      }
      const waiter = inst.pending.get(ev.id);
      if (!waiter) continue;
      if (
        ev.type === "stdout" ||
        ev.type === "stderr" ||
        ev.type === "image" ||
        ev.type === "rich_html" ||
        ev.type === "stdin_request" ||
        ev.type === "debug_paused" ||
        ev.type === "debug_resumed"
      ) {
        if (ev.type === "debug_paused") inst.debugging = true;
        if (ev.type === "debug_resumed") inst.debugging = false;
        waiter.onEvent?.(ev);
      } else {
        if (waiter.timer) clearTimeout(waiter.timer);
        inst.pending.delete(ev.id);
        waiter.resolve(ev);
      }
    }
  });

  const onExit = (code: number | null, errMsg?: string) => {
    clearTimeout(readyTimer);
    const reason = errMsg || stderrBoot.trim() || `Python kernel exited with code ${code}`;
    rejectReady(new Error(reason));
    onExited(inst);
    for (const p of inst.pending.values()) {
      if (p.timer) clearTimeout(p.timer);
      p.reject(new Error(reason));
    }
    inst.pending.clear();
  };

  child.on("error", (err) => onExit(null, err.message));
  child.on("close", (code) => onExit(code));
  return inst;
}

export function sendDaemonRequest(
  inst: DaemonInstance,
  req: DaemonRequest,
  opts?: { timeoutMs?: number; onEvent?: (ev: DaemonEvent) => void }
): Promise<DaemonEvent> {
  inst.lastUsedAt = Date.now();
  return new Promise<DaemonEvent>((resolve, reject) => {
    const entry: PendingRequest = { onEvent: opts?.onEvent, resolve, reject };
    if (opts?.timeoutMs && opts.timeoutMs > 0) {
      entry.timer = setTimeout(() => {
        inst.pending.delete(req.id);
        reject(new Error(`Kernel request '${req.cmd}' timed out after ${Math.round(opts.timeoutMs! / 1000)}s.`));
      }, opts.timeoutMs);
    }
    inst.pending.set(req.id, entry);
    try {
      inst.child.stdin?.write(`${JSON.stringify(req)}\n`);
    } catch (err) {
      if (entry.timer) clearTimeout(entry.timer);
      inst.pending.delete(req.id);
      reject(err instanceof Error ? err : new Error(String(err)));
    }
  });
}
