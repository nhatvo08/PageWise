import path from "path";
import { tool, type ToolSet } from "ai";
import { z } from "zod";
import { executeSandboxedJavaScript } from "@/lib/ai/fallback-tools";
import { awaitClientSandboxExecution } from "./live-bridge";
import { executeLocalSandboxCommand } from "./local-runtime-service";
import { getPythonKernelManager } from "./python-kernel-manager";
import { getSandboxCapabilitiesStatus, recordSandboxRun } from "./runs-service";
import {
  buildUnifiedJsBridge,
  type SandboxGeneratedFilePart,
} from "./sandbox-js-bridge";
import { executeSandboxSql, inspectSandboxSqlSchema } from "./sql-engine";
import {
  listSandboxFiles,
  writeSandboxFileBuffer,
  type SandboxScope,
} from "./workspace-fs-service";

export { buildUnifiedJsBridge, type SandboxGeneratedFilePart };

const MAX_SANDBOX_OUTPUT_FILES = 8;
const MAX_PYTHON_BRIDGE_FILE_BYTES = 5 * 1024 * 1024;
const MAX_PYTHON_BRIDGE_FILES = 16;

export interface SandboxLiveContext {
  runId?: string;
  abortSignal?: AbortSignal;
  emitLiveCodeExec?: (payload: {
    toolCallId: string;
    language: string;
    code: string;
    workspaceFiles: Array<{ relativePath: string; url: string; size: number }>;
  }) => void;
}

const liveContextBindings = new WeakMap<object, SandboxLiveContext>();

export function attachSandboxLiveTarget(toolObj: object, target: SandboxLiveContext): void {
  liveContextBindings.set(toolObj, target);
}

export function bindSandboxLiveContext(
  tools: ToolSet | undefined,
  live: SandboxLiveContext
): void {
  if (!tools) return;
  for (const raw of Object.values(tools)) {
    if (!raw || typeof raw !== "object") continue;
    const holder = liveContextBindings.get(raw);
    if (holder) {
      holder.runId = live.runId;
      holder.abortSignal = live.abortSignal;
      holder.emitLiveCodeExec = live.emitLiveCodeExec;
    }
  }
}

export interface SandboxToolContext {
  sessionId: string;
  projectId?: string | null;
  locale: "vi" | "en";
  live?: SandboxLiveContext;
}

function createJsExecutor(sessionId: string, scope: SandboxScope, isVi: boolean) {
  return async ({ code, entryFile }: { code: string; entryFile?: string }) => {
    const startedAt = Date.now();
    const { bridge, writtenFiles, generatedFiles } = buildUnifiedJsBridge(scope);
    const result = executeSandboxedJavaScript(code, 8_000, bridge);
    const durationMs = Date.now() - startedAt;

    recordSandboxRun({
      sessionId, runtime: "server_js", trigger: "ai", entryFile: entryFile ?? "",
      code, outcome: result.ok ? "ok" : "error", stdout: result.stdout, stderr: result.stderr, durationMs,
      artifacts: {
        outputFiles: writtenFiles.map((f) => ({
          fileName: f.fileName, relativePath: f.relativePath, url: f.url, size: f.size,
        })),
      },
    });

    return {
      ...result,
      durationMs,
      summary: result.ok
        ? writtenFiles.length > 0
          ? isVi
            ? `Chạy JS thành công · ghi ${writtenFiles.length} tệp vào Sandbox`
            : `JS succeeded · wrote ${writtenFiles.length} file(s) to Sandbox`
          : isVi ? "Chạy JS Sandbox thành công" : "Sandbox JS succeeded"
        : result.error || "Execution failed",
      ...(writtenFiles.length > 0 ? { writtenFiles } : {}),
      ...(generatedFiles.length > 0
        ? {
            generatedFiles: generatedFiles.map((g) => ({ fileName: g.fileName, url: g.url, size: g.size })),
            __pwGeneratedFiles: generatedFiles,
          }
        : {}),
    };
  };
}

