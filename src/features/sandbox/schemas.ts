import { z } from "zod";

export const SANDBOX_RUNTIME_KINDS = [
  "pyodide",
  "python_local",
  "browser_js",
  "server_js",
  "sql",
  "web_preview",
  "local_command",
] as const;

export type SandboxRuntimeKind = (typeof SANDBOX_RUNTIME_KINDS)[number];

export const SANDBOX_CELL_KINDS = [
  "python",
  "javascript",
  "typescript",
  "sql",
  "markdown",
] as const;

export type SandboxCellKind = (typeof SANDBOX_CELL_KINDS)[number];

export const SANDBOX_TEMPLATE_IDS = [
  "python-data",
  "js-ts-lab",
  "react-web-app",
  "sql-analytics",
  "blank",
] as const;

export type SandboxTemplateId = (typeof SANDBOX_TEMPLATE_IDS)[number];

export interface SandboxFileEntry {
  id: string;
  sessionId: string | null;
  courseSessionId: string | null;
  projectId: string | null;
  scope: "session" | "project";
  relativePath: string;
  originalName: string;
  mediaType: string;
  kind: string;
  size: number;
  isText: boolean;
  url: string;
  createdAt: number;
}

export interface SandboxSnapshotItem {
  id: string;
  sessionId: string;
  projectId: string | null;
  label: string;
  source: "auto" | "user" | "ai";
  fileCount: number;
  files: Array<{ relativePath: string; size: number; kind: string }>;
  createdAt: number;
}

export interface SandboxImageOutput {
  name: string;
  dataUrl: string;
}

export interface SandboxSqlTableResult {
  statement: string;
  columns: string[];
  rows: Array<Array<string | number | boolean | null>>;
  rowCount: number;
  truncated: boolean;
  changes?: number;
}

export interface SandboxSqlSchemaTable {
  name: string;
  sourceFile: string;
  rowCount: number;
  columns: Array<{ name: string; type: string }>;
}

export interface SandboxRunArtifacts {
  images?: SandboxImageOutput[];
  tables?: SandboxSqlTableResult[];
  outputFiles?: Array<{ fileName: string; relativePath?: string; url?: string; size?: number }>;
  previewEntry?: string;
}

export interface SandboxRunRecord {
  id: string;
  sessionId: string;
  runtime: SandboxRuntimeKind;
  trigger: "user" | "ai";
  entryFile: string;
  code: string;
  outcome: "ok" | "error" | "timeout";
  stdout: string;
  stderr: string;
  durationMs: number;
  artifacts: SandboxRunArtifacts;
  createdAt: number;
}

export interface SandboxNotebookCell {
  id: string;
  kind: SandboxCellKind;
  source: string;
  executionCount?: number;
  lastOutcome?: "ok" | "error" | "timeout";
  stdout?: string;
  stderr?: string;
  images?: SandboxImageOutput[];
  tables?: SandboxSqlTableResult[];
  durationMs?: number;
}

export interface SandboxCapabilitiesStatus {
  localRuntimeAllowedByEnv: boolean;
  localRuntimeEnabled: boolean;
  localPythonAvailable: boolean;
  localPythonVersion: string | null;
  localAllowNetwork: boolean;
  localTimeoutSec: number;
  kernelIdleMinutes?: number;
  uvAvailable?: boolean;
  uvVersion?: string | null;
  strictOffline: boolean;
  defaultRuntime: "browser" | "local";
  autoOpenOnRun: boolean;
}

export const sandboxScopeQuerySchema = z.object({
  sessionId: z.string().trim().min(1).max(120),
  projectId: z.string().trim().min(1).max(120).optional(),
});

export const sandboxFileActionSchema = z.discriminatedUnion("action", [
  z.object({
    action: z.literal("write"),
    sessionId: z.string().trim().min(1).max(120),
    projectId: z.string().trim().min(1).max(120).optional(),
    path: z.string().trim().min(1).max(240),
    content: z.string().max(6_000_000),
    encoding: z.enum(["utf8", "base64"]).optional().default("utf8"),
    createSnapshot: z.boolean().optional(),
    source: z.enum(["user", "ai"]).optional(),
  }),
  z.object({
    action: z.literal("patch"),
    sessionId: z.string().trim().min(1).max(120),
    projectId: z.string().trim().min(1).max(120).optional(),
    path: z.string().trim().min(1).max(240),
    edits: z
      .array(
        z.object({
          find: z.string().min(1).max(20_000),
          replace: z.string().max(60_000),
        })
      )
      .min(1)
      .max(30),
    createSnapshot: z.boolean().optional(),
    source: z.enum(["user", "ai"]).optional(),
  }),
  z.object({
    action: z.literal("rename"),
    sessionId: z.string().trim().min(1).max(120),
    projectId: z.string().trim().min(1).max(120).optional(),
    oldPath: z.string().trim().min(1).max(240),
    newPath: z.string().trim().min(1).max(240),
  }),
  z.object({
    action: z.literal("delete"),
    sessionId: z.string().trim().min(1).max(120),
    projectId: z.string().trim().min(1).max(120).optional(),
    path: z.string().trim().min(1).max(240),
    createSnapshot: z.boolean().optional(),
  }),
  z.object({
    action: z.literal("apply_template"),
    sessionId: z.string().trim().min(1).max(120),
    projectId: z.string().trim().min(1).max(120).optional(),
    templateId: z.enum(SANDBOX_TEMPLATE_IDS),
    locale: z.enum(["vi", "en"]).optional().default("vi"),
  }),
]);

