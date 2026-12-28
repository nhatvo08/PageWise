"use client";

export interface PyodideKernelFileInput {
  relativePath: string;
  url: string;
  size: number;
}

export interface PyodideKernelOutputFile {
  fileName: string;
  relativePath: string;
  base64: string;
}

export interface PyodideKernelResult {
  outcome: "ok" | "error" | "timeout";
  stdout: string;
  stderr: string;
  images: Array<{ name: string; dataUrl: string }>;
  outputFiles: PyodideKernelOutputFile[];
  durationMs: number;
}

const PYODIDE_INDEX_URL = "https://cdn.jsdelivr.net/pyodide/v0.27.5/full/";
const DEFAULT_TIMEOUT_MS = 25_000;
const MAX_BRIDGE_FILE_BYTES = 5 * 1024 * 1024;

const STATEFUL_WORKER_SCRIPT = `
let pyodideReady = null;
let loadedOnce = false;

async function ensurePyodide() {
  if (!pyodideReady) {
    importScripts("${PYODIDE_INDEX_URL}pyodide.js");
    pyodideReady = loadPyodide({ indexURL: "${PYODIDE_INDEX_URL}" });
  }
  const py = await pyodideReady;
  if (!loadedOnce) {
    loadedOnce = true;
    await py.runPythonAsync(\`
import os
os.makedirs("/workspace", exist_ok=True)
os.makedirs("/output", exist_ok=True)
__pw_kernel_globals = {"__name__": "__main__"}
\`);
  }
  return py;
}

self.onmessage = async (event) => {
  const { id, action, code, files, strictOffline } = event.data || {};
  const startedAt = Date.now();
  try {
    if (action === "reset") {
      if (pyodideReady) {
        const py = await pyodideReady;
        await py.runPythonAsync('__pw_kernel_globals = {"__name__": "__main__"}');
      }
      self.postMessage({ id, ok: true, result: { outcome: "ok", stdout: "Kernel reset.", stderr: "", images: [], outputFiles: [], durationMs: Date.now() - startedAt } });
      return;
    }

    if (strictOffline && !pyodideReady) {
      self.postMessage({
        id,
        ok: true,
        result: {
          outcome: "error",
          stdout: "",
          stderr: "Strict Offline Mode is active and Pyodide WASM runtime has not been loaded yet. Turn off Strict Offline to initialize Python.",
          images: [],
          outputFiles: [],
          durationMs: Date.now() - startedAt,
        },
      });
      return;
    }

    const pyodide = await ensurePyodide();
    pyodide.FS.mkdirTree("/workspace");
    pyodide.FS.mkdirTree("/output");

    const beforeHashes = {};
    for (const f of files || []) {
      const clean = String(f.relativePath || "").replace(/^\\/+/, "");
      if (!clean || clean.includes("..")) continue;
      const parts = clean.split("/");
      if (parts.length > 1) {
        pyodide.FS.mkdirTree("/workspace/" + parts.slice(0, -1).join("/"));
      }
      const u8 = new Uint8Array(f.bytes);
      pyodide.FS.writeFile("/workspace/" + clean, u8);
      beforeHashes[clean] = u8.byteLength;
    }

    if (!strictOffline) {
      try {
        await pyodide.loadPackagesFromImports(code);
      } catch {
        // Let Python raise ImportError cleanly if package unavailable
      }
    }

    pyodide.globals.set("__pw_user_code", code);
    pyodide.globals.set("__pw_before_sizes", JSON.stringify(beforeHashes));

    const jsonResult = await pyodide.runPythonAsync(\`
import io, os, sys, json, base64, traceback, contextlib

_stdout_buf = io.StringIO()
_stderr_buf = io.StringIO()
_images = []
_outcome = "ok"
_before_sizes = json.loads(__pw_before_sizes)

try:
    import matplotlib
    matplotlib.use("Agg")
    import matplotlib.pyplot as _plt
    _plt.close("all")
except Exception:
    _plt = None

_before_snapshot = {}
for _root, _dirs, _fnames in os.walk("/workspace"):
    for _fn in _fnames:
        _full = os.path.join(_root, _fn)
        _rel = os.path.relpath(_full, "/workspace").replace("\\\\", "/")
        try:
            _st = os.stat(_full)
            _before_snapshot[_rel] = (_st.st_size, _st.st_mtime_ns)
        except Exception:
            pass

os.chdir("/workspace")
try:
    with contextlib.redirect_stdout(_stdout_buf), contextlib.redirect_stderr(_stderr_buf):
        exec(compile(__pw_user_code, "<pagewise-python>", "exec"), __pw_kernel_globals)
except Exception:
    _outcome = "error"
    traceback.print_exc(file=_stderr_buf)

if _plt is not None:
    try:
        for _idx, _fig_num in enumerate(_plt.get_fignums()[:4], start=1):
            _fig = _plt.figure(_fig_num)
            _bio = io.BytesIO()
            _fig.savefig(_bio, format="png", dpi=144, bbox_inches="tight")
            _images.append({
                "name": f"chart_{_idx}.png",
                "dataUrl": "data:image/png;base64," + base64.b64encode(_bio.getvalue()).decode("ascii")
            })
        _plt.close("all")
    except Exception:
        pass

_out_files = []
if os.path.isdir("/output"):
    for _fname in sorted(os.listdir("/output"))[:6]:
        _fpath = os.path.join("/output", _fname)
        if os.path.isfile(_fpath) and os.path.getsize(_fpath) <= 4 * 1024 * 1024:
            with open(_fpath, "rb") as _fh:
                _out_files.append({
                    "fileName": _fname,
                    "relativePath": f"output/{_fname}",
                    "base64": base64.b64encode(_fh.read()).decode("ascii")
                })
            try:
                os.remove(_fpath)
            except Exception:
                pass

for _root, _dirs, _fnames in os.walk("/workspace"):
    for _fn in _fnames:
        if len(_out_files) >= 8:
            break
        _full = os.path.join(_root, _fn)
        _rel = os.path.relpath(_full, "/workspace").replace("\\\\", "/")
        try:
            _st = os.stat(_full)
            _prev = _before_snapshot.get(_rel)
            if (_prev is None or _prev != (_st.st_size, _st.st_mtime_ns)) and _st.st_size <= 4 * 1024 * 1024:
                with open(_full, "rb") as _fh:
                    _out_files.append({
                        "fileName": _fn,
                        "relativePath": _rel,
                        "base64": base64.b64encode(_fh.read()).decode("ascii")
                    })
        except Exception:
            pass

json.dumps({
    "outcome": _outcome,
    "stdout": _stdout_buf.getvalue()[:60000],
    "stderr": _stderr_buf.getvalue()[:60000],
    "images": _images,
    "outputFiles": _out_files
})
\`);
    const parsed = JSON.parse(jsonResult);
    self.postMessage({
      id,
      ok: true,
      result: { ...parsed, durationMs: Date.now() - startedAt },
    });
  } catch (err) {
    self.postMessage({
      id,
      ok: true,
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
};
`;

