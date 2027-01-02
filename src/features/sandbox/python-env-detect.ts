import fs from "fs";
import os from "os";
import path from "path";
import { spawnSync } from "child_process";
import { PACKAGE_SPEC_REGEX, type PythonEnvDescriptor } from "./ide-schemas";
import { detectLocalPythonRuntime } from "./local-python-detect";
import { getPersistentWorkspaceDir } from "./workspace-mirror-fs";

export interface UvBinaryInfo {
  available: boolean;
  executable: string | null;
  version: string | null;
}

const CACHE_TTL_MS = 60_000;
let uvCache: { value: UvBinaryInfo; checkedAt: number } | null = null;
const envListCache = new Map<string, { value: PythonEnvDescriptor[]; checkedAt: number }>();

export function clearPythonEnvCaches(): void {
  uvCache = null;
  envListCache.clear();
}

export function validatePackageSpec(spec: string): boolean {
  const trimmed = spec.trim();
  if (!trimmed || trimmed.length > 120) return false;
  if (trimmed.startsWith("-")) return false;
  return PACKAGE_SPEC_REGEX.test(trimmed);
}

export function getVenvPythonPath(workspaceDir: string): string {
  return process.platform === "win32"
    ? path.join(workspaceDir, ".venv", "Scripts", "python.exe")
    : path.join(workspaceDir, ".venv", "bin", "python");
}

export function detectUvBinary(forceRefresh = false): UvBinaryInfo {
  const now = Date.now();
  if (!forceRefresh && uvCache && now - uvCache.checkedAt < CACHE_TTL_MS) {
    return uvCache.value;
  }

  const isWin = process.platform === "win32";
  const home = os.homedir();
  const candidates = [
    "uv",
    path.join(home, ".local", "bin", isWin ? "uv.exe" : "uv"),
    path.join(home, ".cargo", "bin", isWin ? "uv.exe" : "uv"),
  ];

  for (const cand of candidates) {
    try {
      const res = spawnSync(cand, ["--version"], {
        timeout: 3_000,
        windowsHide: true,
        encoding: "utf8",
      });
      if (res.status === 0 && !res.error) {
        const out = (res.stdout ?? "").trim();
        const m = out.match(/uv\s+([\d.]+)/i);
        const value: UvBinaryInfo = {
          available: true,
          executable: cand,
          version: m ? m[1] : out.slice(0, 40) || "installed",
        };
        uvCache = { value, checkedAt: now };
        return value;
      }
    } catch {
      // try next candidate
    }
  }

  const missing: UvBinaryInfo = { available: false, executable: null, version: null };
  uvCache = { value: missing, checkedAt: now };
  return missing;
}

const PROBE_ENV_PY = [
  "import importlib.util as u, json, sys",
  "mods = ['jedi','ruff','pytest','numpy','pandas','matplotlib']",
  "print(json.dumps({",
  "  'executable': sys.executable,",
  "  'version': sys.version.split()[0],",
  "  'tools': {m: bool(u.find_spec(m)) for m in mods}",
  "}))",
].join("\n");

export function probePythonInterpreter(executable: string): {
  ok: boolean;
  executable: string;
  version: string;
  tools: PythonEnvDescriptor["tools"];
} | null {
  try {
    const res = spawnSync(executable, ["-c", PROBE_ENV_PY], {
      timeout: 4_000,
      windowsHide: true,
      encoding: "utf8",
    });
    if (res.status !== 0 || res.error) return null;
    const stderr = (res.stderr ?? "").toLowerCase();
    if (stderr.includes("microsoft store") || stderr.includes("app execution aliases")) {
      return null;
    }
    const line = (res.stdout ?? "").trim().split(/\r?\n/).pop() ?? "";
    const parsed = JSON.parse(line) as {
      executable?: string;
      version?: string;
      tools?: Partial<PythonEnvDescriptor["tools"]>;
    };
    if (!parsed.executable || !parsed.version) return null;
    return {
      ok: true,
      executable: parsed.executable,
      version: parsed.version,
      tools: {
        jedi: Boolean(parsed.tools?.jedi),
        ruff: Boolean(parsed.tools?.ruff),
        pytest: Boolean(parsed.tools?.pytest),
        numpy: Boolean(parsed.tools?.numpy),
        pandas: Boolean(parsed.tools?.pandas),
        matplotlib: Boolean(parsed.tools?.matplotlib),
      },
    };
  } catch {
    return null;
  }
}

