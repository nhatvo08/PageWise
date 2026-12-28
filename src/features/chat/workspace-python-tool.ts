import path from "path";
import { eq } from "drizzle-orm";
import { tool, type ToolSet } from "ai";
import { z } from "zod";
import { getDb, schema } from "@/db";
import { safeJsonParse } from "@/lib/utils";
import {
  getRunCheckpoint,
  saveRunCheckpoint,
} from "./harness/run-checkpoint-service";
import { saveGeneratedFileBuffer } from "./file-generation";
import { listWorkspaceFilesForContext } from "./workspace-files";
import type {
  ChatCodeExecutionPart,
  ChatGeneratedFilePart,
  ChatMessagePart,
} from "./types";

const MAX_PYTHON_BRIDGE_FILE_BYTES = 5 * 1024 * 1024;
const MAX_PYTHON_BRIDGE_FILES = 12;
const MAX_CLIENT_OUTPUT_FILES = 5;
const MAX_CLIENT_OUTPUT_FILE_BYTES = 4 * 1024 * 1024;

export interface WorkspacePythonFileRef {
  relativePath: string;
  url: string;
  size: number;
}

export function buildWorkspacePythonTool(args: {
  sessionId?: string | null;
  projectId?: string | null;
  locale: "vi" | "en";
}): ToolSet {
  const { sessionId, projectId, locale } = args;
  const isVi = locale === "vi";

  return {
    run_workspace_python: tool({
      description: isVi
        ? "Chạy mã Python trong sandbox Pyodide WebAssembly cách ly trên trình duyệt (hỗ trợ numpy, pandas, sympy, matplotlib). Tệp Workspace được gắn tại `/workspace/<đường_dẫn>`, tệp xuất lưu tại `/output/<tên_tệp>` và biểu đồ matplotlib được tự động chụp ảnh PNG."
        : "Run Python inside an isolated browser Pyodide WebAssembly sandbox (supports numpy, pandas, sympy, matplotlib). Workspace files are mounted at `/workspace/<path>`, outputs saved to `/output/<file>`, and matplotlib figures are captured as PNG images automatically.",
      inputSchema: z.object({
        code: z.string().min(1).max(25_000),
      }),
      execute: async ({ code }) => {
        const files = listWorkspaceFilesForContext({ sessionId, projectId });
        const workspaceFiles: WorkspacePythonFileRef[] = files
          .filter((f) => f.size <= MAX_PYTHON_BRIDGE_FILE_BYTES)
          .slice(0, MAX_PYTHON_BRIDGE_FILES)
          .map((f) => ({
            relativePath: f.relativePath,
            url: f.url,
            size: f.size,
          }));

        return {
          ok: true,
          awaitingClientExecution: true,
          summary: isVi
            ? "Đã gửi mã Python sang Pyodide WASM Worker trên trình duyệt"
            : "Dispatched Python code to browser Pyodide WASM Worker",
          __pwClientToolRequest: {
            toolName: "run_workspace_python" as const,
            code,
            workspaceFiles,
          },
        };
      },
    }),
  };
}

export const clientToolResultSchema = z.object({
  toolCallId: z.string().min(1).max(160),
  stdout: z.string().max(64_000).optional().default(""),
  stderr: z.string().max(64_000).optional().default(""),
  outcome: z.enum(["ok", "error"]),
  images: z
    .array(
      z.object({
        name: z.string().min(1).max(120),
        dataUrl: z
          .string()
          .regex(/^data:image\/(?:png|svg\+xml);base64,[A-Za-z0-9+/=]+$/)
          .max(4_000_000),
      })
    )
    .max(4)
    .optional()
    .default([]),
  outputFiles: z
    .array(
      z.object({
        fileName: z.string().min(1).max(160),
        base64: z.string().max(6_000_000),
      })
    )
    .max(MAX_CLIENT_OUTPUT_FILES)
    .optional()
    .default([]),
});

export type ClientToolResultInput = z.infer<typeof clientToolResultSchema>;