function createPythonExecutor(
  sessionId: string,
  scope: SandboxScope,
  isVi: boolean,
  live?: SandboxLiveContext
) {
  return async (
    { code, entryFile }: { code: string; entryFile?: string },
    execOpts: { toolCallId?: string }
  ) => {
    const startedAt = Date.now();
    const caps = getSandboxCapabilitiesStatus();

    // Native Local-First path: reuse the fast Persistent Local Python Kernel directly
    if (caps.localRuntimeEnabled && caps.localPythonAvailable && caps.defaultRuntime === "local") {
      const res = await getPythonKernelManager().streamExecute({
        scope,
        code,
        entryFile,
        mode: "warm",
        trigger: "ai",
        onEvent: () => {},
      });
      return {
        ok: res.outcome === "ok",
        language: "python",
        runtime: "python_local",
        code,
        outcome: res.outcome,
        stdout: res.stdout,
        stderr: res.stderr,
        durationMs: res.durationMs,
        imageCount: res.images.length,
        images: res.images,
        syncedFiles: res.syncedFiles,
        __pwSandboxLiveHandled: true,
        summary:
          res.outcome === "ok"
            ? isVi
              ? `Chạy Native Python thành công (${res.durationMs}ms)${res.images.length ? ` · ${res.images.length} biểu đồ` : ""}`
              : `Native Python succeeded (${res.durationMs}ms)${res.images.length ? ` · ${res.images.length} chart(s)` : ""}`
            : isVi
              ? "Native Python gặp lỗi thực thi — xem stderr để sửa"
              : "Native Python execution failed — inspect stderr to fix",
      };
    }

    const workspaceFiles = listSandboxFiles(scope)
      .filter((f) => f.size <= MAX_PYTHON_BRIDGE_FILE_BYTES)
      .slice(0, MAX_PYTHON_BRIDGE_FILES)
      .map((f) => ({ relativePath: f.relativePath, url: f.url, size: f.size }));

    const toolCallId = execOpts?.toolCallId;
    if (live?.runId && live?.emitLiveCodeExec && toolCallId) {
      live.emitLiveCodeExec({ toolCallId, language: "python", code, workspaceFiles });
      const clientRes = await awaitClientSandboxExecution({
        runId: live.runId, toolCallId, timeoutMs: 90_000, abortSignal: live.abortSignal,
      });

      if (clientRes) {
        const syncedFiles: string[] = [];
        for (const out of clientRes.outputFiles.slice(0, MAX_SANDBOX_OUTPUT_FILES)) {
          try {
            const rel = out.relativePath?.trim()
              ? out.relativePath
              : `output/${path.posix.basename(out.fileName || "output.txt")}`;
            const written = writeSandboxFileBuffer({
              scope, relativePath: rel, buffer: Buffer.from(out.base64, "base64"),
            });
            syncedFiles.push(written.relativePath);
          } catch {
            // skip invalid file
          }
        }
        const durationMs = clientRes.durationMs ?? Date.now() - startedAt;
        recordSandboxRun({
          sessionId, runtime: "pyodide", trigger: "ai", entryFile: entryFile ?? "",
          code, outcome: clientRes.outcome, stdout: clientRes.stdout, stderr: clientRes.stderr, durationMs,
          artifacts: {
            images: clientRes.images,
            outputFiles: syncedFiles.map((rp) => ({ fileName: path.posix.basename(rp), relativePath: rp })),
          },
        });

        return {
          ok: clientRes.outcome === "ok",
          language: "python",
          code,
          outcome: clientRes.outcome,
          stdout: clientRes.stdout,
          stderr: clientRes.stderr,
          durationMs,
          imageCount: clientRes.images.length,
          images: clientRes.images,
          syncedFiles,
          __pwSandboxLiveHandled: true,
          summary:
            clientRes.outcome === "ok"
              ? isVi
                ? `Chạy Python thành công (${durationMs}ms)${clientRes.images.length ? ` · ${clientRes.images.length} biểu đồ` : ""}`
                : `Python succeeded (${durationMs}ms)${clientRes.images.length ? ` · ${clientRes.images.length} chart(s)` : ""}`
              : isVi
                ? "Python gặp lỗi thực thi — xem stderr để sửa"
                : "Python execution failed — inspect stderr to fix",
        };
      }
    }

    return {
      ok: true,
      awaitingClientExecution: true,
      summary: isVi
        ? "Đã gửi mã Python sang Pyodide WASM Worker trên trình duyệt"
        : "Dispatched Python code to browser Pyodide WASM Worker",
      __pwClientToolRequest: { toolName: "run_workspace_python" as const, code, workspaceFiles },
    };
  };
}

