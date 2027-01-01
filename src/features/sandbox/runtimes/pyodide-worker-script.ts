"use client";

export const PYODIDE_CDN_URLS: readonly string[] = [
  "https://cdn.jsdelivr.net/pyodide/v0.27.5/full/",
  "https://fastly.jsdelivr.net/pyodide/v0.27.5/full/",
];

export const PYODIDE_INIT_PYTHON = `
import os, sys
os.makedirs("/workspace", exist_ok=True)
os.makedirs("/output", exist_ok=True)
if "/workspace" not in sys.path:
    sys.path.insert(0, "/workspace")
__pw_kernel_globals = {"__name__": "__main__"}
`.trim();

export const PYODIDE_RESET_PYTHON = `
import os, shutil, sys
os.makedirs("/workspace", exist_ok=True)
if os.path.isdir("/output"):
    for _fn in os.listdir("/output"):
        _p = os.path.join("/output", _fn)
        try:
            if os.path.isdir(_p):
                shutil.rmtree(_p)
            else:
                os.remove(_p)
        except Exception:
            pass
os.makedirs("/output", exist_ok=True)
if "/workspace" not in sys.path:
    sys.path.insert(0, "/workspace")
__pw_kernel_globals = {"__name__": "__main__"}
`.trim();

/**
 * Pure Python execution harness injected into the Pyodide Web Worker via
 * JSON.stringify (eliminating nested template-literal escape bugs).
 *
 * Features:
 * - Jupyter/REPL-style last expression display (`_` variable + repr output)
 * - Automatic matplotlib Agg backend + `plt.show()` suppression (no stderr noise)
 * - Up to 6 PNG chart captures at 144 DPI
 * - Clean handling of `SystemExit` and non-interactive `input()`
 * - Workspace module import cache invalidation & `/workspace` on `sys.path`
 * - Binary-safe sync-back of `/output/*` and new/modified `/workspace/*` files
 */
export const PYODIDE_EXEC_PYTHON = `
import ast, io, os, sys, json, base64, builtins, importlib, traceback, contextlib

_stdout_buf = io.StringIO()
_stderr_buf = io.StringIO()
_images = []
_outcome = "ok"

os.makedirs("/workspace", exist_ok=True)
os.makedirs("/output", exist_ok=True)
if "/workspace" not in sys.path:
    sys.path.insert(0, "/workspace")
importlib.invalidate_caches()

_plt = None
_orig_plt_show = None
try:
    import matplotlib
    matplotlib.use("Agg")
    import matplotlib.pyplot as _plt
    _plt.close("all")
    _orig_plt_show = _plt.show
    _plt.show = lambda *args, **kwargs: None
except Exception:
    _plt = None

_SKIP_DIRS = {"__pycache__", ".pytest_cache", ".venv", "venv", ".git", "node_modules"}

def _pw_walk_workspace():
    snap = {}
    for _root, _dirs, _fnames in os.walk("/workspace"):
        _dirs[:] = [d for d in _dirs if d not in _SKIP_DIRS and not d.startswith(".")]
        for _fn in _fnames:
            if _fn.startswith(".") or _fn.endswith(".pyc"):
                continue
            _full = os.path.join(_root, _fn)
            _rel = os.path.relpath(_full, "/workspace").replace(chr(92), "/")
            try:
                _st = os.stat(_full)
                snap[_rel] = (_st.st_size, _st.st_mtime_ns)
            except Exception:
                pass
    return snap

_before_snapshot = _pw_walk_workspace()
os.chdir("/workspace")

_orig_input = builtins.input
def _pw_disabled_input(prompt=""):
    if prompt:
        _stdout_buf.write(str(prompt))
    raise EOFError("input() is not available in the non-interactive Sandbox; assign values directly or read from /workspace files.")

builtins.input = _pw_disabled_input
try:
    with contextlib.redirect_stdout(_stdout_buf), contextlib.redirect_stderr(_stderr_buf):
        _parsed = ast.parse(__pw_user_code, filename="<pagewise-python>", mode="exec")
        if _parsed.body and isinstance(_parsed.body[-1], ast.Expr):
            _last_expr = _parsed.body.pop()
            if _parsed.body:
                exec(compile(_parsed, "<pagewise-python>", "exec"), __pw_kernel_globals)
            _expr_mod = ast.Expression(_last_expr.value)
            ast.fix_missing_locations(_expr_mod)
            _val = eval(compile(_expr_mod, "<pagewise-python>", "eval"), __pw_kernel_globals)
            if _val is not None:
                __pw_kernel_globals["_"] = _val
                print(repr(_val))
        else:
            exec(compile(_parsed, "<pagewise-python>", "exec"), __pw_kernel_globals)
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
    builtins.input = _orig_input
    if _plt is not None and _orig_plt_show is not None:
        try:
            _plt.show = _orig_plt_show
        except Exception:
            pass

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

_out_files = []
_seen_rel = set()
if os.path.isdir("/output"):
    for _fname in sorted(os.listdir("/output"))[:6]:
        _fpath = os.path.join("/output", _fname)
        if os.path.isfile(_fpath) and os.path.getsize(_fpath) <= 4 * 1024 * 1024:
            try:
                with open(_fpath, "rb") as _fh:
                    _rel = f"output/{_fname}"
                    _out_files.append({
                        "fileName": _fname,
                        "relativePath": _rel,
                        "base64": base64.b64encode(_fh.read()).decode("ascii"),
                    })
                    _seen_rel.add(_rel)
                os.remove(_fpath)
            except Exception:
                pass

_after_snapshot = _pw_walk_workspace()
for _rel, _meta in sorted(_after_snapshot.items()):
    if len(_out_files) >= 8:
        break
    if _rel in _seen_rel:
        continue
    _prev = _before_snapshot.get(_rel)
    if _prev is None or _prev != _meta:
        _full = os.path.join("/workspace", _rel)
        try:
            if os.path.isfile(_full) and os.path.getsize(_full) <= 4 * 1024 * 1024:
                with open(_full, "rb") as _fh:
                    _out_files.append({
                        "fileName": os.path.basename(_rel),
                        "relativePath": _rel,
                        "base64": base64.b64encode(_fh.read()).decode("ascii"),
                    })
        except Exception:
            pass

json.dumps({
    "outcome": _outcome,
    "stdout": _stdout_buf.getvalue()[:60000],
    "stderr": _stderr_buf.getvalue()[:60000],
    "images": _images,
    "outputFiles": _out_files,
})
`.trim();

