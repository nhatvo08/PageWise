import { apiFetch } from "@/shared/api/http-client";
import type {
  SandboxCapabilitiesStatus,
  SandboxFileEntry,
  SandboxNotebookCell,
  SandboxRunArtifacts,
  SandboxRunRecord,
  SandboxRuntimeKind,
  SandboxSnapshotItem,
  SandboxSqlSchemaTable,
  SandboxSqlTableResult,
  SandboxTemplateId,
} from "./schemas";

function buildScopeParams(sessionId: string, projectId?: string | null): string {
  const qs = new URLSearchParams({ sessionId });
  if (projectId) qs.set("projectId", projectId);
  return qs.toString();
}

export async function listSandboxFilesApi(
  sessionId: string,
  projectId?: string | null
): Promise<{
  files: SandboxFileEntry[];
  capabilities: SandboxCapabilitiesStatus;
}> {
  return apiFetch(`/api/sandbox/files?${buildScopeParams(sessionId, projectId)}`);
}

export async function readSandboxFileApi(args: {
  sessionId: string;
  projectId?: string | null;
  path: string;
}): Promise<{
  file: SandboxFileEntry;
  content: string;
  truncated: boolean;
}> {
  const qs = new URLSearchParams({
    sessionId: args.sessionId,
    path: args.path,
  });
  if (args.projectId) qs.set("projectId", args.projectId);
  return apiFetch(`/api/sandbox/files/content?${qs.toString()}`);
}

export async function writeSandboxFileApi(args: {
  sessionId: string;
  projectId?: string | null;
  path: string;
  content: string;
  encoding?: "utf8" | "base64";
  createSnapshot?: boolean;
}): Promise<{ file: SandboxFileEntry }> {
  return apiFetch("/api/sandbox/files", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({
      action: "write",
      sessionId: args.sessionId,
      projectId: args.projectId || undefined,
      path: args.path,
      content: args.content,
      encoding: args.encoding ?? "utf8",
      createSnapshot: args.createSnapshot,
      source: "user",
    }),
  });
}

export async function renameSandboxFileApi(args: {
  sessionId: string;
  projectId?: string | null;
  oldPath: string;
  newPath: string;
}): Promise<{ file: SandboxFileEntry }> {
  return apiFetch("/api/sandbox/files", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({
      action: "rename",
      sessionId: args.sessionId,
      projectId: args.projectId || undefined,
      oldPath: args.oldPath,
      newPath: args.newPath,
    }),
  });
}

export async function deleteSandboxFileApi(args: {
  sessionId: string;
  projectId?: string | null;
  path: string;
  createSnapshot?: boolean;
}): Promise<{ ok: boolean }> {
  return apiFetch("/api/sandbox/files", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({
      action: "delete",
      sessionId: args.sessionId,
      projectId: args.projectId || undefined,
      path: args.path,
      createSnapshot: args.createSnapshot ?? true,
    }),
  });
}

export async function applySandboxTemplateApi(args: {
  sessionId: string;
  projectId?: string | null;
  templateId: SandboxTemplateId;
  locale: "vi" | "en";
}): Promise<{
  files: SandboxFileEntry[];
  defaultEntry: string;
  defaultOutputTab: "console" | "preview" | "sql";
  notebookCells: SandboxNotebookCell[];
}> {
  return apiFetch("/api/sandbox/files", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({
      action: "apply_template",
      sessionId: args.sessionId,
      projectId: args.projectId || undefined,
      templateId: args.templateId,
      locale: args.locale,
    }),
  });
}

export function getSandboxExportZipUrl(
  sessionId: string,
  projectId?: string | null
): string {
  return `/api/sandbox/files/export?${buildScopeParams(sessionId, projectId)}`;
}

export async function listSandboxSnapshotsApi(
  sessionId: string
): Promise<{ snapshots: SandboxSnapshotItem[] }> {
  return apiFetch(`/api/sandbox/snapshots?sessionId=${encodeURIComponent(sessionId)}`);
}

export async function createSandboxSnapshotApi(args: {
  sessionId: string;
  projectId?: string | null;
  label?: string;
}): Promise<{ snapshot: SandboxSnapshotItem }> {
  return apiFetch("/api/sandbox/snapshots", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({
      action: "create",
      sessionId: args.sessionId,
      projectId: args.projectId || undefined,
      label: args.label,
      source: "user",
    }),
  });
}