function buildSqlAndPreviewTools(sessionId: string, scope: SandboxScope, isVi: boolean): ToolSet {
  return {
    sandbox_run_sql: tool({
      description: isVi
        ? "Chạy truy vấn SQLite trên các tệp CSV, TSV, JSON, XLSX, SQLite trong Workspace (tự động nạp thành bảng). Bỏ trống `sql` hoặc truyền `inspectOnly: true` để xem danh sách bảng và cột."
        : "Run SQLite queries across CSV, TSV, JSON, XLSX, and SQLite files in the Workspace (auto-loaded as tables). Pass `inspectOnly: true` to inspect available tables and columns.",
      inputSchema: z.object({
        sql: z.string().max(40_000).optional(),
        inspectOnly: z.boolean().optional(),
        exportCsvPath: z.string().max(240).optional(),
      }),
      execute: async ({ sql, inspectOnly, exportCsvPath }) => {
        if (inspectOnly || !sql?.trim()) {
          const schema = inspectSandboxSqlSchema(scope);
          return {
            ok: true, tables: schema,
            summary: isVi ? `${schema.length} bảng SQL sẵn sàng trong Sandbox` : `${schema.length} SQL table(s) available in Sandbox`,
          };
        }
        const res = executeSandboxSql({ scope, sql, exportCsvPath });
        recordSandboxRun({
          sessionId, runtime: "sql", trigger: "ai", entryFile: exportCsvPath ?? "",
          code: sql, outcome: res.ok ? "ok" : "error",
          stdout: res.ok ? `${res.tables.length} result set(s), ${res.tables.reduce((s, t) => s + t.rowCount, 0)} rows` : "",
          stderr: res.error ?? "", durationMs: res.durationMs,
          artifacts: {
            tables: res.tables,
            ...(res.exportedPath ? { outputFiles: [{ fileName: path.posix.basename(res.exportedPath), relativePath: res.exportedPath }] } : {}),
          },
        });
        return {
          ...res,
          summary: res.ok
            ? isVi ? `SQL thành công (${res.durationMs}ms)` : `SQL succeeded (${res.durationMs}ms)`
            : res.error || "SQL error",
        };
      },
    }),

    sandbox_preview_web: tool({
      description: isVi
        ? "Mở Live Preview đa tệp trong Sandbox Workbench cho ứng dụng Web/HTML/React (ví dụ `index.html` hoặc `App.tsx`) đã tạo trong Workspace."
        : "Open Multi-file Live Preview in the Sandbox Workbench for a Web/HTML/React entry file (e.g. `index.html` or `App.tsx`) in the Workspace.",
      inputSchema: z.object({
        entryFile: z.string().trim().min(1).max(240),
        title: z.string().max(120).optional(),
      }),
      execute: async ({ entryFile, title }) => {
        const files = listSandboxFiles(scope);
        const match =
          files.find((f) => f.relativePath === entryFile) ??
          files.find((f) => f.relativePath.toLowerCase() === entryFile.toLowerCase());
        if (!match) {
          return {
            ok: false,
            error: `Entry file "${entryFile}" not found in Sandbox Workspace. Write it first with sandbox_write_file.`,
          };
        }
        recordSandboxRun({
          sessionId, runtime: "web_preview", trigger: "ai", entryFile: match.relativePath,
          code: "", outcome: "ok", stdout: `Opened live preview for ${match.relativePath}`, stderr: "", durationMs: 0,
          artifacts: { previewEntry: match.relativePath },
        });
        return {
          ok: true, entryFile: match.relativePath, title: title || match.relativePath,
          summary: isVi ? `Đã mở Live Preview cho ${match.relativePath}` : `Opened Live Preview for ${match.relativePath}`,
          __pwUiAction: { kind: "open_sandbox_preview", entryFile: match.relativePath },
        };
      },
    }),
  };
}

