import fs from "fs";
import path from "path";
import { spawn } from "child_process";
import { createId } from "@/lib/utils";
import { detectLocalPythonRuntime } from "./local-python-detect";
import {
  buildSanitizedEnv,
  getIsolatedSandboxDir,
  killProcessTree,
  MAX_LOCAL_OUTPUT_CHARS,
  syncBackSandboxDirChanges,
  syncWorkspaceToSandboxDir,
} from "./local-runtime-service";
import { getSandboxCapabilitiesStatus } from "./runs-service";
import type { SandboxImageOutput } from "./schemas";
import type { SandboxScope } from "./workspace-fs-service";

/**
 * Python runner harness for Local Runtime execution.
 * Mirrors Pyodide's conventions so scripts are 100% portable between Browser WASM and Local Python:
 * - Maps `/workspace/...` and `/output/...` transparently into the isolated session folder
 * - Jupyter-style last-expression repr output
 * - Automatic matplotlib Agg figure capture as base64 PNGs (no `plt.show()` warnings)
 * - Clean `SystemExit` and non-interactive `input()` handling
 */
const LOCAL_PYTHON_HARNESS = `
import ast, base64, builtins, contextlib, io, json, os, sys, traceback

_sandbox_dir = os.path.abspath(sys.argv[1])
_code_path = sys.argv[2]
_result_path = sys.argv[3]
_output_dir = os.path.join(_sandbox_dir, "output")
os.makedirs(_output_dir, exist_ok=True)
os.chdir(_sandbox_dir)
if _sandbox_dir not in sys.path:
    sys.path.insert(0, _sandbox_dir)

def _pw_map_path(p):
    if isinstance(p, os.PathLike):
        p = os.fspath(p)
    if not isinstance(p, str):
        return p
    norm = p.replace(chr(92), "/")
    if norm == "/workspace":
        return _sandbox_dir
    if norm.startswith("/workspace/"):
        return os.path.join(_sandbox_dir, norm[len("/workspace/"):])
    if norm == "/output":
        return _output_dir
    if norm.startswith("/output/"):
        return os.path.join(_output_dir, norm[len("/output/"):])
    return p

_orig_open = builtins.open
def _pw_open(file, *args, **kwargs):
    mapped = _pw_map_path(file)
    if isinstance(mapped, str):
        mode = args[0] if args else kwargs.get("mode", "r")
        if any(m in str(mode) for m in ("w", "a", "x", "+")):
            parent = os.path.dirname(os.path.abspath(mapped))
            if parent:
                os.makedirs(parent, exist_ok=True)
    return _orig_open(mapped, *args, **kwargs)

builtins.open = _pw_open

_orig_input = builtins.input
def _pw_disabled_input(prompt=""):
    if prompt:
        sys.stdout.write(str(prompt))
    raise EOFError("input() is not available in the non-interactive Sandbox; assign values directly or read from /workspace files.")
builtins.input = _pw_disabled_input

_plt = None
_orig_plt_show = None
try:
    import matplotlib
    matplotlib.use("Agg")
    import matplotlib.pyplot as _plt
    _plt.close("all")
    _orig_plt_show = _plt.show
    _plt.show = lambda *a, **kw: None
except Exception:
    _plt = None

with _orig_open(_code_path, "r", encoding="utf-8") as _cf:
    _user_code = _cf.read()

_stdout_buf = io.StringIO()
_stderr_buf = io.StringIO()
_outcome = "ok"
_globals = {"__name__": "__main__", "__file__": os.path.join(_sandbox_dir, "main.py")}

try:
    with contextlib.redirect_stdout(_stdout_buf), contextlib.redirect_stderr(_stderr_buf):
        _parsed = ast.parse(_user_code, filename="<pagewise-python>", mode="exec")
        if _parsed.body and isinstance(_parsed.body[-1], ast.Expr):
            _last_expr = _parsed.body.pop()
            if _parsed.body:
                exec(compile(_parsed, "<pagewise-python>", "exec"), _globals)
            _expr_mod = ast.Expression(_last_expr.value)
            ast.fix_missing_locations(_expr_mod)
            _val = eval(compile(_expr_mod, "<pagewise-python>", "eval"), _globals)
            if _val is not None:
                _globals["_"] = _val
                print(repr(_val))
        else:
            exec(compile(_parsed, "<pagewise-python>", "exec"), _globals)
except SystemExit as _se:
    if _se.code not in (None, 0):
        _outcome = "error"
        _stderr_buf.write(f"SystemExit: {_se.code}" + chr(10))
except Exception:
    _outcome = "error"
    _exc_type, _exc_val, _exc_tb = sys.exc_info()
    while _exc_tb is not None and _exc_tb.tb_frame.f_code.co_filename != "<pagewise-python>":
        _exc_tb = _exc_tb.tb_next
    traceback.print_exception(_exc_type, _exc_val, _exc_tb, file=_stderr_buf)
finally:
    builtins.open = _orig_open
    builtins.input = _orig_input
    if _plt is not None and _orig_plt_show is not None:
        try:
            _plt.show = _orig_plt_show
        except Exception:
            pass

_images = []
if _plt is not None:
    try:
        for _idx, _fig_num in enumerate(_plt.get_fignums()[:6], start=1):
            _fig = _plt.figure(_fig_num)
            _bio = io.BytesIO()
            _fig.savefig(_bio, format="png", dpi=144, bbox_inches="tight")
            _images.append({
                "name": f"chart_{_idx}.png",
                "dataUrl": "data:image/png;base64," + base64.b64encode(_bio.getvalue()).decode("ascii"),
            })
        _plt.close("all")
    except Exception:
        pass

with _orig_open(_result_path, "w", encoding="utf-8") as _rf:
    json.dump({
        "outcome": _outcome,
        "stdout": _stdout_buf.getvalue()[:60000],
        "stderr": _stderr_buf.getvalue()[:60000],
        "images": _images,
    }, _rf)
`.trim();

