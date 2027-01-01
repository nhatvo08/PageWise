import { tool, type ToolSet } from "ai";
import { z } from "zod";
import { aiToolRegistry, toolRiskRegistry } from "@/core";
import {
  buildSandboxExecutionTools,
  type SandboxToolContext,
} from "./sandbox-tools-exec";
import { createSandboxSnapshot } from "./snapshot-service";
import {
  deleteSandboxFile,
  listSandboxFiles,
  patchSandboxFileText,
  readSandboxFileText,
  writeSandboxFileText,
  type SandboxScope,
} from "./workspace-fs-service";

export type { SandboxLiveContext, SandboxToolContext } from "./sandbox-tools-exec";

const SANDBOX_TOOL_RISKS: Array<{
  toolName: string;
  riskLevel: "safe" | "review" | "dangerous";
  description: string;
}> = [
  { toolName: "sandbox_list_files", riskLevel: "safe", description: "List files in the unified session sandbox." },
  { toolName: "sandbox_read_file", riskLevel: "safe", description: "Read text/code file from the session sandbox." },
  { toolName: "sandbox_write_file", riskLevel: "safe", description: "Write or create a file in the isolated session sandbox (auto-snapshotted)." },
  { toolName: "sandbox_patch_file", riskLevel: "safe", description: "Apply targeted edits to a sandbox file (auto-snapshotted)." },
  { toolName: "sandbox_delete_file", riskLevel: "review", description: "Delete a file from the isolated session sandbox (auto-snapshotted)." },
  { toolName: "sandbox_run_sql", riskLevel: "safe", description: "Run read/transform SQLite queries in an in-memory sandbox." },
  { toolName: "sandbox_preview_web", riskLevel: "safe", description: "Open multi-file web preview in the sandbox iframe." },
  { toolName: "run_workspace_js", riskLevel: "safe", description: "Execute isolated JavaScript inside the session sandbox." },
  { toolName: "run_workspace_python", riskLevel: "safe", description: "Execute Python in isolated browser Pyodide WASM kernel." },
  { toolName: "sandbox_run_local_command", riskLevel: "dangerous", description: "Run a local OS/Node/Python shell command inside the isolated session directory (requires explicit user approval)." },
];

let pluginsRegistered = false;

export function ensureSandboxPluginsRegistered(): void {
  if (pluginsRegistered) return;
  pluginsRegistered = true;

  for (const risk of SANDBOX_TOOL_RISKS) {
    const id = `sandbox.risk.${risk.toolName}`;
    if (!toolRiskRegistry.has(id)) {
      toolRiskRegistry.register({
        id,
        toolName: risk.toolName,
        riskLevel: risk.riskLevel,
        description: risk.description,
      });
    }
  }

  if (!aiToolRegistry.has("sandbox.tools")) {
    aiToolRegistry.register({
      id: "sandbox.tools",
      scopes: ["reader", "standalone", "course"],
      order: 38,
      description:
        "Unified read-write Sandbox filesystem, Python Pyodide kernel, JS/TS runner, SQL explorer, multi-file web preview, and opt-in Local Runtime.",
      isEnabled: (ctx) => typeof ctx.sessionId === "string" && ctx.sessionId.length > 0,
      build: (ctx) =>
        buildSandboxTools(ctx as unknown as SandboxToolContext) as Record<string, unknown>,
    });
  }
}

function buildSandboxReadFsTools(scope: SandboxScope, isVi: boolean): ToolSet {
  return {
    sandbox_list_files: tool({
      description: isVi
        ? "Liệt kê tất cả tệp trong Sandbox Workspace thống nhất của phiên/Project (bao gồm cả tệp người dùng tải lên và tệp bạn đã tạo)."
        : "List all files in the unified session/project Sandbox Workspace (both uploaded files and sandbox code/outputs).",
      inputSchema: z.object({
        prefix: z.string().max(200).optional(),
      }),
      execute: async ({ prefix }) => {
        let files = listSandboxFiles(scope);
        if (prefix?.trim()) {
          const norm = prefix.trim().replace(/\\/g, "/").replace(/^\/+/, "");
          files = files.filter((f) => f.relativePath.startsWith(norm));
        }
        return {
          ok: true,
          count: files.length,
          summary: isVi
            ? `${files.length} tệp trong Sandbox Workspace`
            : `${files.length} file(s) in Sandbox Workspace`,
          files: files.map((f) => ({
            path: f.relativePath,
            kind: f.kind,
            size: f.size,
            isText: f.isText,
            scope: f.scope,
          })),
        };
      },
    }),

    sandbox_read_file: tool({
      description: isVi
        ? "Đọc nội dung mã nguồn hoặc dữ liệu văn bản của một tệp trong Sandbox Workspace (hỗ trợ cắt theo khoảng dòng)."
        : "Read text/code content of a file in the Sandbox Workspace (supports optional line range).",
      inputSchema: z.object({
        path: z.string().trim().min(1).max(240),
        startLine: z.number().int().min(1).optional(),
        endLine: z.number().int().min(1).optional(),
      }),
      execute: async ({ path: targetPath, startLine, endLine }) => {
        try {
          const { file, content, truncated } = readSandboxFileText(scope, targetPath);
          const lines = content.split("\n");
          const s = startLine ? Math.max(1, startLine) : 1;
          const e = endLine ? Math.min(lines.length, Math.max(s, endLine)) : Math.min(lines.length, s + 399);
          const slice = lines.slice(s - 1, e).join("\n");
          return {
            ok: true,
            path: file.relativePath,
            totalLines: lines.length,
            startLine: s,
            endLine: e,
            truncated: truncated || e < lines.length,
            content: slice,
            summary: `${file.relativePath} (L${s}-${e}/${lines.length})`,
          };
        } catch (err) {
          return {
            ok: false,
            error: err instanceof Error ? err.message : String(err),
          };
        }
      },
    }),
  };
}