function collectCandidateExecutables(sessionId?: string): Array<{
  executable: string;
  label: string;
  kind: PythonEnvDescriptor["kind"];
}> {
  const candidates: Array<{
    executable: string;
    label: string;
    kind: PythonEnvDescriptor["kind"];
  }> = [];

  if (sessionId) {
    const wsDir = getPersistentWorkspaceDir(sessionId);
    const venvPy = getVenvPythonPath(wsDir);
    if (fs.existsSync(venvPy)) {
      candidates.push({
        executable: venvPy,
        label: "Workspace .venv",
        kind: "workspace_venv",
      });
    }
  }

  const defaultPy = detectLocalPythonRuntime();
  if (defaultPy.available && defaultPy.executable) {
    candidates.push({
      executable: defaultPy.executable,
      label: `System Python ${defaultPy.version ?? ""}`.trim(),
      kind: "system",
    });
  }

  if (process.platform === "win32") {
    try {
      const pyList = spawnSync("py", ["-0p"], {
        timeout: 3_000,
        windowsHide: true,
        encoding: "utf8",
      });
      if (pyList.status === 0 && pyList.stdout) {
        for (const rawLine of pyList.stdout.split(/\r?\n/)) {
          const m = rawLine.match(/\s+([A-Za-z]:\\[^\r\n]+python\.exe)\s*$/i);
          if (m && fs.existsSync(m[1])) {
            candidates.push({
              executable: m[1],
              label: `Python (${path.basename(path.dirname(m[1]))})`,
              kind: "system",
            });
          }
        }
      }
    } catch {
      // ignore if py launcher not present
    }
  }

  // Conda / Mamba / Miniforge discovery
  const home = os.homedir();
  const condaRoots = [
    process.env.CONDA_PREFIX,
    path.join(home, "miniconda3"),
    path.join(home, "anaconda3"),
    path.join(home, "miniforge3"),
    path.join(home, "mambaforge"),
  ].filter((x): x is string => Boolean(x));

  for (const root of condaRoots) {
    const envsDir = path.join(root, "envs");
    if (fs.existsSync(envsDir)) {
      try {
        for (const entry of fs.readdirSync(envsDir, { withFileTypes: true }).slice(0, 8)) {
          if (!entry.isDirectory()) continue;
          const exe =
            process.platform === "win32"
              ? path.join(envsDir, entry.name, "python.exe")
              : path.join(envsDir, entry.name, "bin", "python");
          if (fs.existsSync(exe)) {
            candidates.push({
              executable: exe,
              label: `Conda: ${entry.name}`,
              kind: "conda",
            });
          }
        }
      } catch {
        // skip unreadable conda dir
      }
    }
  }

  return candidates;
}

export function discoverPythonEnvironments(args?: {
  sessionId?: string;
  activeExecutable?: string | null;
  forceRefresh?: boolean;
}): PythonEnvDescriptor[] {
  const cacheKey = args?.sessionId ?? "__global__";
  const now = Date.now();
  const cached = envListCache.get(cacheKey);
  if (!args?.forceRefresh && cached && now - cached.checkedAt < CACHE_TTL_MS) {
    return cached.value.map((env) => ({
      ...env,
      isActive: args?.activeExecutable
        ? path.resolve(env.executable).toLowerCase() ===
          path.resolve(args.activeExecutable).toLowerCase()
        : env.isActive,
    }));
  }

  const rawCandidates = collectCandidateExecutables(args?.sessionId);
  if (args?.activeExecutable && fs.existsSync(args.activeExecutable)) {
    rawCandidates.unshift({
      executable: args.activeExecutable,
      label: "Active Interpreter",
      kind: "custom",
    });
  }

  const seenNorm = new Set<string>();
  const results: PythonEnvDescriptor[] = [];

  for (const cand of rawCandidates) {
    const probed = probePythonInterpreter(cand.executable);
    if (!probed) continue;
    const normExe = path.resolve(probed.executable).toLowerCase();
    if (seenNorm.has(normExe)) continue;
    seenNorm.add(normExe);

    const isWorkspaceVenv = cand.kind === "workspace_venv";
    const label = isWorkspaceVenv
      ? `Workspace .venv (${probed.version})`
      : cand.kind === "conda"
        ? `${cand.label} (${probed.version})`
        : `Python ${probed.version}`;

    results.push({
      id: `pyenv_${results.length + 1}_${probed.version}`,
      label,
      executable: probed.executable,
      version: probed.version,
      kind: cand.kind,
      isActive: false,
      tools: probed.tools,
    });
  }

  const activeNorm = args?.activeExecutable
    ? path.resolve(args.activeExecutable).toLowerCase()
    : results[0]
      ? path.resolve(results[0].executable).toLowerCase()
      : null;

  const final = results.map((env) => ({
    ...env,
    isActive: activeNorm !== null && path.resolve(env.executable).toLowerCase() === activeNorm,
  }));

  envListCache.set(cacheKey, { value: final, checkedAt: now });
  return final;
}
