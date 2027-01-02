import {
  executeSandboxLocalCommandApi,
  executeSandboxLocalPythonApi,
  listSandboxRunsApi,
  readSandboxFileApi,
  recordSandboxRunApi,
  writeSandboxFileApi,
} from "../api";
import type {
  SandboxCapabilitiesStatus,
  SandboxFileEntry,
  SandboxImageOutput,
  SandboxRunRecord,
  SandboxSqlTableResult,
} from "../schemas";
import { runBrowserJsWorker } from "../runtimes/js-worker-runner";
import {
  runStatefulPythonKernel,
  type PyodideKernelStage,
} from "../runtimes/pyodide-kernel";
import { dispatchSandboxChanged } from "../runtimes/sandbox-events";

export type PythonEngineMode = "pyodide" | "local";
export type SandboxWorkbenchMode = "ide" | "notebook";
export type SandboxOutputTab =
  | "console"
  | "variables"
  | "debugger"
  | "packages"
  | "terminal"
  | "preview"
  | "charts"
  | "sql"
  | "history";

export interface SandboxConsoleEntry {
  id: string;
  level: "stdout" | "stderr" | "info" | "preview";
  text: string;
  runtime?: string;
  ts: number;
}

export const DEFAULT_SANDBOX_CAPS: SandboxCapabilitiesStatus = {
  localRuntimeAllowedByEnv: true,
  localRuntimeEnabled: true,
  localPythonAvailable: false,
  localPythonVersion: null,
  localAllowNetwork: true,
  localTimeoutSec: 60,
  kernelIdleMinutes: 20,
  uvAvailable: false,
  uvVersion: null,
  strictOffline: false,
  defaultRuntime: "local",
  autoOpenOnRun: true,
};

export async function fetchSandboxTextFilesMap(args: {
  sessionId: string;
  projectId?: string | null;
  entries: SandboxFileEntry[];
}): Promise<Record<string, string>> {
  const textEntries = args.entries.filter((e) => e.isText && e.size <= 350_000).slice(0, 24);
  const loaded: Record<string, string> = {};
  await Promise.all(
    textEntries.map(async (f) => {
      try {
        const res = await readSandboxFileApi({
          sessionId: args.sessionId,
          projectId: args.projectId,
          path: f.relativePath,
        });
        if (!res.truncated) loaded[f.relativePath] = res.content;
      } catch {
        // ignore unreadable file
      }
    })
  );
  return loaded;
}

export function detectRuntimeForPath(filePath: string): "python" | "js" | "sql" | "web" {
  const ext = filePath.split(".").pop()?.toLowerCase() ?? "";
  if (ext === "py") return "python";
  if (["js", "mjs", "cjs", "ts", "mts"].includes(ext)) return "js";
  if (ext === "sql") return "sql";
  if (["html", "htm", "tsx", "jsx", "svg"].includes(ext)) return "web";
  return "js";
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
  fileContents: Record<string, string>;
  strictOffline: boolean;
  engine: PythonEngineMode;
  onLog: (level: "stdout" | "stderr", text: string, runtime: string) => void;
  onError: (msg: string) => void;
  onImages: (images: SandboxImageOutput[]) => void;
  onRunsUpdated: (runs: SandboxRunRecord[]) => void;
  onKernelStatus?: (stage: PyodideKernelStage, detail?: string) => void;
}): Promise<SnippetExecutionOutcome> {
  if (args.engine === "local") {
    args.onKernelStatus?.("executing", "local");
    const localRes = await executeSandboxLocalPythonApi({
      sessionId: args.sessionId,
      projectId: args.projectId,
      code: args.code,
      entryFile: args.entryFile,
    });
    args.onKernelStatus?.(localRes.outcome === "ok" ? "ready" : "error");

    if (localRes.stdout) args.onLog("stdout", localRes.stdout, "python_local");
    if (localRes.stderr) {
      args.onLog("stderr", localRes.stderr, "python_local");
      if (localRes.outcome !== "ok") args.onError(localRes.stderr);
    }
    if (localRes.images.length > 0) {
      args.onImages(localRes.images);
    }
    if (localRes.syncedFiles.length > 0) {
      dispatchSandboxChanged({ sessionId: args.sessionId, reason: "python-local-output" });
    } else {
      await listSandboxRunsApi(args.sessionId)
        .then((r) => args.onRunsUpdated(r.runs))
        .catch(() => {});
    }

    return {
      outcome: localRes.outcome,
      stdout: localRes.stdout,
      stderr: localRes.stderr,
      images: localRes.images,
      tables: [],
      durationMs: localRes.durationMs,
    };
  }

  const pyRes = await runStatefulPythonKernel({
    sessionId: args.sessionId,
    code: args.code,
    workspaceFiles: args.files.map((f) => ({
      relativePath: f.relativePath,
      url: f.url,
      size: f.size,
    })),
    inMemoryTextFiles: args.fileContents,
    strictOffline: args.strictOffline,
    onStatus: args.onKernelStatus,
  });

  if (pyRes.stdout) args.onLog("stdout", pyRes.stdout, "pyodide");
  if (pyRes.stderr) {
    args.onLog("stderr", pyRes.stderr, "pyodide");
    if (pyRes.outcome !== "ok") args.onError(pyRes.stderr);
  }
  if (pyRes.images.length > 0) {
    args.onImages(pyRes.images);
  }

  // Write binary-safe base64 directly so PNG, XLSX, PDF, SQLite outputs are never corrupted
  for (const out of pyRes.outputFiles) {
    if (!out.base64) continue;
    await writeSandboxFileApi({
      sessionId: args.sessionId,
      projectId: args.projectId,
      path: out.relativePath || `output/${out.fileName}`,
      content: out.base64,
      encoding: "base64",
    }).catch(() => {});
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
    sessionId: args.sessionId,
    code: args.code,
    entryPath: args.entryFile ?? "main.ts",
    workspaceTextFiles: args.fileContents,
  });

  if (jsRes.stdout) args.onLog("stdout", jsRes.stdout, "browser_js");
  if (jsRes.stderr) {
    args.onLog("stderr", jsRes.stderr, "browser_js");
    if (jsRes.outcome !== "ok") args.onError(jsRes.stderr);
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

export async function runLocalWorkspaceCommand(args: {
  sessionId: string;
  projectId?: string | null;
  command: string;
  onLog: (level: "stdout" | "stderr" | "info", text: string, runtime: string) => void;
  onError: (msg: string) => void;
  onRunsUpdated: (runs: SandboxRunRecord[]) => void;
}) {
  const res = await executeSandboxLocalCommandApi({
    sessionId: args.sessionId,
    projectId: args.projectId,
    command: args.command,
  });
  args.onLog("info", `$ ${args.command}`, "local");
  if (res.stdout) args.onLog("stdout", res.stdout, "local");
  if (res.stderr) {
    args.onLog("stderr", res.stderr, "local");
    if (!res.ok) args.onError(res.stderr);
  }
  if (res.syncedFiles.length > 0) {
    dispatchSandboxChanged({ sessionId: args.sessionId, reason: "local-sync" });
  } else {
    await listSandboxRunsApi(args.sessionId)
      .then((r) => args.onRunsUpdated(r.runs))
      .catch(() => {});
  }
  return res;
}