export function buildSandboxExecutionTools(ctx: SandboxToolContext): ToolSet {
  const { sessionId, projectId, locale, live } = ctx;
  const scope: SandboxScope = { sessionId, projectId };
  const isVi = locale === "vi";
  const caps = getSandboxCapabilitiesStatus();

  const tools: ToolSet = {
    run_workspace_js: tool({
      description: isVi
        ? "Chạy mã JavaScript (ES2022) trong Sandbox cách ly kết nối đọc-ghi với Workspace: `workspace.list()`, `workspace.readText(path)`, `workspace.readJson(path)`, `workspace.readCsv(path)`, `workspace.writeFile(path, content)`."
        : "Run JavaScript (ES2022) in an isolated Sandbox with read-write Workspace access: `workspace.list()`, `workspace.readText(path)`, `workspace.readJson(path)`, `workspace.readCsv(path)`, `workspace.writeFile(path, content)`.",
      inputSchema: z.object({
        code: z.string().min(1).max(30_000),
        entryFile: z.string().max(240).optional(),
      }),
      execute: createJsExecutor(sessionId, scope, isVi),
    }),

    run_workspace_python: tool({
      description: isVi
        ? "Chạy mã Python trong kernel Pyodide WASM giữ trạng thái trên trình duyệt (hỗ trợ numpy, pandas, sympy, matplotlib và `%pip install <pkg>`). Tệp Workspace gắn tại `/workspace/<path>`, tệp lưu vào `/workspace/` hoặc `/output/` đồng bộ tự động (cả tệp nhị phân) và biểu đồ matplotlib + stdout/stderr trả trực tiếp về cho bạn."
        : "Run Python in a stateful browser Pyodide WASM kernel (supports numpy, pandas, sympy, matplotlib, and `%pip install <pkg>`). Workspace files mount at `/workspace/<path>`, files saved to `/workspace/` or `/output/` sync back (binary-safe), and matplotlib charts + stdout/stderr return directly to you.",
      inputSchema: z.object({
        code: z.string().min(1).max(30_000),
        entryFile: z.string().max(240).optional(),
      }),
      execute: createPythonExecutor(sessionId, scope, isVi, live),
    }),

    ...buildSqlAndPreviewTools(sessionId, scope, isVi),
  };

  if (caps.localRuntimeEnabled) {
    tools.sandbox_run_local_command = tool({
      description: isVi
        ? "Chạy lệnh Node/Python/Shell cục bộ trong thư mục cô lập của phiên (chỉ khả dụng khi người dùng bật Local Runtime và sẽ yêu cầu phê duyệt trước khi chạy). Tệp tạo mới sẽ tự đồng bộ lại Workspace."
        : "Run a local Node/Python/Shell command inside the isolated per-session directory (available only when Local Runtime is enabled; requires user approval). Newly created files sync back to Workspace.",
      inputSchema: z.object({
        command: z.string().trim().min(1).max(4_000),
        timeoutSec: z.number().int().min(2).max(120).optional(),
      }),
      execute: async ({ command, timeoutSec }) => {
        const res = await executeLocalSandboxCommand({ scope, command, timeoutSec });
        recordSandboxRun({
          sessionId, runtime: "local_command", trigger: "ai", code: command,
          outcome: res.timedOut ? "timeout" : res.ok ? "ok" : "error",
          stdout: res.stdout, stderr: res.stderr, durationMs: res.durationMs,
          artifacts: {
            outputFiles: res.syncedFiles.map((rp) => ({ fileName: path.posix.basename(rp), relativePath: rp })),
          },
        });
        return {
          ...res,
          summary: res.ok
            ? isVi ? `Lệnh Local thành công (${res.durationMs}ms)` : `Local command succeeded (${res.durationMs}ms)`
            : res.error || "Local command failed",
        };
      },
    });
  }

  if (live && tools.run_workspace_python && typeof tools.run_workspace_python === "object") {
    attachSandboxLiveTarget(tools.run_workspace_python, live);
  }

  return tools;
}