function buildSandboxWriteFsTools(scope: SandboxScope, isVi: boolean): ToolSet {
  return {
    sandbox_write_file: tool({
      description: isVi
        ? "Tạo mới hoặc ghi đè một tệp mã/dữ liệu trong Sandbox Workspace thống nhất (tự tạo snapshot sao lưu trước khi ghi đè). Người dùng thấy ngay tệp trong Sandbox Workbench."
        : "Create or overwrite a code/data file in the unified Sandbox Workspace (auto-snapshots before overwriting). Immediately visible in the user's Sandbox Workbench.",
      inputSchema: z.object({
        path: z.string().trim().min(1).max(240),
        content: z.string().max(400_000),
      }),
      execute: async ({ path: targetPath, content }) => {
        try {
          const existing = listSandboxFiles(scope).some(
            (f) => f.relativePath.toLowerCase() === targetPath.trim().replace(/\\/g, "/").replace(/^\/+/, "").toLowerCase()
          );
          if (existing) {
            try {
              createSandboxSnapshot({
                scope,
                label: `Before AI write ${targetPath}`.slice(0, 100),
                source: "ai",
              });
            } catch {
              // non-fatal
            }
          }
          const written = writeSandboxFileText({
            scope,
            relativePath: targetPath,
            content,
          });
          return {
            ok: true,
            path: written.relativePath,
            size: written.size,
            url: written.url,
            summary: isVi
              ? `Đã ghi tệp ${written.relativePath} (${written.size} bytes)`
              : `Wrote ${written.relativePath} (${written.size} bytes)`,
          };
        } catch (err) {
          return {
            ok: false,
            error: err instanceof Error ? err.message : String(err),
          };
        }
      },
    }),

    sandbox_patch_file: tool({
      description: isVi
        ? "Chỉnh sửa từng đoạn chính xác (find & replace duy nhất) trong một tệp sẵn có của Sandbox Workspace."
        : "Apply targeted unique find-and-replace edits to an existing Sandbox Workspace file.",
      inputSchema: z.object({
        path: z.string().trim().min(1).max(240),
        edits: z
          .array(
            z.object({
              find: z.string().min(1).max(20_000),
              replace: z.string().max(60_000),
            })
          )
          .min(1)
          .max(25),
      }),
      execute: async ({ path: targetPath, edits }) => {
        try {
          try {
            createSandboxSnapshot({
              scope,
              label: `Before AI patch ${targetPath}`.slice(0, 100),
              source: "ai",
            });
          } catch {
            // non-fatal
          }
          const updated = patchSandboxFileText({
            scope,
            relativePath: targetPath,
            edits,
          });
          return {
            ok: true,
            path: updated.relativePath,
            size: updated.size,
            summary: isVi
              ? `Đã vá ${edits.length} đoạn trong ${updated.relativePath}`
              : `Patched ${edits.length} edit(s) in ${updated.relativePath}`,
          };
        } catch (err) {
          return {
            ok: false,
            error: err instanceof Error ? err.message : String(err),
          };
        }
      },
    }),

    sandbox_delete_file: tool({
      description: isVi
        ? "Xóa một tệp thuộc phạm vi phiên trong Sandbox Workspace (tự tạo snapshot để khôi phục nếu cần)."
        : "Delete a session-scoped file from the Sandbox Workspace (auto-snapshots before deletion).",
      inputSchema: z.object({
        path: z.string().trim().min(1).max(240),
      }),
      execute: async ({ path: targetPath }) => {
        try {
          createSandboxSnapshot({
            scope,
            label: `Before AI delete ${targetPath}`.slice(0, 100),
            source: "ai",
          });
        } catch {
          // non-fatal
        }
        const ok = deleteSandboxFile(scope, targetPath);
        return ok
          ? {
              ok: true,
              path: targetPath,
              summary: isVi ? `Đã xóa ${targetPath}` : `Deleted ${targetPath}`,
            }
          : {
              ok: false,
              error: `Cannot delete "${targetPath}" (not found or project-pinned).`,
            };
      },
    }),
  };
}

export function buildSandboxTools(ctx: SandboxToolContext): ToolSet {
  ensureSandboxPluginsRegistered();
  const { sessionId, projectId, locale } = ctx;
  const scope: SandboxScope = { sessionId, projectId };
  const isVi = locale === "vi";

  return {
    ...buildSandboxReadFsTools(scope, isVi),
    ...buildSandboxWriteFsTools(scope, isVi),
    ...buildSandboxExecutionTools(ctx),
  };
}
