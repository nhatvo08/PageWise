import { spawnSync } from "child_process";

export interface LocalPythonInfo {
  available: boolean;
  command: string | null;
  prefixArgs: string[];
  executable: string | null;
  version: string | null;
  python3BrokenOnWindows: boolean;
}

const CACHE_TTL_MS = 60_000;
let cachedInfo: { value: LocalPythonInfo; checkedAt: number } | null = null;

function probePythonCandidate(
  command: string,
  prefixArgs: string[] = []
): { ok: boolean; executable: string | null; version: string | null } {
  try {
    const res = spawnSync(
      command,
      [
        ...prefixArgs,
        "-c",
        "import sys; print(sys.executable); print(sys.version.split()[0])",
      ],
      {
        timeout: 4_000,
        windowsHide: true,
        encoding: "utf8",
      }
    );
    if (res.status !== 0 || res.error) {
      return { ok: false, executable: null, version: null };
    }
    const stderr = (res.stderr ?? "").toLowerCase();
    if (stderr.includes("microsoft store") || stderr.includes("app execution aliases")) {
      return { ok: false, executable: null, version: null };
    }
    const lines = (res.stdout ?? "")
      .split(/\r?\n/)
      .map((l) => l.trim())
      .filter(Boolean);
    if (lines.length < 2) {
      return { ok: false, executable: null, version: null };
    }
    const [executable, version] = lines;
    if (!executable || !/^\d+\.\d+/.test(version)) {
      return { ok: false, executable: null, version: null };
    }
    return { ok: true, executable, version };
  } catch {
    return { ok: false, executable: null, version: null };
  }
}

export function clearLocalPythonCache(): void {
  cachedInfo = null;
}

/**
 * Detects a real, working Python 3 interpreter on the host machine while
 * filtering out broken Windows Microsoft Store App Execution Aliases stubs.
 */
export function detectLocalPythonRuntime(forceRefresh = false): LocalPythonInfo {
  const now = Date.now();
  if (!forceRefresh && cachedInfo && now - cachedInfo.checkedAt < CACHE_TTL_MS) {
    return cachedInfo.value;
  }

  const isWin = process.platform === "win32";
  const candidates: Array<{ command: string; prefixArgs: string[] }> = isWin
    ? [
        { command: "python", prefixArgs: [] },
        { command: "py", prefixArgs: ["-3"] },
        { command: "python3", prefixArgs: [] },
      ]
    : [
        { command: "python3", prefixArgs: [] },
        { command: "python", prefixArgs: [] },
      ];

  let found: LocalPythonInfo | null = null;
  let python3WorksOnWindows = false;

  for (const cand of candidates) {
    const probed = probePythonCandidate(cand.command, cand.prefixArgs);
    if (probed.ok) {
      if (isWin && cand.command === "python3") {
        python3WorksOnWindows = true;
      }
      if (!found) {
        found = {
          available: true,
          command: cand.command,
          prefixArgs: cand.prefixArgs,
          executable: probed.executable,
          version: probed.version,
          python3BrokenOnWindows: false,
        };
      }
    }
  }

  if (found && isWin && !python3WorksOnWindows) {
    // Check whether `python3` itself works on Windows or hits the Store stub
    const py3 = probePythonCandidate("python3", []);
    found.python3BrokenOnWindows = !py3.ok;
  }

  const result: LocalPythonInfo = found ?? {
    available: false,
    command: null,
    prefixArgs: [],
    executable: null,
    version: null,
    python3BrokenOnWindows: isWin,
  };

  cachedInfo = { value: result, checkedAt: now };
  return result;
}

/**
 * On Windows, `python3` frequently points to the Microsoft Store stub that exits
 * with code 9009 even when a real Python 3 binary is installed. Rewrites command
 * invocations of `python3` (at command positions) to the detected real binary.
 */
export function rewriteWindowsPythonCommand(
  command: string,
  info: LocalPythonInfo = detectLocalPythonRuntime()
): string {
  if (process.platform !== "win32" || !info.available || !info.executable) {
    return command;
  }
  if (!info.python3BrokenOnWindows) {
    return command;
  }
  const quotedExe = info.executable.includes(" ")
    ? `"${info.executable}"`
    : info.executable;
  // Replace `python3` or `python3.exe` only at command-start boundaries (start of string, ;, &&, ||, |, &)
  return command.replace(
    /(^|[\s;&|])python3(?:\.exe)?(?=$|[\s;&|])/gi,
    `$1${quotedExe}`
  );
}
