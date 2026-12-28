import fs from "fs";
import path from "path";
import { spawn, spawnSync, type ChildProcess } from "child_process";
import { getDataDir } from "@/db";
import {
  detectLocalPythonRuntime,
  rewriteWindowsPythonCommand,
} from "./local-python-detect";
import { getSandboxCapabilitiesStatus } from "./runs-service";
import { createSandboxSnapshot } from "./snapshot-service";
import {
  listSandboxFiles,
  resolveSandboxFileRecord,
  writeSandboxFileBuffer,
  type SandboxScope,
} from "./workspace-fs-service";

export const MAX_LOCAL_OUTPUT_CHARS = 64_000;
const MAX_SYNC_BACK_FILES = 30;
const MAX_SYNC_BACK_FILE_BYTES = 4 * 1024 * 1024;
const SKIP_SYNC_DIRS = new Set([
  ".git",
  "node_modules",
  "__pycache__",
  ".venv",
  "venv",
  ".pytest_cache",
]);

const DANGEROUS_COMMAND_PATTERNS: Array<{ pattern: RegExp; reason: string }> = [
  { pattern: /\brm\s+-[a-z]*r[a-z]*f[a-z]*\s+[\/\\~]/i, reason: "Destructive recursive delete on root/home path is blocked." },
  { pattern: /\b(mkfs|fdisk|diskpart|format\s+[a-z]:|shutdown|reboot|halt|poweroff)\b/i, reason: "System administration command is blocked in sandbox." },
  { pattern: /\b(reg\s+(add|delete|save)|net\s+user|icacls|takeown|bcdedit)\b/i, reason: "OS privilege/registry modification is blocked." },
  { pattern: /\bpowershell(?:\.exe)?\b[\s\S]*-(?:enc|encodedcommand)\b/i, reason: "Encoded PowerShell commands are blocked in sandbox." },
  { pattern: /(?:pagewise\.db|\.secret|\/etc\/shadow|\/etc\/passwd)/i, reason: "Access to host credentials or PageWise database is blocked." },
  { pattern: /(?:^|[\s"'=])(?:\.\.[/\\]){2,}/, reason: "Parent directory traversal outside sandbox directory is blocked." },
];

export function validateLocalSandboxCommand(command: string): { ok: true } | { ok: false; reason: string } {
  const trimmed = command.trim();
  if (!trimmed) return { ok: false, reason: "Command must not be empty." };
  if (trimmed.length > 4_000) return { ok: false, reason: "Command exceeds 4000 characters." };
  for (const rule of DANGEROUS_COMMAND_PATTERNS) {
    if (rule.pattern.test(trimmed)) {
      return { ok: false, reason: rule.reason };
    }
  }
  return { ok: true };
}

export function getIsolatedSandboxDir(sessionId: string): string {
  const safeId = sessionId.replace(/[^a-zA-Z0-9_-]/g, "_").slice(0, 80) || "session";
  const dir = path.join(getDataDir(), "sandbox-runs", safeId);
  fs.mkdirSync(dir, { recursive: true });
  return dir;
}

export function buildSanitizedEnv(sandboxDir: string, allowNetwork: boolean): NodeJS.ProcessEnv {
  const env: NodeJS.ProcessEnv = {
    NODE_ENV: process.env.NODE_ENV ?? "production",
  };
  const passthrough = [
    "PATH",
    "PATHEXT",
    "SystemRoot",
    "SystemDrive",
    "WINDIR",
    "COMSPEC",
    "OS",
    "ProgramData",
    "ProgramFiles",
    "ProgramFiles(x86)",
    "CommonProgramFiles",
    "PROCESSOR_ARCHITECTURE",
    "NUMBER_OF_PROCESSORS",
    "LANG",
    "LC_ALL",
    "TERM",
    "PYTHONUTF8",
    "PYTHONIOENCODING",
  ];
  const seenLower = new Set<string>(["node_env"]);
  for (const key of passthrough) {
    const lower = key.toLowerCase();
    if (seenLower.has(lower)) continue;
    // Match exact or case-insensitive key from process.env without duplicating PATH/Path on Windows
    const actualKey =
      process.env[key] !== undefined
        ? key
        : Object.keys(process.env).find((k) => k.toLowerCase() === lower);
    if (actualKey && process.env[actualKey] !== undefined) {
      env[key] = process.env[actualKey];
      seenLower.add(lower);
    }
  }
  env.HOME = sandboxDir;
  env.USERPROFILE = sandboxDir;
  env.TMP = sandboxDir;
  env.TEMP = sandboxDir;
  env.TMPDIR = sandboxDir;
  env.PYTHONUTF8 = "1";
  env.PYTHONIOENCODING = "utf-8";
  env.MPLBACKEND = "Agg";
  env.PAGEWISE_SANDBOX = "1";
  if (!allowNetwork) {
    // Route standard HTTP/S clients to an unreachable loopback port to prevent unintended outbound calls
    env.HTTP_PROXY = "http://127.0.0.1:9";
    env.HTTPS_PROXY = "http://127.0.0.1:9";
    env.ALL_PROXY = "http://127.0.0.1:9";
    env.NO_PROXY = "";
    env.PIP_NO_INDEX = "1";
    env.NPM_CONFIG_OFFLINE = "true";
  }
  return env;
}

export function killProcessTree(child: ChildProcess): void {
  const pid = child.pid;
  if (!pid) {
    try {
      child.kill("SIGKILL");
    } catch {
      // ignore
    }
    return;
  }
  if (process.platform === "win32") {
    try {
      spawnSync("taskkill", ["/PID", String(pid), "/T", "/F"], {
        windowsHide: true,
        timeout: 3_000,
      });
    } catch {
      try {
        child.kill("SIGKILL");
      } catch {
        // ignore
      }
    }
    return;
  }
  try {
    process.kill(-pid, "SIGKILL");
  } catch {
    try {
      child.kill("SIGKILL");
    } catch {
      // ignore
    }
  }
}

export function syncWorkspaceToSandboxDir(scope: SandboxScope, sandboxDir: string): Map<string, number> {
  const files = listSandboxFiles(scope);
  const mtimes = new Map<string, number>();

  for (const f of files) {
    const resolved = resolveSandboxFileRecord(scope, f.relativePath);
    if (!resolved) continue;
    const dest = path.resolve(sandboxDir, f.relativePath);
    if (!dest.startsWith(path.resolve(sandboxDir) + path.sep)) continue;
    fs.mkdirSync(path.dirname(dest), { recursive: true });
    fs.copyFileSync(resolved.fullPath, dest);
    mtimes.set(f.relativePath, fs.statSync(dest).mtimeMs);
  }

  return mtimes;
}

function collectLocalDirFiles(
  rootDir: string,
  currentDir: string,
  out: Array<{ relativePath: string; fullPath: string; mtimeMs: number; size: number }>
): void {
  if (out.length >= MAX_SYNC_BACK_FILES) return;
  for (const entry of fs.readdirSync(currentDir, { withFileTypes: true })) {
    if (out.length >= MAX_SYNC_BACK_FILES) return;
    if (SKIP_SYNC_DIRS.has(entry.name) || entry.name.startsWith(".")) continue;
    const full = path.join(currentDir, entry.name);
    if (entry.isDirectory()) {
      collectLocalDirFiles(rootDir, full, out);
    } else if (entry.isFile()) {
      const stat = fs.statSync(full);
      if (stat.size <= MAX_SYNC_BACK_FILE_BYTES) {
        const rel = path.relative(rootDir, full).replace(/\\/g, "/");
        out.push({ relativePath: rel, fullPath: full, mtimeMs: stat.mtimeMs, size: stat.size });
      }
    }
  }
}

export function syncBackSandboxDirChanges(args: {
  scope: SandboxScope;
  sandboxDir: string;
  beforeMtimes: Map<string, number>;
  snapshotLabel: string;
}): string[] {
  const diskFiles: Array<{ relativePath: string; fullPath: string; mtimeMs: number; size: number }> = [];
  try {
    collectLocalDirFiles(args.sandboxDir, args.sandboxDir, diskFiles);
  } catch {
    return [];
  }

  const changed = diskFiles.filter((f) => {
    const prev = args.beforeMtimes.get(f.relativePath);
    return prev === undefined || Math.abs(f.mtimeMs - prev) > 10;
  });

  const syncedFiles: string[] = [];
  if (changed.length > 0) {
    const hasOverwrite = changed.some((f) => args.beforeMtimes.has(f.relativePath));
    if (hasOverwrite) {
      try {
        createSandboxSnapshot({
          scope: args.scope,
          label: args.snapshotLabel.slice(0, 100),
          source: "auto",
        });
      } catch {
        // non-fatal
      }
    }
    for (const f of changed) {
      try {
        const buf = fs.readFileSync(f.fullPath);
        writeSandboxFileBuffer({
          scope: args.scope,
          relativePath: f.relativePath,
          buffer: buf,
        });
        syncedFiles.push(f.relativePath);
      } catch {
        // skip
      }
    }
  }
  return syncedFiles;
}

export interface LocalCommandExecutionResult {
  ok: boolean;
  exitCode: number | null;
  timedOut: boolean;
  stdout: string;
  stderr: string;
  durationMs: number;
  syncedFiles: string[];
  error?: string;
}

export async function executeLocalSandboxCommand(args: {
  scope: SandboxScope;
  command: string;
  timeoutSec?: number;
  bypassSettingCheck?: boolean;
}): Promise<LocalCommandExecutionResult> {
  const startedAt = Date.now();
  const caps = getSandboxCapabilitiesStatus();
  if (!caps.localRuntimeAllowedByEnv) {
    return {
      ok: false,
      exitCode: null,
      timedOut: false,
      stdout: "",
      stderr: "Local Sandbox Runtime is disabled on public/cloud installations.",
      durationMs: 0,
      syncedFiles: [],
      error: "Local Sandbox Runtime is disabled on public/cloud installations.",
    };
  }
  if (!caps.localRuntimeEnabled && !args.bypassSettingCheck) {
    return {
      ok: false,
      exitCode: null,
      timedOut: false,
      stdout: "",
      stderr: "Local Sandbox Runtime is disabled. Enable it in Settings → Code & Data Sandbox.",
      durationMs: 0,
      syncedFiles: [],
      error: "Local Sandbox Runtime is disabled in Settings.",
    };
  }

  const check = validateLocalSandboxCommand(args.command);
  if (!check.ok) {
    return {
      ok: false,
      exitCode: null,
      timedOut: false,
      stdout: "",
      stderr: check.reason,
      durationMs: 0,
      syncedFiles: [],
      error: check.reason,
    };
  }

  const sandboxDir = getIsolatedSandboxDir(args.scope.sessionId);
  const beforeMtimes = syncWorkspaceToSandboxDir(args.scope, sandboxDir);
  const timeoutMs = Math.max(
    2_000,
    Math.min(120_000, (args.timeoutSec ?? caps.localTimeoutSec) * 1000)
  );
  const env = buildSanitizedEnv(sandboxDir, caps.localAllowNetwork);
  const effectiveCommand = rewriteWindowsPythonCommand(
    args.command,
    detectLocalPythonRuntime()
  );

  return new Promise<LocalCommandExecutionResult>((resolve) => {
    let stdout = "";
    let stderr = "";
    let timedOut = false;
    let settled = false;

    const child = spawn(effectiveCommand, {
      cwd: sandboxDir,
      env,
      shell: true,
      windowsHide: true,
      detached: process.platform !== "win32",
    });

    const timer = setTimeout(() => {
      timedOut = true;
      killProcessTree(child);
    }, timeoutMs);

    child.stdout?.on("data", (chunk: Buffer) => {
      if (stdout.length < MAX_LOCAL_OUTPUT_CHARS) {
        stdout += chunk.toString("utf8").slice(0, MAX_LOCAL_OUTPUT_CHARS - stdout.length);
      }
    });
    child.stderr?.on("data", (chunk: Buffer) => {
      if (stderr.length < MAX_LOCAL_OUTPUT_CHARS) {
        stderr += chunk.toString("utf8").slice(0, MAX_LOCAL_OUTPUT_CHARS - stderr.length);
      }
    });

    const finalize = (exitCode: number | null, errMsg?: string) => {
      if (settled) return;
      settled = true;
      clearTimeout(timer);

      const syncedFiles = syncBackSandboxDirChanges({
        scope: args.scope,
        sandboxDir,
        beforeMtimes,
        snapshotLabel: `Before local cmd: ${args.command.slice(0, 40)}`,
      });

      const ok = !timedOut && !errMsg && exitCode === 0;
      const finalStderr = timedOut
        ? `${stderr}${stderr ? "\n" : ""}Command timed out after ${Math.round(timeoutMs / 1000)}s.`
        : errMsg
          ? `${stderr}${stderr ? "\n" : ""}${errMsg}`
          : stderr;

      resolve({
        ok,
        exitCode,
        timedOut,
        stdout,
        stderr: finalStderr,
        durationMs: Date.now() - startedAt,
        syncedFiles,
        ...(!ok ? { error: finalStderr.slice(0, 400) || `Exited with code ${exitCode}` } : {}),
      });
    };

    child.on("error", (err) => finalize(null, err.message));
    child.on("close", (code) => finalize(code));
  });
}
