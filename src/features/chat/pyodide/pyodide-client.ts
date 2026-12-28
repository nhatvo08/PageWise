"use client";

export interface PyodideFileInput {
  relativePath: string;
  url: string;
  size: number;
}

export interface PyodideExecutionResult {
  outcome: "ok" | "error";
  stdout: string;
  stderr: string;
  images: Array<{ name: string; dataUrl: string }>;
  outputFiles: Array<{ fileName: string; base64: string }>;
}

const PYODIDE_INDEX_URL = "https://cdn.jsdelivr.net/pyodide/v0.27.5/full/";
const DEFAULT_TIMEOUT_MS = 15_000;
const MAX_BRIDGE_FILE_BYTES = 5 * 1024 * 1024;

const WORKER_SCRIPT = `
let pyodideReady = null;
async function ensurePyodide() {
  if (!pyodideReady) {
    importScripts("${PYODIDE_INDEX_URL}pyodide.js");
    pyodideReady = loadPyodide({ indexURL: "${PYODIDE_INDEX_URL}" });
  }
  return pyodideReady;
}

self.onmessage = async (event) => {
  const { id, code, files } = event.data || {};
  try {
    const pyodide = await ensurePyodide();
    pyodide.FS.mkdirTree("/workspace");
    pyodide.FS.mkdirTree("/output");
    for (const f of files || []) {
      const clean = String(f.relativePath || "").replace(/^\\/+/, "");
      if (!clean || clean.includes("..")) continue;
      const parts = clean.split("/");
      if (parts.length > 1) {
        pyodide.FS.mkdirTree("/workspace/" + parts.slice(0, -1).join("/"));
      }
      pyodide.FS.writeFile("/workspace/" + clean, new Uint8Array(f.bytes));
    }

    try {
      await pyodide.loadPackagesFromImports(code);
    } catch {
      // Optional package autoload failed; let Python raise ImportError cleanly
    }

    pyodide.globals.set("__pw_user_code", code);
    const jsonResult = await pyodide.runPythonAsync(\`
import io, os, sys, json, base64, traceback, contextlib

_stdout_buf = io.StringIO()
_stderr_buf = io.StringIO()
_images = []
_outcome = "ok"

try:
    import matplotlib
    matplotlib.use("Agg")
    import matplotlib.pyplot as _plt
    _plt.close("all")
except Exception:
    _plt = None

try:
    with contextlib.redirect_stdout(_stdout_buf), contextlib.redirect_stderr(_stderr_buf):
        exec(compile(__pw_user_code, "<pagewise-python>", "exec"), {"__name__": "__main__"})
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
    for _fname in sorted(os.listdir("/output"))[:5]:
        _fpath = os.path.join("/output", _fname)
        if os.path.isfile(_fpath) and os.path.getsize(_fpath) <= 4 * 1024 * 1024:
            with open(_fpath, "rb") as _fh:
                _out_files.append({
                    "fileName": _fname,
                    "base64": base64.b64encode(_fh.read()).decode("ascii")
                })
            try:
                os.remove(_fpath)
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
    self.postMessage({ id, ok: true, result: parsed });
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
      },
    });
  }
};
`;

let sharedWorker: Worker | null = null;
let workerUrl: string | null = null;
let reqCounter = 0;

function resetWorker(): void {
  if (sharedWorker) {
    sharedWorker.terminate();
    sharedWorker = null;
  }
  if (workerUrl) {
    URL.revokeObjectURL(workerUrl);
    workerUrl = null;
  }
}

function getWorker(): Worker {
  if (!sharedWorker) {
    const blob = new Blob([WORKER_SCRIPT], { type: "application/javascript" });
    workerUrl = URL.createObjectURL(blob);
    sharedWorker = new Worker(workerUrl);
  }
  return sharedWorker;
}

async function fetchWorkspaceFileBytes(
  files: PyodideFileInput[]
): Promise<Array<{ relativePath: string; bytes: ArrayBuffer }>> {
  const loaded: Array<{ relativePath: string; bytes: ArrayBuffer }> = [];
  for (const f of files.slice(0, 12)) {
    if (f.size > MAX_BRIDGE_FILE_BYTES) continue;
    try {
      const res = await fetch(f.url);
      if (!res.ok) continue;
      const buf = await res.arrayBuffer();
      if (buf.byteLength <= MAX_BRIDGE_FILE_BYTES) {
        loaded.push({ relativePath: f.relativePath, bytes: buf });
      }
    } catch {
      // Skip inaccessible files safely
    }
  }
  return loaded;
}

export async function runPyodidePython(args: {
  code: string;
  workspaceFiles?: PyodideFileInput[];
  timeoutMs?: number;
}): Promise<PyodideExecutionResult> {
  if (typeof window === "undefined" || typeof Worker === "undefined") {
    return {
      outcome: "error",
      stdout: "",
      stderr: "Pyodide Web Worker is only available in a browser environment.",
      images: [],
      outputFiles: [],
    };
  }

  const bridgedFiles = args.workspaceFiles?.length
    ? await fetchWorkspaceFileBytes(args.workspaceFiles)
    : [];
  const worker = getWorker();
  const id = ++reqCounter;
  const timeoutMs = Math.max(3_000, Math.min(60_000, args.timeoutMs ?? DEFAULT_TIMEOUT_MS));

  return new Promise<PyodideExecutionResult>((resolve) => {
    let settled = false;
    const timer = setTimeout(() => {
      if (settled) return;
      settled = true;
      resetWorker();
      resolve({
        outcome: "error",
        stdout: "",
        stderr: `Python execution timed out after ${Math.round(timeoutMs / 1000)}s and the sandbox worker was reset.`,
        images: [],
        outputFiles: [],
      });
    }, timeoutMs);

    const onMessage = (ev: MessageEvent<{ id: number; result?: PyodideExecutionResult }>) => {
      if (ev.data?.id !== id || settled) return;
      settled = true;
      clearTimeout(timer);
      worker.removeEventListener("message", onMessage);
      worker.removeEventListener("error", onError);
      resolve(
        ev.data.result ?? {
          outcome: "error",
          stdout: "",
          stderr: "Empty response from Pyodide sandbox.",
          images: [],
          outputFiles: [],
        }
      );
    };

    const onError = (err: ErrorEvent) => {
      if (settled) return;
      settled = true;
      clearTimeout(timer);
      worker.removeEventListener("message", onMessage);
      worker.removeEventListener("error", onError);
      resetWorker();
      resolve({
        outcome: "error",
        stdout: "",
        stderr: err.message || "Pyodide Worker crashed.",
        images: [],
        outputFiles: [],
      });
    };

    worker.addEventListener("message", onMessage);
    worker.addEventListener("error", onError);
    worker.postMessage({ id, code: args.code, files: bridgedFiles });
  });
}