const PYODIDE_WORKER_BODY = `
let pyodideInstance = null;
let pyodideLoadingPromise = null;
let activeCdnUrl = null;
let syncedPaths = new Set();
let queue = Promise.resolve();

function postStatus(id, stage, detail) {
  self.postMessage({ id, type: "status", stage, detail: detail || "" });
}

function parsePipMagics(rawCode) {
  const packages = [];
  const keptLines = [];
  for (const line of String(rawCode || "").split(/\\r?\\n/)) {
    const m = line.match(/^\\s*(?:%|!)pip\\s+install\\s+(.+)$/i);
    if (m) {
      const tokens = m[1]
        .replace(/#.*$/, "")
        .split(/\\s+/)
        .map((t) => t.trim())
        .filter((t) => t && !t.startsWith("-"));
      for (const tok of tokens) packages.push(tok);
      keptLines.push("# " + line);
    } else {
      keptLines.push(line);
    }
  }
  return { packages, code: keptLines.join("\\n") };
}

async function loadPyodideFromMirrors(id) {
  let lastErr = null;
  for (const baseUrl of PYODIDE_URLS) {
    try {
      postStatus(id, "loading_runtime", baseUrl);
      if (typeof loadPyodide !== "function") {
        importScripts(baseUrl + "pyodide.js");
      }
      const py = await loadPyodide({ indexURL: baseUrl });
      await py.runPythonAsync(INIT_PY);
      activeCdnUrl = baseUrl;
      pyodideInstance = py;
      return py;
    } catch (err) {
      lastErr = err;
    }
  }
  throw new Error(
    "Failed to load Pyodide WASM runtime from CDN (" +
      PYODIDE_URLS.join(", ") +
      "): " +
      (lastErr && lastErr.message ? lastErr.message : String(lastErr))
  );
}

async function ensurePyodide(id) {
  if (pyodideInstance) return pyodideInstance;
  if (!pyodideLoadingPromise) {
    pyodideLoadingPromise = loadPyodideFromMirrors(id).catch((err) => {
      pyodideLoadingPromise = null;
      pyodideInstance = null;
      throw err;
    });
  }
  return pyodideLoadingPromise;
}

function syncFilesIntoFs(pyodide, files) {
  pyodide.FS.mkdirTree("/workspace");
  pyodide.FS.mkdirTree("/output");
  const nextPaths = new Set();
  for (const f of files || []) {
    const clean = String(f.relativePath || "").replace(/^\\/+/, "");
    if (!clean || clean.includes("..")) continue;
    nextPaths.add(clean);
    const parts = clean.split("/");
    if (parts.length > 1) {
      pyodide.FS.mkdirTree("/workspace/" + parts.slice(0, -1).join("/"));
    }
    const u8 = new Uint8Array(f.bytes);
    pyodide.FS.writeFile("/workspace/" + clean, u8);
  }
  for (const oldPath of syncedPaths) {
    if (!nextPaths.has(oldPath)) {
      try {
        pyodide.FS.unlink("/workspace/" + oldPath);
      } catch {}
    }
  }
  syncedPaths = nextPaths;
}

async function handleRequest(data) {
  const { id, action, code, files, strictOffline } = data || {};
  const startedAt = Date.now();
  try {
    if (action === "reset") {
      if (pyodideInstance) {
        await pyodideInstance.runPythonAsync(RESET_PY);
      }
      syncedPaths = new Set();
      self.postMessage({
        id,
        type: "result",
        result: {
          outcome: "ok",
          stdout: "Python kernel reset.",
          stderr: "",
          images: [],
          outputFiles: [],
          durationMs: Date.now() - startedAt,
        },
      });
      return;
    }

    if (strictOffline && !pyodideInstance) {
      self.postMessage({
        id,
        type: "result",
        result: {
          outcome: "error",
          stdout: "",
          stderr:
            "Strict Offline Mode is active and Pyodide WASM runtime has not been loaded yet. Turn off Strict Offline once to initialize Python, or switch to Local Python Runtime in Settings.",
          images: [],
          outputFiles: [],
          durationMs: Date.now() - startedAt,
        },
      });
      return;
    }

    const pyodide = await ensurePyodide(id);
    syncFilesIntoFs(pyodide, files);

    const { packages: pipPackages, code: cleanCode } = parsePipMagics(code);
    let pipNotice = "";

    if (!strictOffline) {
      try {
        postStatus(id, "loading_packages", "imports");
        await pyodide.loadPackagesFromImports(cleanCode);
      } catch {
        // Allow Python to report clean ImportError if package unavailable
      }
      if (pipPackages.length > 0) {
        try {
          postStatus(id, "loading_packages", pipPackages.join(", "));
          await pyodide.loadPackage("micropip");
          const micropip = pyodide.pyimport("micropip");
          await micropip.install(pipPackages);
          pipNotice = "Installed via micropip: " + pipPackages.join(", ") + "\\n";
        } catch (pipErr) {
          self.postMessage({
            id,
            type: "result",
            result: {
              outcome: "error",
              stdout: "",
              stderr:
                "micropip install failed for [" +
                pipPackages.join(", ") +
                "]: " +
                (pipErr && pipErr.message ? pipErr.message : String(pipErr)),
              images: [],
              outputFiles: [],
              durationMs: Date.now() - startedAt,
            },
          });
          return;
        }
      }
    } else if (pipPackages.length > 0) {
      pipNotice = "[Strict Offline] Skipped %pip install: " + pipPackages.join(", ") + "\\n";
    }

    postStatus(id, "executing", activeCdnUrl || "");
    pyodide.globals.set("__pw_user_code", cleanCode);
    const jsonResult = await pyodide.runPythonAsync(EXEC_PY);
    const parsed = JSON.parse(jsonResult);
    self.postMessage({
      id,
      type: "result",
      result: {
        ...parsed,
        stdout: pipNotice + (parsed.stdout || ""),
        durationMs: Date.now() - startedAt,
      },
    });
  } catch (err) {
    self.postMessage({
      id,
      type: "result",
      result: {
        outcome: "error",
        stdout: "",
        stderr: err && err.message ? String(err.message) : String(err),
        images: [],
        outputFiles: [],
        durationMs: Date.now() - startedAt,
      },
    });
  }
}

self.onmessage = (event) => {
  queue = queue.then(() => handleRequest(event.data)).catch(() => {});
};
`.trim();

/**
 * Builds the Blob Web Worker script for the stateful Pyodide WASM kernel.
 * All Python code and URL arrays are serialized via `JSON.stringify` to
 * guarantee zero string-escaping corruption.
 */
export function buildPyodideWorkerScript(
  cdnUrls: readonly string[] = PYODIDE_CDN_URLS
): string {
  return [
    `const PYODIDE_URLS = ${JSON.stringify(cdnUrls)};`,
    `const INIT_PY = ${JSON.stringify(PYODIDE_INIT_PYTHON)};`,
    `const RESET_PY = ${JSON.stringify(PYODIDE_RESET_PYTHON)};`,
    `const EXEC_PY = ${JSON.stringify(PYODIDE_EXEC_PYTHON)};`,
    "",
    PYODIDE_WORKER_BODY,
  ].join("\n");
}