export async function restoreSandboxSnapshotApi(args: {
  sessionId: string;
  projectId?: string | null;
  snapshotId: string;
}): Promise<{ ok: boolean; restoredCount: number }> {
  return apiFetch("/api/sandbox/snapshots", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({
      action: "restore",
      sessionId: args.sessionId,
      projectId: args.projectId || undefined,
      snapshotId: args.snapshotId,
    }),
  });
}

export async function listSandboxRunsApi(
  sessionId: string
): Promise<{ runs: SandboxRunRecord[] }> {
  return apiFetch(`/api/sandbox/runs?sessionId=${encodeURIComponent(sessionId)}`);
}

export async function recordSandboxRunApi(args: {
  sessionId: string;
  runtime: SandboxRuntimeKind;
  trigger?: "user" | "ai";
  entryFile?: string;
  code?: string;
  outcome: "ok" | "error" | "timeout";
  stdout?: string;
  stderr?: string;
  durationMs?: number;
  artifacts?: SandboxRunArtifacts;
}): Promise<{ run: SandboxRunRecord }> {
  return apiFetch("/api/sandbox/runs", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(args),
  });
}

export async function clearSandboxRunsApi(sessionId: string): Promise<{ ok: boolean }> {
  return apiFetch(`/api/sandbox/runs?sessionId=${encodeURIComponent(sessionId)}`, {
    method: "DELETE",
  });
}

export async function loadSandboxNotebookApi(
  sessionId: string
): Promise<{ cells: SandboxNotebookCell[] }> {
  return apiFetch(`/api/sandbox/notebook?sessionId=${encodeURIComponent(sessionId)}`);
}

export async function saveSandboxNotebookApi(
  sessionId: string,
  cells: SandboxNotebookCell[]
): Promise<{ ok: boolean }> {
  return apiFetch("/api/sandbox/notebook", {
    method: "PUT",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ sessionId, cells }),
  });
}

export async function fetchSandboxSqlSchemaApi(
  sessionId: string,
  projectId?: string | null
): Promise<{ tables: SandboxSqlSchemaTable[] }> {
  return apiFetch("/api/sandbox/execute", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({
      runtime: "sql_schema",
      sessionId,
      projectId: projectId || undefined,
    }),
  });
}

export async function executeSandboxSqlApi(args: {
  sessionId: string;
  projectId?: string | null;
  sql: string;
  exportCsvPath?: string;
}): Promise<{
  ok: boolean;
  tables: SandboxSqlTableResult[];
  schema: SandboxSqlSchemaTable[];
  durationMs: number;
  exportedPath?: string;
  error?: string;
}> {
  return apiFetch("/api/sandbox/execute", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({
      runtime: "sql",
      sessionId: args.sessionId,
      projectId: args.projectId || undefined,
      sql: args.sql,
      exportCsvPath: args.exportCsvPath,
    }),
  });
}

export async function executeSandboxLocalPythonApi(args: {
  sessionId: string;
  projectId?: string | null;
  code: string;
  entryFile?: string;
  timeoutSec?: number;
}): Promise<{
  ok: boolean;
  outcome: "ok" | "error" | "timeout";
  stdout: string;
  stderr: string;
  images: Array<{ name: string; dataUrl: string }>;
  syncedFiles: string[];
  durationMs: number;
  pythonVersion?: string | null;
  error?: string;
}> {
  return apiFetch("/api/sandbox/execute", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({
      runtime: "python_local",
      sessionId: args.sessionId,
      projectId: args.projectId || undefined,
      code: args.code,
      entryFile: args.entryFile,
      timeoutSec: args.timeoutSec,
    }),
  });
}

export async function executeSandboxLocalCommandApi(args: {
  sessionId: string;
  projectId?: string | null;
  command: string;
  timeoutSec?: number;
}): Promise<{
  ok: boolean;
  exitCode: number | null;
  stdout: string;
  stderr: string;
  durationMs: number;
  syncedFiles: string[];
  error?: string;
}> {
  return apiFetch("/api/sandbox/execute", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({
      runtime: "local_command",
      sessionId: args.sessionId,
      projectId: args.projectId || undefined,
      command: args.command,
      timeoutSec: args.timeoutSec,
    }),
  });
}
