import fs from "fs";
import path from "path";
import { execFile, spawn, spawnSync } from "child_process";
import { promisify } from "node:util";
import type { PythonLspDiagnostic, PythonPackageInfo } from "./ide-schemas";
import { buildSanitizedEnv, killProcessTree } from "./local-runtime-service";
import {
  clearPythonEnvCaches,
  detectUvBinary,
  getVenvPythonPath,
  validatePackageSpec,
} from "./python-env-detect";
import { resolveSessionPythonExecutable } from "./python-kernel-helpers";
import { getPythonKernelManager } from "./python-kernel-manager";
import { getSandboxCapabilitiesStatus } from "./runs-service";
import { readSandboxFileText, type SandboxScope } from "./workspace-fs-service";
import { getPersistentWorkspaceDir } from "./workspace-mirror-fs";
import { updateWorkspaceInterpreterBySession } from "./workspace-registry-service";

function assertLocalEnvAllowed(requireNetwork = false): void {
  const caps = getSandboxCapabilitiesStatus();
  if (!caps.localRuntimeAllowedByEnv) {
    throw new Error("Local Python environments are disabled on public/cloud installations.");
  }
  if (!caps.localRuntimeEnabled) {
    throw new Error("Local Sandbox Runtime is disabled in Settings.");
  }
  if (requireNetwork && !caps.localAllowNetwork) {
    throw new Error(
      "Outbound network is disabled for Local Runtime. Enable network in Settings or toggle Offline mode off to install packages."
    );
  }
}

const execFileAsync = promisify(execFile);

export async function listInstalledPythonPackages(executable: string): Promise<PythonPackageInfo[]> {
  assertLocalEnvAllowed(false);
  if (!fs.existsSync(executable)) return [];
  const uv = detectUvBinary();
  // Query local metadata without holding up SSE, editor requests or kernel controls.
  const commands = [];
  if (uv.available && uv.executable) {
    commands.push({ file: uv.executable, args: ["--offline", "pip", "list", "--python", executable, "--format", "json"], timeout: 10_000 });
  }
  commands.push({ file: executable, args: ["-m", "pip", "list", "--disable-pip-version-check", "--format=json"], timeout: 15_000 });
  for (const { file, args, timeout } of commands) {
    try {
      const { stdout } = await execFileAsync(file, args, { timeout, windowsHide: true, encoding: "utf8" });
      const parsed = JSON.parse(stdout) as PythonPackageInfo[];
      return parsed
        .filter((p) => p.name)
        .map((p) => ({ name: String(p.name), version: String(p.version ?? "") }))
        .sort((a, b) => a.name.localeCompare(b.name));
    } catch {
      // Some interpreters only support pip, or have no package manager.
    }
  }
  return [];
}

export async function createWorkspaceVenv(args: {
  sessionId: string;
  baseExecutable?: string;
  onLog?: (text: string) => void;
}): Promise<{ ok: boolean; executable: string; venvDir: string; usedUv: boolean; output: string }> {
  assertLocalEnvAllowed(false);
  const wsDir = getPersistentWorkspaceDir(args.sessionId);
  const venvDir = path.join(wsDir, ".venv");
  const basePy =
    args.baseExecutable && fs.existsSync(args.baseExecutable)
      ? args.baseExecutable
      : resolveSessionPythonExecutable(args.sessionId);
  if (!basePy) {
    throw new Error("No local Python 3 interpreter available to create .venv.");
  }

  const uv = detectUvBinary();
  const useUv = Boolean(uv.available && uv.executable);
  const cmd = useUv ? uv.executable! : basePy;
  const cmdArgs = useUv
    ? ["venv", venvDir, "--python", basePy, "--seed", "--allow-existing"]
    : ["-m", "venv", venvDir];

  const output = await runStreamingSubprocess({
    cmd,
    cmdArgs,
    cwd: wsDir,
    allowNetwork: true,
    timeoutMs: 90_000,
    onLog: args.onLog,
  });

  const venvPy = getVenvPythonPath(wsDir);
  if (!output.ok || !fs.existsSync(venvPy)) {
    throw new Error(output.text || "Failed to create workspace .venv.");
  }

  clearPythonEnvCaches();
  updateWorkspaceInterpreterBySession(args.sessionId, venvPy, venvDir);
  await getPythonKernelManager().switchInterpreter(args.sessionId, venvPy);

  return { ok: true, executable: venvPy, venvDir, usedUv: useUv, output: output.text };
}

