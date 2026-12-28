import {
  listSandboxRunsApi,
  recordSandboxRunApi,
  writeSandboxFileApi,
} from "../api";
import type {
  SandboxFileEntry,
  SandboxImageOutput,
  SandboxRunRecord,
  SandboxSqlTableResult,
} from "../schemas";
import { runBrowserJsWorker } from "../runtimes/js-worker-runner";
import { runStatefulPythonKernel } from "../runtimes/pyodide-kernel";
import { dispatchSandboxChanged } from "../runtimes/sandbox-events";

export function detectRuntimeForPath(filePath: string): "python" | "js" | "sql" | "web" {
  const ext = filePath.split(".").pop()?.toLowerCase() ?? "";
  if (ext === "py") return "python";
  if (["js", "mjs", "cjs", "ts", "mts"].includes(ext)) return "js";
  if (ext === "sql") return "sql";
  if (["html", "htm", "tsx", "jsx", "svg"].includes(ext)) return "web";
  return "js";
}

export function decodeBase64ToText(base64: string): string {
  try {
    const bin = atob(base64);
    const bytes = new Uint8Array(bin.length);
    for (let i = 0; i < bin.length; i++) bytes[i] = bin.charCodeAt(i);
    return new TextDecoder("utf-8", { fatal: false }).decode(bytes);
  } catch {
    return "";
  }
}

export interface SnippetExecutionOutcome {
  outcome: "ok" | "error" | "timeout";
  stdout: string;
  stderr: string;
  images: SandboxImageOutput[];
  tables: SandboxSqlTableResult[];
  durationMs: number;
}

export async function runPythonWorkspaceSnippet(args: {
  sessionId: string;
  projectId?: string | null;
  code: string;
  entryFile?: string;
  files: SandboxFileEntry[];
  strictOffline: boolean;
  onLog: (level: "stdout" | "stderr", text: string, runtime: string) => void;
  onError: (msg: string) => void;
  onImages: (images: SandboxImageOutput[]) => void;
  onRunsUpdated: (runs: SandboxRunRecord[]) => void;
}): Promise<SnippetExecutionOutcome> {
  const pyRes = await runStatefulPythonKernel({
    sessionId: args.sessionId,
    code: args.code,
    workspaceFiles: args.files.map((f) => ({
      relativePath: f.relativePath,
      url: f.url,
      size: f.size,
    })),
    strictOffline: args.strictOffline,
  });

  if (pyRes.stdout) args.onLog("stdout", pyRes.stdout, "pyodide");
  if (pyRes.stderr) {
    args.onLog("stderr", pyRes.stderr, "pyodide");
    args.onError(pyRes.stderr);
  }
  if (pyRes.images.length > 0) {
    args.onImages(pyRes.images);
  }

  for (const out of pyRes.outputFiles) {
    const text = decodeBase64ToText(out.base64);
    if (text) {
      await writeSandboxFileApi({
        sessionId: args.sessionId,
        projectId: args.projectId,
        path: out.relativePath || `output/${out.fileName}`,
        content: text,
      }).catch(() => {});
    }
  }

  await recordSandboxRunApi({
    sessionId: args.sessionId,
    runtime: "pyodide",
    trigger: "user",
    entryFile: args.entryFile ?? "",
    code: args.code,
    outcome: pyRes.outcome,
    stdout: pyRes.stdout,
    stderr: pyRes.stderr,
    durationMs: pyRes.durationMs,
    artifacts: {
      images: pyRes.images,
      outputFiles: pyRes.outputFiles.map((f) => ({
        fileName: f.fileName,
        relativePath: f.relativePath,
      })),
    },
  }).catch(() => {});

  if (pyRes.outputFiles.length > 0) {
    dispatchSandboxChanged({ sessionId: args.sessionId, reason: "pyodide-output" });
  } else {
    await listSandboxRunsApi(args.sessionId)
      .then((r) => args.onRunsUpdated(r.runs))
      .catch(() => {});
  }

  return {
    outcome: pyRes.outcome,
    stdout: pyRes.stdout,
    stderr: pyRes.stderr,
    images: pyRes.images,
    tables: [],
    durationMs: pyRes.durationMs,
  };
}

export async function runJsWorkspaceSnippet(args: {
  sessionId: string;
  projectId?: string | null;
  code: string;
  entryFile?: string;
  fileContents: Record<string, string>;
  onLog: (level: "stdout" | "stderr", text: string, runtime: string) => void;
  onError: (msg: string) => void;
  onRunsUpdated: (runs: SandboxRunRecord[]) => void;
}): Promise<SnippetExecutionOutcome> {
  const jsRes = await runBrowserJsWorker({
    code: args.code,
    entryPath: args.entryFile ?? "main.ts",
    workspaceTextFiles: args.fileContents,
  });

  if (jsRes.stdout) args.onLog("stdout", jsRes.stdout, "browser_js");
  if (jsRes.stderr) {
    args.onLog("stderr", jsRes.stderr, "browser_js");
    args.onError(jsRes.stderr);
  }

  for (const wf of jsRes.writtenFiles) {
    await writeSandboxFileApi({
      sessionId: args.sessionId,
      projectId: args.projectId,
      path: wf.relativePath,
      content: wf.content,
    }).catch(() => {});
  }

  await recordSandboxRunApi({
    sessionId: args.sessionId,
    runtime: "browser_js",
    trigger: "user",
    entryFile: args.entryFile ?? "",
    code: args.code,
    outcome: jsRes.outcome,
    stdout: jsRes.stdout,
    stderr: jsRes.stderr,
    durationMs: jsRes.durationMs,
    artifacts: {
      outputFiles: jsRes.writtenFiles.map((w) => ({
        fileName: w.relativePath.split("/").pop() || w.relativePath,
        relativePath: w.relativePath,
      })),
    },
  }).catch(() => {});

  if (jsRes.writtenFiles.length > 0) {
    dispatchSandboxChanged({ sessionId: args.sessionId, reason: "js-output" });
  } else {
    await listSandboxRunsApi(args.sessionId)
      .then((r) => args.onRunsUpdated(r.runs))
      .catch(() => {});
  }

  return {
    outcome: jsRes.outcome,
    stdout: jsRes.stdout,
    stderr: jsRes.stderr,
    images: [],
    tables: [],
    durationMs: jsRes.durationMs,
  };
}
