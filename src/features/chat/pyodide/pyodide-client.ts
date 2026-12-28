"use client";

import {
  runStatefulPythonKernel,
  type PyodideKernelFileInput,
  type PyodideKernelOutputFile,
  type PyodideKernelStage,
} from "@/features/sandbox";

export type PyodideFileInput = PyodideKernelFileInput;
export type PyodideStage = PyodideKernelStage;

export interface PyodideExecutionResult {
  outcome: "ok" | "error";
  stdout: string;
  stderr: string;
  images: Array<{ name: string; dataUrl: string }>;
  outputFiles: PyodideKernelOutputFile[];
  durationMs: number;
}

/**
 * Delegates chat inline Python execution to the unified stateful Pyodide WASM
 * kernel in `@/features/sandbox` so inline blocks and the Sandbox Workbench
 * share one consistent runtime and filesystem bridge.
 */
export async function runPyodidePython(args: {
  sessionId?: string;
  code: string;
  workspaceFiles?: PyodideFileInput[];
  strictOffline?: boolean;
  timeoutMs?: number;
  bootstrapTimeoutMs?: number;
  onStatus?: (stage: PyodideStage, detail?: string) => void;
}): Promise<PyodideExecutionResult> {
  const res = await runStatefulPythonKernel({
    sessionId: args.sessionId,
    code: args.code,
    workspaceFiles: args.workspaceFiles,
    strictOffline: args.strictOffline,
    timeoutMs: args.timeoutMs,
    bootstrapTimeoutMs: args.bootstrapTimeoutMs,
    onStatus: args.onStatus,
  });
  return {
    outcome: res.outcome === "ok" ? "ok" : "error",
    stdout: res.stdout,
    stderr: res.stderr,
    images: res.images,
    outputFiles: res.outputFiles,
    durationMs: res.durationMs,
  };
}