export async function managePythonPackages(args: {
  sessionId: string;
  action: "install" | "uninstall";
  packages: string[];
  executable?: string;
  onLog?: (text: string) => void;
}): Promise<{ ok: boolean; usedUv: boolean; output: string; executable: string }> {
  assertLocalEnvAllowed(args.action === "install");
  const cleanSpecs = args.packages.map((p) => p.trim()).filter(Boolean);
  if (cleanSpecs.length === 0) {
    throw new Error("At least one package specification is required.");
  }
  for (const spec of cleanSpecs) {
    if (!validatePackageSpec(spec)) {
      throw new Error(`Invalid or unsafe package specifier: "${spec}"`);
    }
  }

  const exe =
    args.executable && fs.existsSync(args.executable)
      ? args.executable
      : resolveSessionPythonExecutable(args.sessionId);
  if (!exe) {
    throw new Error("No working local Python 3 interpreter found.");
  }

  const wsDir = getPersistentWorkspaceDir(args.sessionId);
  const uv = detectUvBinary();
  const useUv = Boolean(uv.available && uv.executable);
  const cmd = useUv ? uv.executable! : exe;
  const cmdArgs = useUv
    ? ["pip", args.action, "--python", exe, ...cleanSpecs]
    : ["-m", "pip", args.action, ...(args.action === "uninstall" ? ["-y"] : []), ...cleanSpecs];

  const res = await runStreamingSubprocess({
    cmd,
    cmdArgs,
    cwd: wsDir,
    allowNetwork: args.action === "install",
    timeoutMs: 180_000,
    onLog: args.onLog,
  });

  clearPythonEnvCaches();
  return { ok: res.ok, usedUv: useUv, output: res.text, executable: exe };
}