export function completeClientToolCheckpoint(args: {
  runId: string;
  result: ClientToolResultInput;
}): {
  ok: true;
  part: ChatCodeExecutionPart;
  generatedFiles: ChatGeneratedFilePart[];
} | null {
  const checkpoint = getRunCheckpoint(args.runId);
  if (!checkpoint) return null;

  const generatedFiles: ChatGeneratedFilePart[] = [];
  for (const out of args.result.outputFiles.slice(0, MAX_CLIENT_OUTPUT_FILES)) {
    const cleanName = path.basename(out.fileName || "output.txt");
    const buf = Buffer.from(out.base64, "base64");
    if (buf.byteLength > MAX_CLIENT_OUTPUT_FILE_BYTES) continue;
    generatedFiles.push(
      saveGeneratedFileBuffer({
        fileName: cleanName,
        buffer: buf,
      })
    );
  }

  const payload = checkpoint.checkpointPayload as {
    code?: string;
    workspaceFiles?: WorkspacePythonFileRef[];
  };
  const updatedPart: ChatCodeExecutionPart = {
    type: "code-execution",
    id: args.result.toolCallId,
    language: "python",
    code: typeof payload.code === "string" ? payload.code : "",
    stdout: args.result.stdout || undefined,
    stderr: args.result.stderr || undefined,
    outcome: args.result.outcome,
    runId: args.runId,
    toolCallId: args.result.toolCallId,
    clientToolPending: false,
    images: args.result.images.length > 0 ? args.result.images : undefined,
    workspaceFiles: payload.workspaceFiles,
    stepIndex: checkpoint.stepIndex,
  };

  // Update persisted assistant message parts in SQLite (chat_messages or course_chat_messages)
  const db = getDb();
  const isCourse = checkpoint.surface === "course";
  const msgRow = isCourse
    ? db
        .select({
          id: schema.courseChatMessages.id,
          partsJson: schema.courseChatMessages.partsJson,
        })
        .from(schema.courseChatMessages)
        .where(eq(schema.courseChatMessages.id, checkpoint.assistantMessageId))
        .get()
    : db
        .select({
          id: schema.chatMessages.id,
          partsJson: schema.chatMessages.partsJson,
        })
        .from(schema.chatMessages)
        .where(eq(schema.chatMessages.id, checkpoint.assistantMessageId))
        .get();

  if (msgRow) {
    const existingParts = safeJsonParse<ChatMessagePart[]>(msgRow.partsJson, []);
    let replaced = false;
    const nextParts: ChatMessagePart[] = existingParts.map((p) => {
      if (
        p.type === "code-execution" &&
        (p.toolCallId === args.result.toolCallId || p.id === args.result.toolCallId)
      ) {
        replaced = true;
        return {
          ...p,
          ...updatedPart,
          code: p.code || updatedPart.code,
        };
      }
      return p;
    });
    if (!replaced) {
      nextParts.push(updatedPart);
    }
    for (const gf of generatedFiles) {
      if (!nextParts.some((p) => p.type === "generated-file" && p.id === gf.id)) {
        nextParts.push(gf);
      }
    }
    const serialized = JSON.stringify(nextParts);
    if (isCourse) {
      db.update(schema.courseChatMessages)
        .set({ partsJson: serialized })
        .where(eq(schema.courseChatMessages.id, msgRow.id))
        .run();
    } else {
      db.update(schema.chatMessages)
        .set({ partsJson: serialized })
        .where(eq(schema.chatMessages.id, msgRow.id))
        .run();
    }
  }

  saveRunCheckpoint({
    id: checkpoint.id,
    sessionId: checkpoint.sessionId,
    surface: checkpoint.surface,
    assistantMessageId: checkpoint.assistantMessageId,
    status: "completed",
    stepIndex: checkpoint.stepIndex,
    pendingApproval: null,
    checkpointPayload: {
      ...checkpoint.checkpointPayload,
      clientResult: {
        outcome: args.result.outcome,
        stdoutChars: args.result.stdout.length,
        stderrChars: args.result.stderr.length,
        imageCount: args.result.images.length,
        generatedFileCount: generatedFiles.length,
      },
    },
    contextBudget: checkpoint.contextBudget,
  });

  return { ok: true, part: updatedPart, generatedFiles };
}
