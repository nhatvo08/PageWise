import fs from "fs";
import path from "path";
import { spawn, type ChildProcess } from "child_process";
import { detectLocalPythonRuntime, rewriteWindowsPythonCommand } from "./local-python-detect";
import {
  buildSanitizedEnv,
  killProcessTree,
  validateLocalSandboxCommand,
} from "./local-runtime-service";
import { getVenvPythonPath } from "./python-env-detect";
import { getSandboxCapabilitiesStatus } from "./runs-service";
import type { SandboxScope } from "./workspace-fs-service";
import {
  ensureWorkspaceMirrored,
  getPersistentWorkspaceDir,
  syncDiskDeltasBackToWorkspace,
} from "./workspace-mirror-service";

export interface TerminalChunkEvent {
  type: "stdout" | "stderr" | "info" | "exit" | "synced_files";
  text?: string;
  files?: string[];
  code?: number | null;
}

type Subscriber = (ev: TerminalChunkEvent) => void;

interface TerminalSession {
  sessionId: string;
  scope: SandboxScope;
  workspaceDir: string;
  child: ChildProcess;
  subscribers: Set<Subscriber>;
  history: TerminalChunkEvent[];
  lastUsedAt: number;
  syncTimer: ReturnType<typeof setTimeout> | null;
}

const MAX_HISTORY_EVENTS = 250;
const TERMINAL_IDLE_TTL_MS = 20 * 60_000;

class LocalTerminalPoolManager {
  private sessions = new Map<string, TerminalSession>();
  private cleanupTimer: ReturnType<typeof setInterval> | null = null;
  private hooksInstalled = false;

  private ensureHooks(): void {
    if (this.hooksInstalled) return;
    this.hooksInstalled = true;
    const shutdownAll = () => {
      for (const sid of Array.from(this.sessions.keys())) this.destroySession(sid);
    };
    process.once("beforeExit", shutdownAll);
    process.once("SIGTERM", shutdownAll);
    process.once("SIGINT", shutdownAll);

    this.cleanupTimer = setInterval(() => {
      const now = Date.now();
      for (const [sid, s] of this.sessions.entries()) {
        if (s.subscribers.size === 0 && now - s.lastUsedAt > TERMINAL_IDLE_TTL_MS) {
          this.destroySession(sid);
        }
      }
    }, 60_000);
    if (typeof this.cleanupTimer.unref === "function") this.cleanupTimer.unref();
  }

  private emit(session: TerminalSession, ev: TerminalChunkEvent): void {
    session.lastUsedAt = Date.now();
    session.history.push(ev);
    if (session.history.length > MAX_HISTORY_EVENTS) {
      session.history.splice(0, session.history.length - MAX_HISTORY_EVENTS);
    }
    for (const sub of session.subscribers) {
      try {
        sub(ev);
      } catch {
        // ignore broken subscriber
      }
    }
  }

  private scheduleDeltaSync(session: TerminalSession): void {
    if (session.syncTimer) clearTimeout(session.syncTimer);
    session.syncTimer = setTimeout(() => {
      session.syncTimer = null;
      try {
        const synced = syncDiskDeltasBackToWorkspace({
          scope: session.scope,
          workspaceDir: session.workspaceDir,
          snapshotLabel: "Before terminal change",
        });
        if (synced.length > 0) {
          this.emit(session, { type: "synced_files", files: synced });
        }
      } catch {
        // non-fatal
      }
    }, 700);
  }

