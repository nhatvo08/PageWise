"use client";

import {
  runStatefulPythonKernel,
  type PyodideKernelFileInput,
  type PyodideKernelOutputFile,
} from "@/features/sandbox";

export type PyodideFileInput = PyodideKernelFileInput;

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
  code: string;
  workspaceFiles?: PyodideFileInput[];
  timeoutMs?: number;
}): Promise<PyodideExecutionResult> {
  const res = await runStatefulPythonKernel({
    code: args.code,
    workspaceFiles: args.workspaceFiles,
    timeoutMs: args.timeoutMs,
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
