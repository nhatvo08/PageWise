import { z } from "zod";
import type { SandboxImageOutput } from "./schemas";

export interface PythonEnvDescriptor {
  id: string;
  label: string;
  executable: string;
  version: string;
  kind: "workspace_venv" | "conda" | "system" | "custom";
  isActive: boolean;
  tools: {
    jedi: boolean;
    ruff: boolean;
    pytest: boolean;
    numpy: boolean;
    pandas: boolean;
    matplotlib: boolean;
  };
}

export interface PythonPackageInfo {
  name: string;
  version: string;
}

export interface KernelStatsSnapshot {
  alive: boolean;
  busy: boolean;
  debugging: boolean;
  pid: number | null;
  pythonVersion: string | null;
  executable: string | null;
  rssMb: number;
  executionCount: number;
  loadedModulesCount: number;
  lastDurationMs: number;
  uptimeSec: number;
}

export interface KernelVariableInfo {
  name: string;
  type: string;
  repr: string;
  sizeBytes: number;
  shape: string | null;
  dtype: string | null;
  columns: string[] | null;
  length: number | null;
  previewable: boolean;
}

export interface DataFrameColumnStat {
  name: string;
  dtype: string;
  nonNull: number;
  nulls: number;
  min?: string | number | null;
  max?: string | number | null;
  mean?: number | null;
}

export interface DataFramePreviewPayload {
  name: string;
  type: string;
  totalRows: number;
  filteredRows: number;
  totalCols: number;
  offset: number;
  limit: number;
  columns: string[];
  rows: Array<Array<string | number | boolean | null>>;
  stats: DataFrameColumnStat[];
}

export interface PythonLspCompletionItem {
  label: string;
  kind: "function" | "class" | "variable" | "module" | "keyword" | "property" | "method";
  detail?: string;
  documentation?: string;
}

export interface PythonLspHoverResult {
  found: boolean;
  signature?: string;
  documentation?: string;
  type?: string;
}

export interface PythonLspDiagnostic {
  line: number;
  col: number;
  endLine: number;
  endCol: number;
  severity: "error" | "warning" | "info";
  message: string;
  code?: string;
  source: "python" | "ruff";
}

export interface PythonDebugFrame {
  index: number;
  file: string;
  line: number;
  functionName: string;
  locals: KernelVariableInfo[];
}

export interface PythonDebugPausedState {
  file: string;
  line: number;
  reason: "breakpoint" | "step" | "exception";
  frames: PythonDebugFrame[];
  exceptionText?: string;
}

export type KernelStreamEvent =
  | { type: "status"; stage: string; detail?: string }
  | { type: "stdout"; text: string }
  | { type: "stderr"; text: string }
  | { type: "image"; image: SandboxImageOutput }
  | { type: "rich_html"; html: string; title?: string }
  | { type: "stdin_request"; prompt: string }
  | { type: "debug_paused"; state: PythonDebugPausedState }
  | { type: "debug_resumed" }
  | { type: "stats"; stats: KernelStatsSnapshot }
  | { type: "synced_files"; files: string[] }
  | {
      type: "done";
      outcome: "ok" | "error" | "timeout" | "interrupted";
      durationMs: number;
      rssMb?: number;
      executionCount?: number;
      error?: string;
    };

export interface SandboxWorkspaceRecord {
  id: string;
  sessionId: string;
  name: string;
  description: string;
  pythonExecutable: string;
  venvPath: string;
  activeFile: string;
  openTabs: string[];
  breakpoints: Record<string, number[]>;
  fileCount: number;
  createdAt: number;
  updatedAt: number;
}

export const PACKAGE_SPEC_REGEX = /^[A-Za-z0-9][A-Za-z0-9._\-\[\],<>=!~@/:+]*$/;

export const kernelStreamRequestSchema = z.object({
  sessionId: z.string().trim().min(1).max(120),
  projectId: z.string().trim().min(1).max(120).optional(),
  code: z.string().max(120_000),
  entryFile: z.string().max(240).optional(),
  mode: z.enum(["warm", "clean", "cell", "debug"]).optional().default("warm"),
  breakpoints: z.record(z.string(), z.array(z.number().int().min(1))).optional(),
  timeoutSec: z.number().int().min(2).max(300).optional(),
});