export async function installRequirementsFile(args: {
  scope: SandboxScope;
  requirementsPath?: string;
  executable?: string;
  onLog?: (text: string) => void;
}): Promise<{ ok: boolean; usedUv: boolean; output: string; packages: string[] }> {
  const { content } = readSandboxFileText(args.scope, args.requirementsPath ?? "requirements.txt");
  const packages = content
    .split(/\r?\n/)
    .map((line) => line.replace(/#.*$/, "").trim())
    .filter((line) => Boolean(line) && !line.startsWith("-"))
    .slice(0, 40);
  if (packages.length === 0) {
    throw new Error("No valid package entries found in requirements file.");
  }
  const res = await managePythonPackages({
    sessionId: args.scope.sessionId,
    action: "install",
    packages,
    executable: args.executable,
    onLog: args.onLog,
  });
  return { ...res, packages };
}

function resolveRuffInvocation(executable: string | null): { cmd: string; prefix: string[] } | null {
  if (executable) {
    const dir = path.dirname(executable);
    const localRuff = path.join(dir, process.platform === "win32" ? "ruff.exe" : "ruff");
    if (fs.existsSync(localRuff)) return { cmd: localRuff, prefix: [] };
  }
  try {
    const probe = spawnSync("ruff", ["--version"], { timeout: 2_000, windowsHide: true, encoding: "utf8" });
    if (probe.status === 0 && !probe.error) return { cmd: "ruff", prefix: [] };
  } catch {
    // fallback
  }
  if (executable) {
    try {
      const modProbe = spawnSync(executable, ["-m", "ruff", "--version"], {
        timeout: 2_500,
        windowsHide: true,
        encoding: "utf8",
      });
      if (modProbe.status === 0 && !modProbe.error) {
        return { cmd: executable, prefix: ["-m", "ruff"] };
      }
    } catch {
      // not installed
    }
  }
  return null;
}

export function runRuffDiagnostics(
  executable: string | null,
  code: string,
  filePath = "main.py"
): PythonLspDiagnostic[] {
  const ruff = resolveRuffInvocation(executable);
  if (!ruff) return [];
  try {
    const res = spawnSync(
      ruff.cmd,
      [...ruff.prefix, "check", "--stdin-filename", filePath, "--output-format", "json", "-"],
      { input: code, timeout: 4_000, windowsHide: true, encoding: "utf8" }
    );
    if (!res.stdout) return [];
    const parsed = JSON.parse(res.stdout) as Array<{
      code?: string;
      message?: string;
      location?: { row?: number; column?: number };
      end_location?: { row?: number; column?: number };
    }>;
    return parsed.slice(0, 60).map((item) => ({
      line: Math.max(1, item.location?.row ?? 1),
      col: Math.max(0, (item.location?.column ?? 1) - 1),
      endLine: Math.max(1, item.end_location?.row ?? item.location?.row ?? 1),
      endCol: Math.max(1, (item.end_location?.column ?? 2) - 1),
      severity: item.code?.startsWith("E") || item.code?.startsWith("F") ? "error" : "warning",
      message: item.message || "Ruff diagnostic",
      code: item.code,
      source: "ruff",
    }));
  } catch {
    return [];
  }
}

export function formatPythonCodeWithRuff(args: {
  executable: string | null;
  code: string;
  filePath?: string;
  fix?: boolean;
}): { formatted: string; changed: boolean; tool: "ruff" | "none"; message?: string } {
  const ruff = resolveRuffInvocation(args.executable);
  if (!ruff) {
    return {
      formatted: args.code,
      changed: false,
      tool: "none",
      message: "Install ruff in Packages → Dev Tools for instant formatting & lint autofix.",
    };
  }
  let current = args.code;
  const fname = args.filePath || "main.py";
  if (args.fix) {
    const fixRes = spawnSync(
      ruff.cmd,
      [...ruff.prefix, "check", "--fix", "--stdin-filename", fname, "-"],
      { input: current, timeout: 5_000, windowsHide: true, encoding: "utf8" }
    );
    if (fixRes.stdout) current = fixRes.stdout;
  }
  const fmtRes = spawnSync(
    ruff.cmd,
    [...ruff.prefix, "format", "--stdin-filename", fname, "-"],
    { input: current, timeout: 5_000, windowsHide: true, encoding: "utf8" }
  );
  if (fmtRes.status === 0 && typeof fmtRes.stdout === "string") {
    return { formatted: fmtRes.stdout, changed: fmtRes.stdout !== args.code, tool: "ruff" };
  }
  return {
    formatted: current,
    changed: current !== args.code,
    tool: "ruff",
    message: fmtRes.stderr?.slice(0, 300) || undefined,
  };
}

function runStreamingSubprocess(args: {
  cmd: string;
  cmdArgs: string[];
  cwd: string;
  allowNetwork: boolean;
  timeoutMs: number;
  onLog?: (text: string) => void;
}): Promise<{ ok: boolean; text: string }> {
  return new Promise((resolve) => {
    const env = buildSanitizedEnv(args.cwd, args.allowNetwork);
    let out = "";
    let settled = false;

    const child = spawn(args.cmd, args.cmdArgs, {
      cwd: args.cwd,
      env,
      shell: false,
      windowsHide: true,
    });

    const timer = setTimeout(() => {
      killProcessTree(child);
      if (!settled) {
        settled = true;
        const msg = "\nOperation timed out.";
        out += msg;
        args.onLog?.(msg);
        resolve({ ok: false, text: out });
      }
    }, args.timeoutMs);

    const onChunk = (chunk: Buffer) => {
      const txt = chunk.toString("utf8");
      if (out.length < 64_000) out += txt;
      args.onLog?.(txt);
    };
    child.stdout?.on("data", onChunk);
    child.stderr?.on("data", onChunk);
    child.on("error", (err) => {
      clearTimeout(timer);
      if (!settled) {
        settled = true;
        args.onLog?.(err.message);
        resolve({ ok: false, text: out + err.message });
      }
    });
    child.on("close", (code) => {
      clearTimeout(timer);
      if (!settled) {
        settled = true;
        resolve({ ok: code === 0, text: out });
      }
    });
  });
}