export const sandboxSnapshotActionSchema = z.discriminatedUnion("action", [
  z.object({
    action: z.literal("create"),
    sessionId: z.string().trim().min(1).max(120),
    projectId: z.string().trim().min(1).max(120).optional(),
    label: z.string().trim().max(120).optional(),
    source: z.enum(["auto", "user", "ai"]).optional().default("user"),
  }),
  z.object({
    action: z.literal("restore"),
    sessionId: z.string().trim().min(1).max(120),
    projectId: z.string().trim().min(1).max(120).optional(),
    snapshotId: z.string().trim().min(1).max(120),
  }),
  z.object({
    action: z.literal("delete"),
    sessionId: z.string().trim().min(1).max(120),
    snapshotId: z.string().trim().min(1).max(120),
  }),
]);

const sqlTableResultSchema = z.object({
  statement: z.string(),
  columns: z.array(z.string()),
  rows: z.array(z.array(z.union([z.string(), z.number(), z.boolean(), z.null()]))),
  rowCount: z.number().int().min(0),
  truncated: z.boolean(),
  changes: z.number().int().optional(),
});

export const sandboxRecordRunSchema = z.object({
  sessionId: z.string().trim().min(1).max(120),
  runtime: z.enum(SANDBOX_RUNTIME_KINDS),
  trigger: z.enum(["user", "ai"]).optional().default("user"),
  entryFile: z.string().max(240).optional().default(""),
  code: z.string().max(80_000).optional().default(""),
  outcome: z.enum(["ok", "error", "timeout"]),
  stdout: z.string().max(64_000).optional().default(""),
  stderr: z.string().max(64_000).optional().default(""),
  durationMs: z.number().int().min(0).max(600_000).optional().default(0),
  artifacts: z
    .object({
      images: z
        .array(
          z.object({
            name: z.string().min(1).max(120),
            dataUrl: z.string().max(4_000_000),
          })
        )
        .max(6)
        .optional(),
      tables: z.array(sqlTableResultSchema).max(8).optional(),
      outputFiles: z
        .array(
          z.object({
            fileName: z.string().min(1).max(200),
            relativePath: z.string().max(240).optional(),
            url: z.string().max(400).optional(),
            size: z.number().int().min(0).optional(),
          })
        )
        .max(10)
        .optional(),
      previewEntry: z.string().max(240).optional(),
    })
    .optional(),
});

export const sandboxNotebookSaveSchema = z.object({
  sessionId: z.string().trim().min(1).max(120),
  cells: z
    .array(
      z.object({
        id: z.string().min(1).max(80),
        kind: z.enum(SANDBOX_CELL_KINDS),
        source: z.string().max(60_000),
        executionCount: z.number().int().min(0).optional(),
        lastOutcome: z.enum(["ok", "error", "timeout"]).optional(),
        stdout: z.string().max(32_000).optional(),
        stderr: z.string().max(32_000).optional(),
        images: z
          .array(
            z.object({
              name: z.string().min(1).max(120),
              dataUrl: z.string().max(4_000_000),
            })
          )
          .max(4)
          .optional(),
        tables: z.array(sqlTableResultSchema).max(4).optional(),
        durationMs: z.number().int().min(0).optional(),
      })
    )
    .max(60),
});

export const sandboxExecuteRequestSchema = z.discriminatedUnion("runtime", [
  z.object({
    runtime: z.literal("sql"),
    sessionId: z.string().trim().min(1).max(120),
    projectId: z.string().trim().min(1).max(120).optional(),
    sql: z.string().trim().min(1).max(40_000),
    exportCsvPath: z.string().trim().max(240).optional(),
  }),
  z.object({
    runtime: z.literal("sql_schema"),
    sessionId: z.string().trim().min(1).max(120),
    projectId: z.string().trim().min(1).max(120).optional(),
  }),
  z.object({
    runtime: z.literal("server_js"),
    sessionId: z.string().trim().min(1).max(120),
    projectId: z.string().trim().min(1).max(120).optional(),
    code: z.string().min(1).max(40_000),
    entryFile: z.string().max(240).optional(),
  }),
  z.object({
    runtime: z.literal("local_command"),
    sessionId: z.string().trim().min(1).max(120),
    projectId: z.string().trim().min(1).max(120).optional(),
    command: z.string().trim().min(1).max(4_000),
    timeoutSec: z.number().int().min(2).max(120).optional(),
  }),
  z.object({
    runtime: z.literal("python_local"),
    sessionId: z.string().trim().min(1).max(120),
    projectId: z.string().trim().min(1).max(120).optional(),
    code: z.string().min(1).max(60_000),
    entryFile: z.string().max(240).optional(),
    timeoutSec: z.number().int().min(2).max(300).optional(),
  }),
]);

export * from "./ide-schemas";
