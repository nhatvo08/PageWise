import { apiFetch } from "@/shared/api/http-client";
import type {
  DataFramePreviewPayload,
  KernelStatsSnapshot,
  KernelStreamEvent,
  KernelVariableInfo,
  PythonEnvDescriptor,
  PythonLspCompletionItem,
  PythonLspDiagnostic,
  PythonLspHoverResult,
  PythonPackageInfo,
  SandboxWorkspaceRecord,
} from "./ide-schemas";
import type { SandboxTemplateId } from "./schemas";

async function consumeSseStream<T>(
  url: string,
  init: RequestInit,
  onEvent: (ev: T) => void
): Promise<void> {
  const res = await fetch(url, init);
  if (!res.ok || !res.body) {
    const errText = await res.text().catch(() => `HTTP ${res.status}`);
    throw new Error(errText || `Stream request failed (${res.status})`);
  }
  const reader = res.body.getReader();
  const decoder = new TextDecoder();
  let buffer = "";

  while (true) {
    const { done, value } = await reader.read();
    if (done) break;
    buffer += decoder.decode(value, { stream: true });
    let idx = buffer.indexOf("\n\n");
    while (idx !== -1) {
      const chunk = buffer.slice(0, idx);
      buffer = buffer.slice(idx + 2);
      idx = buffer.indexOf("\n\n");
      for (const line of chunk.split("\n")) {
        if (!line.startsWith("data:")) continue;
        const raw = line.slice(5).trim();
        if (!raw) continue;
        try {
          onEvent(JSON.parse(raw) as T);
        } catch {
          // ignore malformed event chunk
        }
      }
    }
  }
}

export async function streamPythonKernelApi(args: {
  sessionId: string;
  projectId?: string | null;
  code: string;
  entryFile?: string;
  mode?: "warm" | "clean" | "cell" | "debug";
  breakpoints?: Record<string, number[]>;
  timeoutSec?: number;
  signal?: AbortSignal;
  onEvent: (ev: KernelStreamEvent) => void;
}): Promise<void> {
  return consumeSseStream<KernelStreamEvent>(
    "/api/sandbox/kernel/stream",
    {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        sessionId: args.sessionId,
        projectId: args.projectId || undefined,
        code: args.code,
        entryFile: args.entryFile,
        mode: args.mode ?? "warm",
        breakpoints: args.breakpoints,
        timeoutSec: args.timeoutSec,
      }),
      signal: args.signal,
    },
    args.onEvent
  );
}

export async function interruptPythonKernelApi(sessionId: string): Promise<{ ok: boolean }> {
  return apiFetch("/api/sandbox/kernel/control", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ action: "interrupt", sessionId }),
  });
}

export async function sendKernelStdinApi(sessionId: string, value: string): Promise<{ ok: boolean }> {
  return apiFetch("/api/sandbox/kernel/control", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ action: "stdin_reply", sessionId, value }),
  });
}

export async function resetLocalPythonKernelApi(
  sessionId: string,
  hard = false
): Promise<{ ok: boolean }> {
  return apiFetch("/api/sandbox/kernel/control", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ action: "reset", sessionId, hard }),
  });
}

export async function fetchKernelStatsApi(
  sessionId: string,
  projectId?: string | null
): Promise<{ stats: KernelStatsSnapshot }> {
  return apiFetch("/api/sandbox/kernel/control", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ action: "stats", sessionId, projectId: projectId || undefined }),
  });
}

export async function fetchKernelVariablesApi(
  sessionId: string,
  projectId?: string | null
): Promise<{ variables: KernelVariableInfo[] }> {
  return apiFetch("/api/sandbox/kernel/control", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ action: "inspect_vars", sessionId, projectId: projectId || undefined }),
  });
}

export async function fetchKernelDataFrameApi(args: {
  sessionId: string;
  projectId?: string | null;
  name: string;
  offset?: number;
  limit?: number;
  sortCol?: string;
  sortDir?: "asc" | "desc";
  filter?: string;
}): Promise<{ payload: DataFramePreviewPayload | null; error?: string }> {
  return apiFetch("/api/sandbox/kernel/control", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({
      action: "inspect_dataframe",
      sessionId: args.sessionId,
      projectId: args.projectId || undefined,
      name: args.name,
      offset: args.offset ?? 0,
      limit: args.limit ?? 100,
      sortCol: args.sortCol,
      sortDir: args.sortDir,
      filter: args.filter,
    }),
  });
}

export async function sendDebugCommandApi(args: {
  sessionId: string;
  command: "continue" | "next" | "step" | "return" | "stop";
  breakpoints?: Record<string, number[]>;
}): Promise<{ ok: boolean }> {
  return apiFetch("/api/sandbox/kernel/control", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({
      action: "debug_cmd",
      sessionId: args.sessionId,
      command: args.command,
      breakpoints: args.breakpoints,
    }),
  });
}

export async function switchPythonInterpreterApi(
  sessionId: string,
  executable: string
): Promise<{ ok: boolean; stats: KernelStatsSnapshot }> {
  return apiFetch("/api/sandbox/kernel/control", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ action: "switch_interpreter", sessionId, executable }),
  });
}