export interface LocalPythonExecutionResult {
  ok: boolean;
  outcome: "ok" | "error" | "timeout";
  stdout: string;
  stderr: string;
  images: SandboxImageOutput[];
  syncedFiles: string[];
  durationMs: number;
  pythonVersion?: string | null;
  error?: string;
}

export async function executeLocalPythonCode(args: {
  scope: SandboxScope;
  code: string;
  entryFile?: string;
  timeoutSec?: number;
  bypassSettingCheck?: boolean;
}): Promise<LocalPythonExecutionResult> {
  const startedAt = Date.now();
  const caps = getSandboxCapabilitiesStatus();
  if (!caps.localRuntimeAllowedByEnv) {
    const msg = "Local Sandbox Runtime is disabled on public/cloud installations.";
    return {
      ok: false,
      outcome: "error",
      stdout: "",
      stderr: msg,
      images: [],
      syncedFiles: [],
      durationMs: 0,
      error: msg,
    };
  }
  if (!caps.localRuntimeEnabled && !args.bypassSettingCheck) {
    const msg =
      "Local Sandbox Runtime is disabled. Enable it in Settings → Code & Data Sandbox.";
    return {
      ok: false,
      outcome: "error",
      stdout: "",
      stderr: msg,
      images: [],
      syncedFiles: [],
      durationMs: 0,
      error: msg,
    };
  }

  const pyInfo = detectLocalPythonRuntime();
  if (!pyInfo.available || !pyInfo.executable) {
    const msg =
      "No working local Python 3 interpreter was found on PATH. Install Python 3 or switch to Browser Pyodide WASM.";
    return {
      ok: false,
      outcome: "error",
      stdout: "",
      stderr: msg,
      images: [],
      syncedFiles: [],
      durationMs: 0,
      error: msg,
    };
  }

  const sandboxDir = getIsolatedSandboxDir(args.scope.sessionId);
  const beforeMtimes = syncWorkspaceToSandboxDir(args.scope, sandboxDir);
  const runToken = createId("pyrun");
  // Hidden dot-files are automatically excluded from workspace sync-back
  const runnerPath = path.join(sandboxDir, `.pw_runner_${runToken}.py`);
  const codePath = path.join(sandboxDir, `.pw_code_${runToken}.py`);
  const resultPath = path.join(sandboxDir, `.pw_result_${runToken}.json`);

  fs.writeFileSync(runnerPath, LOCAL_PYTHON_HARNESS, "utf8");
  fs.writeFileSync(codePath, args.code, "utf8");

  const timeoutMs = Math.max(
    2_000,
    Math.min(120_000, (args.timeoutSec ?? caps.localTimeoutSec) * 1000)
  );
  const env = buildSanitizedEnv(sandboxDir, caps.localAllowNetwork);

  const cleanupTempFiles = () => {
    for (const p of [runnerPath, codePath, resultPath]) {
      try {
        if (fs.existsSync(p)) fs.unlinkSync(p);
      } catch {
        // non-fatal
      }
    }
  };

  return new Promise<LocalPythonExecutionResult>((resolve) => {
    let rawStdout = "";
    let rawStderr = "";
    let timedOut = false;
    let settled = false;

    const child = spawn(
      pyInfo.executable!,
      [runnerPath, sandboxDir, codePath, resultPath],
      {
        cwd: sandboxDir,
        env,
        shell: false,
        windowsHide: true,
        detached: process.platform !== "win32",
      }
    );

    const timer = setTimeout(() => {
      timedOut = true;
      killProcessTree(child);
    }, timeoutMs);

    child.stdout?.on("data", (chunk: Buffer) => {
      if (rawStdout.length < MAX_LOCAL_OUTPUT_CHARS) {
        rawStdout += chunk.toString("utf8").slice(0, MAX_LOCAL_OUTPUT_CHARS - rawStdout.length);
      }
    });
    child.stderr?.on("data", (chunk: Buffer) => {
      if (rawStderr.length < MAX_LOCAL_OUTPUT_CHARS) {
        rawStderr += chunk.toString("utf8").slice(0, MAX_LOCAL_OUTPUT_CHARS - rawStderr.length);
      }
    });

    const finalize = (exitCode: number | null, errMsg?: string) => {
      if (settled) return;
      settled = true;
      clearTimeout(timer);

      let parsed: {
        outcome?: "ok" | "error";
        stdout?: string;
        stderr?: string;
        images?: SandboxImageOutput[];
      } | null = null;
      try {
        if (fs.existsSync(resultPath)) {
          parsed = JSON.parse(fs.readFileSync(resultPath, "utf8"));
        }
      } catch {
        parsed = null;
      }

      cleanupTempFiles();

      const syncedFiles = syncBackSandboxDirChanges({
        scope: args.scope,
        sandboxDir,
        beforeMtimes,
        snapshotLabel: `Before local Python: ${(args.entryFile || "snippet").slice(0, 40)}`,
      });

      const stdout = [parsed?.stdout ?? "", rawStdout].filter(Boolean).join("\n");
      let stderr = [parsed?.stderr ?? "", rawStderr, errMsg ?? ""].filter(Boolean).join("\n");
      if (timedOut) {
        stderr = `${stderr}${stderr ? "\n" : ""}Local Python execution timed out after ${Math.round(timeoutMs / 1000)}s.`;
      }

      const outcome: "ok" | "error" | "timeout" = timedOut
        ? "timeout"
        : !errMsg && exitCode === 0 && (parsed?.outcome ?? "ok") === "ok"
          ? "ok"
          : "error";

      resolve({
        ok: outcome === "ok",
        outcome,
        stdout: stdout.slice(0, MAX_LOCAL_OUTPUT_CHARS),
        stderr: stderr.slice(0, MAX_LOCAL_OUTPUT_CHARS),
        images: Array.isArray(parsed?.images) ? parsed.images : [],
        syncedFiles,
        durationMs: Date.now() - startedAt,
        pythonVersion: pyInfo.version,
        ...(outcome !== "ok"
          ? { error: stderr.slice(0, 400) || `Local Python exited with code ${exitCode}` }
          : {}),
      });
    };

    child.on("error", (err) => finalize(null, err.message));
    child.on("close", (code) => finalize(code));
  });
}