  public ensureSession(scope: SandboxScope): TerminalSession {
    const caps = getSandboxCapabilitiesStatus();
    if (!caps.localRuntimeAllowedByEnv) {
      throw new Error("Local Terminal is disabled on public/cloud installations.");
    }
    if (!caps.localRuntimeEnabled) {
      throw new Error("Local Runtime is disabled in Settings.");
    }
    this.ensureHooks();

    const existing = this.sessions.get(scope.sessionId);
    if (existing && !existing.child.killed && existing.child.exitCode === null) {
      existing.lastUsedAt = Date.now();
      return existing;
    }
    if (existing) this.destroySession(scope.sessionId);

    ensureWorkspaceMirrored(scope);
    const workspaceDir = getPersistentWorkspaceDir(scope.sessionId);
    const env = buildSanitizedEnv(workspaceDir, caps.localAllowNetwork);

    // Prepend workspace .venv bin/Scripts to PATH automatically when present
    const venvPy = getVenvPythonPath(workspaceDir);
    if (fs.existsSync(venvPy)) {
      const binDir = path.dirname(venvPy);
      const prevPath = env.PATH ?? env.Path ?? "";
      env.PATH = prevPath ? `${binDir}${path.delimiter}${prevPath}` : binDir;
      env.VIRTUAL_ENV = path.join(workspaceDir, ".venv");
    }

    const isWin = process.platform === "win32";
    const shellExe = isWin ? "powershell.exe" : process.env.SHELL || "/bin/bash";
    const shellArgs = isWin
      ? ["-NoLogo", "-NoProfile", "-NoExit", "-Command", "[Console]::OutputEncoding = [System.Text.Encoding]::UTF8"]
      : ["-i"];

    const child = spawn(shellExe, shellArgs, {
      cwd: workspaceDir,
      env,
      shell: false,
      windowsHide: true,
      stdio: ["pipe", "pipe", "pipe"],
    });

    const session: TerminalSession = {
      sessionId: scope.sessionId,
      scope,
      workspaceDir,
      child,
      subscribers: new Set(),
      history: [],
      lastUsedAt: Date.now(),
      syncTimer: null,
    };

    const venvBadge = fs.existsSync(venvPy) ? " (.venv active)" : "";
    this.emit(session, {
      type: "info",
      text: `Interactive shell ready in workspace${venvBadge}\n`,
    });

    child.stdout?.on("data", (chunk: Buffer) => {
      this.emit(session, { type: "stdout", text: chunk.toString("utf8") });
      this.scheduleDeltaSync(session);
    });
    child.stderr?.on("data", (chunk: Buffer) => {
      this.emit(session, { type: "stderr", text: chunk.toString("utf8") });
      this.scheduleDeltaSync(session);
    });
    child.on("close", (code) => {
      this.emit(session, { type: "exit", code, text: `\n[Shell exited with code ${code ?? 0}]\n` });
      if (this.sessions.get(scope.sessionId) === session) {
        this.sessions.delete(scope.sessionId);
      }
    });

    this.sessions.set(scope.sessionId, session);
    return session;
  }

  public subscribe(scope: SandboxScope, fn: Subscriber): { unsubscribe: () => void; replay: TerminalChunkEvent[] } {
    const session = this.ensureSession(scope);
    const replay = [...session.history];
    session.subscribers.add(fn);
    return {
      replay,
      unsubscribe: () => {
        session.subscribers.delete(fn);
      },
    };
  }

  public sendInput(scope: SandboxScope, rawInput: string): { ok: boolean; error?: string } {
    const trimmed = rawInput.trim();
    if (trimmed) {
      const guard = validateLocalSandboxCommand(trimmed);
      if (!guard.ok) return { ok: false, error: guard.reason };
    }
    const session = this.ensureSession(scope);
    const rewritten = rewriteWindowsPythonCommand(rawInput, detectLocalPythonRuntime());
    const payload = rewritten.endsWith("\n") ? rewritten : `${rewritten}\n`;
    this.emit(session, { type: "info", text: `$ ${trimmed}\n` });
    session.child.stdin?.write(payload);
    return { ok: true };
  }

  public interruptSession(sessionId: string): boolean {
    const session = this.sessions.get(sessionId);
    if (!session) return false;
    try {
      session.child.stdin?.write("\x03");
    } catch {
      // ignore
    }
    if (process.platform !== "win32") {
      try {
        session.child.kill("SIGINT");
      } catch {
        // ignore
      }
    }
    return true;
  }

  public destroySession(sessionId: string): void {
    const session = this.sessions.get(sessionId);
    if (!session) return;
    if (session.syncTimer) clearTimeout(session.syncTimer);
    this.sessions.delete(sessionId);
    killProcessTree(session.child);
  }
}

const globalForTermMgr = globalThis as typeof globalThis & {
  __pwLocalTerminalManager?: LocalTerminalPoolManager;
};

export function getLocalTerminalManager(): LocalTerminalPoolManager {
  if (!globalForTermMgr.__pwLocalTerminalManager) {
    globalForTermMgr.__pwLocalTerminalManager = new LocalTerminalPoolManager();
  }
  return globalForTermMgr.__pwLocalTerminalManager;
}