export async function pythonLspCompleteApi(args: {
  sessionId: string;
  projectId?: string | null;
  code: string;
  line: number;
  col: number;
  filePath?: string;
  signal?: AbortSignal;
}): Promise<{ items: PythonLspCompletionItem[] }> {
  const res = await fetch("/api/sandbox/lsp", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({
      action: "complete",
      sessionId: args.sessionId,
      projectId: args.projectId || undefined,
      code: args.code,
      line: args.line,
      col: args.col,
      filePath: args.filePath,
    }),
    signal: args.signal,
  });
  if (!res.ok) return { items: [] };
  return (await res.json()) as { items: PythonLspCompletionItem[] };
}

export async function pythonLspHoverApi(args: {
  sessionId: string;
  projectId?: string | null;
  code: string;
  line: number;
  col: number;
  filePath?: string;
}): Promise<{ result: PythonLspHoverResult }> {
  const res = await fetch("/api/sandbox/lsp", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({
      action: "hover",
      sessionId: args.sessionId,
      projectId: args.projectId || undefined,
      code: args.code,
      line: args.line,
      col: args.col,
      filePath: args.filePath,
    }),
  });
  if (!res.ok) return { result: { found: false } };
  return (await res.json()) as { result: PythonLspHoverResult };
}

export async function pythonLspDiagnosticsApi(args: {
  sessionId: string;
  projectId?: string | null;
  code: string;
  filePath?: string;
}): Promise<{ diagnostics: PythonLspDiagnostic[] }> {
  const res = await fetch("/api/sandbox/lsp", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({
      action: "diagnostics",
      sessionId: args.sessionId,
      projectId: args.projectId || undefined,
      code: args.code,
      filePath: args.filePath,
    }),
  });
  if (!res.ok) return { diagnostics: [] };
  return (await res.json()) as { diagnostics: PythonLspDiagnostic[] };
}

export async function pythonFormatCodeApi(args: {
  sessionId: string;
  projectId?: string | null;
  code: string;
  filePath?: string;
  fix?: boolean;
}): Promise<{ formatted: string; changed: boolean; tool: "ruff" | "none"; message?: string }> {
  return apiFetch("/api/sandbox/lsp", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({
      action: "format",
      sessionId: args.sessionId,
      projectId: args.projectId || undefined,
      code: args.code,
      filePath: args.filePath,
      fix: args.fix ?? false,
    }),
  });
}

export async function listPythonEnvsApi(args: {
  sessionId?: string | null;
  includePackages?: boolean;
  refresh?: boolean;
}): Promise<{
  environments: PythonEnvDescriptor[];
  packages: PythonPackageInfo[];
  uv: { available: boolean; version: string | null };
}> {
  const qs = new URLSearchParams();
  if (args.sessionId) qs.set("sessionId", args.sessionId);
  if (args.includePackages) qs.set("packages", "1");
  if (args.refresh) qs.set("refresh", "1");
  return apiFetch(`/api/sandbox/envs?${qs.toString()}`);
}

export async function streamPythonEnvActionApi(
  body: Record<string, unknown>,
  onEvent: (ev: { type: "log" | "done"; text?: string; ok?: boolean; error?: string; executable?: string; usedUv?: boolean }) => void
): Promise<void> {
  return consumeSseStream(
    "/api/sandbox/envs",
    {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(body),
    },
    onEvent
  );
}

export async function sendTerminalActionApi(body: {
  action: "input" | "interrupt" | "restart";
  sessionId: string;
  projectId?: string | null;
  data?: string;
}): Promise<{ ok: boolean }> {
  return apiFetch("/api/sandbox/terminal", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(body),
  });
}

export async function listSandboxWorkspacesApi(opts?: {
  ensureDefault?: boolean;
  locale?: "vi" | "en";
}): Promise<{ workspaces: SandboxWorkspaceRecord[] }> {
  const qs = new URLSearchParams();
  if (opts?.ensureDefault) qs.set("ensureDefault", "1");
  if (opts?.locale) qs.set("locale", opts.locale);
  return apiFetch(`/api/sandbox/workspaces?${qs.toString()}`);
}

export async function createSandboxWorkspaceApi(args: {
  name: string;
  description?: string;
  templateId?: SandboxTemplateId;
  locale?: "vi" | "en";
}): Promise<{ workspace: SandboxWorkspaceRecord }> {
  return apiFetch("/api/sandbox/workspaces", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(args),
  });
}

export async function updateSandboxWorkspaceApi(args: {
  id: string;
  name?: string;
  description?: string;
  pythonExecutable?: string;
  venvPath?: string;
  activeFile?: string;
  openTabs?: string[];
  breakpoints?: Record<string, number[]>;
}): Promise<{ workspace: SandboxWorkspaceRecord }> {
  return apiFetch("/api/sandbox/workspaces", {
    method: "PATCH",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(args),
  });
}

export async function deleteSandboxWorkspaceApi(id: string): Promise<{ ok: boolean }> {
  return apiFetch(`/api/sandbox/workspaces?id=${encodeURIComponent(id)}`, {
    method: "DELETE",
  });
}