let sharedWorker: Worker | null = null;
let sharedWorkerUrl: string | null = null;
let activeKernelSessionId: string | null = null;
let reqCounter = 0;

export function resetPythonKernel(): void {
  if (sharedWorker) {
    sharedWorker.terminate();
    sharedWorker = null;
  }
  if (sharedWorkerUrl) {
    URL.revokeObjectURL(sharedWorkerUrl);
    sharedWorkerUrl = null;
  }
  activeKernelSessionId = null;
}

function getOrCreateWorker(sessionId?: string): Worker {
  if (sessionId && activeKernelSessionId && activeKernelSessionId !== sessionId) {
    resetPythonKernel();
  }
  if (!sharedWorker) {
    const blob = new Blob([STATEFUL_WORKER_SCRIPT], { type: "application/javascript" });
    sharedWorkerUrl = URL.createObjectURL(blob);
    sharedWorker = new Worker(sharedWorkerUrl);
    activeKernelSessionId = sessionId ?? null;
  }
  return sharedWorker;
}

async function fetchWorkspaceBytes(
  files: PyodideKernelFileInput[]
): Promise<Array<{ relativePath: string; bytes: ArrayBuffer }>> {
  const loaded: Array<{ relativePath: string; bytes: ArrayBuffer }> = [];
  for (const f of files.slice(0, 16)) {
    if (f.size > MAX_BRIDGE_FILE_BYTES) continue;
    try {
      const res = await fetch(f.url);
      if (!res.ok) continue;
      const buf = await res.arrayBuffer();
      if (buf.byteLength <= MAX_BRIDGE_FILE_BYTES) {
        loaded.push({ relativePath: f.relativePath, bytes: buf });
      }
    } catch {
      // ignore unreachable file
    }
  }
  return loaded;
}

export async function runStatefulPythonKernel(args: {
  sessionId?: string;
  code: string;
  workspaceFiles?: PyodideKernelFileInput[];
  strictOffline?: boolean;
  timeoutMs?: number;
}): Promise<PyodideKernelResult> {
  if (typeof window === "undefined" || typeof Worker === "undefined") {
    return {
      outcome: "error",
      stdout: "",
      stderr: "Pyodide Web Worker is only available in a browser environment.",
      images: [],
      outputFiles: [],
      durationMs: 0,
    };
  }

  const bridgedFiles = args.workspaceFiles?.length
    ? await fetchWorkspaceBytes(args.workspaceFiles)
    : [];
  const worker = getOrCreateWorker(args.sessionId);
  const id = ++reqCounter;
  const timeoutMs = Math.max(3_000, Math.min(90_000, args.timeoutMs ?? DEFAULT_TIMEOUT_MS));

  return new Promise<PyodideKernelResult>((resolve) => {
    let settled = false;
    const timer = setTimeout(() => {
      if (settled) return;
      settled = true;
      resetPythonKernel();
      resolve({
        outcome: "timeout",
        stdout: "",
        stderr: `Python execution timed out after ${Math.round(timeoutMs / 1000)}s and the kernel was reset.`,
        images: [],
        outputFiles: [],
        durationMs: timeoutMs,
      });
    }, timeoutMs);

    const onMessage = (ev: MessageEvent<{ id: number; result?: PyodideKernelResult }>) => {
      if (ev.data?.id !== id || settled) return;
      settled = true;
      clearTimeout(timer);
      worker.removeEventListener("message", onMessage);
      worker.removeEventListener("error", onError);
      resolve(
        ev.data.result ?? {
          outcome: "error",
          stdout: "",
          stderr: "Empty response from Python kernel.",
          images: [],
          outputFiles: [],
          durationMs: 0,
        }
      );
    };

    const onError = (err: ErrorEvent) => {
      if (settled) return;
      settled = true;
      clearTimeout(timer);
      worker.removeEventListener("message", onMessage);
      worker.removeEventListener("error", onError);
      resetPythonKernel();
      resolve({
        outcome: "error",
        stdout: "",
        stderr: err.message || "Pyodide Worker crashed.",
        images: [],
        outputFiles: [],
        durationMs: 0,
      });
    };

    worker.addEventListener("message", onMessage);
    worker.addEventListener("error", onError);
    worker.postMessage({
      id,
      action: "exec",
      code: args.code,
      files: bridgedFiles,
      strictOffline: Boolean(args.strictOffline),
    });
  });
}
