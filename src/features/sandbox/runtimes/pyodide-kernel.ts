"use client";

import { buildPyodideWorkerScript } from "./pyodide-worker-script";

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

export type PyodideKernelStage =
  | "idle"
  | "loading_runtime"
  | "loading_packages"
  | "executing"
  | "ready"
  | "error";

export interface PyodideKernelResult {
  outcome: "ok" | "error" | "timeout";
  stdout: string;
  stderr: string;
  images: Array<{ name: string; dataUrl: string }>;
  outputFiles: PyodideKernelOutputFile[];
  durationMs: number;
}

const DEFAULT_EXEC_TIMEOUT_MS = 30_000;
const DEFAULT_BOOTSTRAP_TIMEOUT_MS = 90_000;
const MAX_BRIDGE_FILE_BYTES = 5 * 1024 * 1024;

let sharedWorker: Worker | null = null;
let sharedWorkerUrl: string | null = null;
let activeKernelSessionId: string | null = null;
let reqCounter = 0;
const pending = new Set<() => void>();

function terminateWorker(): void {
  for (const cancel of pending) cancel();
  pending.clear();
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

/**
 * Resets the Python kernel namespace.
 * - Soft reset (default): clears user globals & `/output` instantaneously
 *   while keeping the loaded Pyodide WASM runtime warm in memory.
 * - Hard reset (`{ hard: true }`): terminates and recreates the Web Worker.
 */
export function resetPythonKernel(opts?: { hard?: boolean }): void {
  if (opts?.hard || !sharedWorker || pending.size) {
    terminateWorker();
    return;
  }
  try {
    const id = ++reqCounter;
    sharedWorker.postMessage({ id, action: "reset" });
  } catch {
    terminateWorker();
  }
}

function getOrCreateWorker(sessionId?: string): Worker {
  if (activeKernelSessionId !== (sessionId ?? null)) {
    terminateWorker();
  }
  if (!sharedWorker) {
    const script = buildPyodideWorkerScript();
    const blob = new Blob([script], { type: "application/javascript" });
    sharedWorkerUrl = URL.createObjectURL(blob);
    sharedWorker = new Worker(sharedWorkerUrl);
    activeKernelSessionId = sessionId ?? null;
  }
  return sharedWorker;
}

async function fetchWorkspaceBytes(
  files: PyodideKernelFileInput[],
  inMemoryTextFiles?: Record<string, string>
): Promise<Array<{ relativePath: string; bytes: ArrayBuffer }>> {
  const loaded: Array<{ relativePath: string; bytes: ArrayBuffer }> = [];
  const seen = new Set<string>();
  const encoder = new TextEncoder();

  for (const f of files.slice(0, 24)) {
    if (f.size > MAX_BRIDGE_FILE_BYTES) continue;
    seen.add(f.relativePath);
    if (
      inMemoryTextFiles &&
      Object.prototype.hasOwnProperty.call(inMemoryTextFiles, f.relativePath)
    ) {
      const encoded = encoder.encode(inMemoryTextFiles[f.relativePath]);
      if (encoded.byteLength <= MAX_BRIDGE_FILE_BYTES) {
        loaded.push({
          relativePath: f.relativePath,
          bytes: encoded.buffer.slice(
            encoded.byteOffset,
            encoded.byteOffset + encoded.byteLength
          ),
        });
        continue;
      }
    }
    try {
      if (!/^\/api\/chat\/workspace-files\/[\w-]+$/.test(f.url)) continue;
      const res = await fetch(f.url, { cache: "no-store", redirect: "error" });
      if (!res.ok) continue;
      const buf = await res.arrayBuffer();
      if (buf.byteLength <= MAX_BRIDGE_FILE_BYTES) {
        loaded.push({ relativePath: f.relativePath, bytes: buf });
      }
    } catch {
      // ignore unreachable file
    }
  }

  // Also mount any freshly edited in-memory text files not yet in `files`
  if (inMemoryTextFiles) {
    for (const [relPath, text] of Object.entries(inMemoryTextFiles)) {
      if (seen.has(relPath) || loaded.length >= 24) continue;
      const encoded = encoder.encode(text);
      if (encoded.byteLength <= MAX_BRIDGE_FILE_BYTES) {
        loaded.push({
          relativePath: relPath,
          bytes: encoded.buffer.slice(
            encoded.byteOffset,
            encoded.byteOffset + encoded.byteLength
          ),
        });
      }
    }
  }

  return loaded;
}

export async function runStatefulPythonKernel(args: {
  sessionId?: string;
  code: string;
  workspaceFiles?: PyodideKernelFileInput[];
  inMemoryTextFiles?: Record<string, string>;
  strictOffline?: boolean;
  timeoutMs?: number;
  bootstrapTimeoutMs?: number;
  onStatus?: (stage: PyodideKernelStage, detail?: string) => void;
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

  const bridgedFiles =
    args.workspaceFiles?.length ||
    (args.inMemoryTextFiles && Object.keys(args.inMemoryTextFiles).length > 0)
      ? await fetchWorkspaceBytes(args.workspaceFiles ?? [], args.inMemoryTextFiles)
      : [];

  const worker = getOrCreateWorker(args.sessionId);
  const id = ++reqCounter;
  const execTimeoutMs = Math.max(
    3_000,
    Math.min(120_000, args.timeoutMs ?? DEFAULT_EXEC_TIMEOUT_MS)
  );
  const bootstrapTimeoutMs = Math.max(
    execTimeoutMs,
    Math.min(150_000, args.bootstrapTimeoutMs ?? DEFAULT_BOOTSTRAP_TIMEOUT_MS)
  );

  return new Promise<PyodideKernelResult>((resolve) => {
    let settled = false;
    let currentStage: PyodideKernelStage = "loading_runtime";
    let activeTimer: ReturnType<typeof setTimeout> | null = null;

    const armTimer = (ms: number, reason: string) => {
      if (activeTimer) clearTimeout(activeTimer);
      activeTimer = setTimeout(() => {
        if (settled) return;
        settled = true;
        cleanup();
        terminateWorker();
        args.onStatus?.("error", reason);
        resolve({
          outcome: "timeout",
          stdout: "",
          stderr: `${reason} (timed out after ${Math.round(ms / 1000)}s; kernel was reset).`,
          images: [],
          outputFiles: [],
          durationMs: ms,
        });
      }, ms);
    };

    const cleanup = () => {
      pending.delete(cancel);
      if (activeTimer) {
        clearTimeout(activeTimer);
        activeTimer = null;
      }
      worker.removeEventListener("message", onMessage);
      worker.removeEventListener("error", onError);
    };

    const onMessage = (
      ev: MessageEvent<{
        id?: number;
        type?: "status" | "result";
        stage?: PyodideKernelStage;
        detail?: string;
        result?: PyodideKernelResult;
      }>
    ) => {
      if (ev.data?.id !== id || settled) return;

      if (ev.data.type === "status" && ev.data.stage) {
        currentStage = ev.data.stage;
        args.onStatus?.(currentStage, ev.data.detail);
        if (currentStage === "executing") {
          armTimer(execTimeoutMs, "Python code execution timed out");
        } else {
          armTimer(bootstrapTimeoutMs, "Pyodide runtime or package download timed out");
        }
        return;
      }

      if (ev.data.type === "result" || ev.data.result) {
        settled = true;
        cleanup();
        const result = ev.data.result ?? {
          outcome: "error" as const,
          stdout: "",
          stderr: "Empty response from Python kernel.",
          images: [],
          outputFiles: [],
          durationMs: 0,
        };
        args.onStatus?.(result.outcome === "ok" ? "ready" : "error");
        resolve(result);
      }
    };

    const onError = (err: ErrorEvent) => {
      if (settled) return;
      settled = true;
      cleanup();
      terminateWorker();
      const message = err.message || "Pyodide Worker crashed.";
      args.onStatus?.("error", message);
      resolve({
        outcome: "error",
        stdout: "",
        stderr: message,
        images: [],
        outputFiles: [],
        durationMs: 0,
      });
    };

    const cancel = () => {
      if (settled) return;
      settled = true;
      cleanup();
      args.onStatus?.("idle");
      resolve({
        outcome: "error", stdout: "", stderr: "Execution interrupted.",
        images: [], outputFiles: [], durationMs: 0,
      });
    };
    pending.add(cancel);
    armTimer(bootstrapTimeoutMs, "Pyodide runtime initialization timed out");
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