export const kernelControlRequestSchema = z.discriminatedUnion("action", [
  z.object({
    action: z.literal("interrupt"),
    sessionId: z.string().trim().min(1).max(120),
  }),
  z.object({
    action: z.literal("stdin_reply"),
    sessionId: z.string().trim().min(1).max(120),
    value: z.string().max(10_000),
  }),
  z.object({
    action: z.literal("reset"),
    sessionId: z.string().trim().min(1).max(120),
    hard: z.boolean().optional().default(false),
  }),
  z.object({
    action: z.literal("stats"),
    sessionId: z.string().trim().min(1).max(120),
    projectId: z.string().trim().min(1).max(120).optional(),
  }),
  z.object({
    action: z.literal("inspect_vars"),
    sessionId: z.string().trim().min(1).max(120),
    projectId: z.string().trim().min(1).max(120).optional(),
  }),
  z.object({
    action: z.literal("inspect_dataframe"),
    sessionId: z.string().trim().min(1).max(120),
    projectId: z.string().trim().min(1).max(120).optional(),
    name: z.string().trim().min(1).max(120),
    offset: z.number().int().min(0).optional().default(0),
    limit: z.number().int().min(1).max(500).optional().default(100),
    sortCol: z.string().max(120).optional(),
    sortDir: z.enum(["asc", "desc"]).optional(),
    filter: z.string().max(200).optional(),
  }),
  z.object({
    action: z.literal("debug_cmd"),
    sessionId: z.string().trim().min(1).max(120),
    command: z.enum(["continue", "next", "step", "return", "stop"]),
    breakpoints: z.record(z.string(), z.array(z.number().int().min(1))).optional(),
  }),
  z.object({
    action: z.literal("switch_interpreter"),
    sessionId: z.string().trim().min(1).max(120),
    executable: z.string().trim().min(1).max(500),
  }),
]);

export const pythonLspRequestSchema = z.discriminatedUnion("action", [
  z.object({
    action: z.literal("complete"),
    sessionId: z.string().trim().min(1).max(120),
    projectId: z.string().trim().min(1).max(120).optional(),
    code: z.string().max(120_000),
    line: z.number().int().min(1),
    col: z.number().int().min(0),
    filePath: z.string().max(240).optional(),
  }),
  z.object({
    action: z.literal("hover"),
    sessionId: z.string().trim().min(1).max(120),
    projectId: z.string().trim().min(1).max(120).optional(),
    code: z.string().max(120_000),
    line: z.number().int().min(1),
    col: z.number().int().min(0),
    filePath: z.string().max(240).optional(),
  }),
  z.object({
    action: z.literal("diagnostics"),
    sessionId: z.string().trim().min(1).max(120),
    projectId: z.string().trim().min(1).max(120).optional(),
    code: z.string().max(120_000),
    filePath: z.string().max(240).optional(),
  }),
  z.object({
    action: z.literal("format"),
    sessionId: z.string().trim().min(1).max(120),
    projectId: z.string().trim().min(1).max(120).optional(),
    code: z.string().max(120_000),
    fix: z.boolean().optional().default(false),
    filePath: z.string().max(240).optional(),
  }),
]);

export const pythonEnvActionSchema = z.discriminatedUnion("action", [
  z.object({
    action: z.literal("create_venv"),
    sessionId: z.string().trim().min(1).max(120),
    baseExecutable: z.string().trim().max(500).optional(),
  }),
  z.object({
    action: z.literal("install"),
    sessionId: z.string().trim().min(1).max(120),
    packages: z.array(z.string().trim().min(1).max(120)).min(1).max(30),
    executable: z.string().trim().max(500).optional(),
  }),
  z.object({
    action: z.literal("uninstall"),
    sessionId: z.string().trim().min(1).max(120),
    packages: z.array(z.string().trim().min(1).max(120)).min(1).max(30),
    executable: z.string().trim().max(500).optional(),
  }),
  z.object({
    action: z.literal("install_dev_tools"),
    sessionId: z.string().trim().min(1).max(120),
    executable: z.string().trim().max(500).optional(),
  }),
  z.object({
    action: z.literal("install_requirements"),
    sessionId: z.string().trim().min(1).max(120),
    projectId: z.string().trim().min(1).max(120).optional(),
    requirementsPath: z.string().trim().max(240).optional().default("requirements.txt"),
    executable: z.string().trim().max(500).optional(),
  }),
]);

export const terminalActionSchema = z.discriminatedUnion("action", [
  z.object({
    action: z.literal("input"),
    sessionId: z.string().trim().min(1).max(120),
    projectId: z.string().trim().min(1).max(120).optional(),
    data: z.string().max(4_000),
  }),
  z.object({
    action: z.literal("interrupt"),
    sessionId: z.string().trim().min(1).max(120),
  }),
  z.object({
    action: z.literal("restart"),
    sessionId: z.string().trim().min(1).max(120),
    projectId: z.string().trim().min(1).max(120).optional(),
  }),
]);

export const sandboxWorkspaceCreateSchema = z.object({
  name: z.string().trim().min(1).max(120),
  description: z.string().trim().max(400).optional().default(""),
  templateId: z.enum(["python-data", "js-ts-lab", "react-web-app", "sql-analytics", "blank"]).optional(),
  locale: z.enum(["vi", "en"]).optional().default("vi"),
});

export const sandboxWorkspaceUpdateSchema = z.object({
  id: z.string().trim().min(1).max(120),
  name: z.string().trim().min(1).max(120).optional(),
  description: z.string().trim().max(400).optional(),
  pythonExecutable: z.string().trim().max(500).optional(),
  venvPath: z.string().trim().max(500).optional(),
  activeFile: z.string().trim().max(240).optional(),
  openTabs: z.array(z.string().max(240)).max(30).optional(),
  breakpoints: z.record(z.string(), z.array(z.number().int().min(1))).optional(),
});
