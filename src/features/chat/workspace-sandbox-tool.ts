import fs from "fs";
import path from "path";
import { tool, type ToolSet } from "ai";
import { z } from "zod";
import {
  executeSandboxedJavaScript,
  type SandboxWorkspaceBridge,
} from "@/lib/ai/fallback-tools";
import {
  getWorkspaceFileRowById,
  listWorkspaceFilesForContext,
  resolveWorkspaceStoredFile,
} from "./workspace-files";
import { saveGeneratedFileBuffer } from "./file-generation";
import { buildWorkspacePythonTool } from "./workspace-python-tool";
import type { ChatGeneratedFilePart } from "./types";

const MAX_SANDBOX_READ_BYTES = 2 * 1024 * 1024;
const MAX_SANDBOX_OUTPUT_FILES = 5;

export function buildWorkspaceSandboxTool(args: {
  sessionId?: string | null;
  projectId?: string | null;
  locale: "vi" | "en";
}): ToolSet {
  const { sessionId, projectId, locale } = args;
  const isVi = locale === "vi";

  return {
    run_workspace_js: tool({
      description: isVi
        ? "Chạy mã JavaScript (ES2022) trong sandbox cách ly có kết nối trực tiếp với tệp trong Workspace: dùng `workspace.list()`, `workspace.readText(path)`, `workspace.readJson(path)`, `workspace.readCsv(path)` để đọc dữ liệu và `workspace.writeOutput(fileName, content)` để xuất tệp tải về (CSV, JSON, HTML, SVG, MD...)."
        : "Run JavaScript (ES2022) inside an isolated sandbox connected to Workspace files: use `workspace.list()`, `workspace.readText(path)`, `workspace.readJson(path)`, `workspace.readCsv(path)` to read uploaded files and `workspace.writeOutput(fileName, content)` to create downloadable output files.",
      inputSchema: z.object({
        code: z.string().min(1).max(25_000),
      }),
      execute: async ({ code }) => {
        const { bridge, generatedFiles } = workspaceBridge({ sessionId, projectId });
        const result = executeSandboxedJavaScript(code, 6_000, bridge);
        return {
          ...result,
          summary: result.ok
            ? generatedFiles.length > 0
              ? isVi
                ? `Chạy JS thành công · xuất ${generatedFiles.length} tệp`
                : `JS succeeded · generated ${generatedFiles.length} file(s)`
              : isVi
                ? "Chạy JS Workspace thành công"
                : "Workspace JS succeeded"
            : result.error || "Execution failed",
          ...(generatedFiles.length > 0
            ? {
                generatedFiles: generatedFiles.map((g) => ({
                  fileName: g.fileName,
                  url: g.url,
                  size: g.size,
                })),
                __pwGeneratedFiles: generatedFiles,
              }
            : {}),
        };
      },
    }),
    ...buildWorkspacePythonTool({ sessionId, projectId, locale }),
  };
}

export function workspaceBridge({ sessionId, projectId }: { sessionId?: string | null; projectId?: string | null }) {
  const files = listWorkspaceFilesForContext({ sessionId, projectId });
  const generatedFiles: ChatGeneratedFilePart[] = [];

  const bridge: SandboxWorkspaceBridge = {
    list: () => files.map((f) => f.relativePath),
    readText: (targetPath: string) => {
      const norm = targetPath.trim().replace(/\\/g, "/").replace(/^\/+/, "");
      const lower = norm.toLowerCase();
      const found =
        files.find((f) => f.relativePath === norm) ??
        files.find((f) => f.relativePath.toLowerCase() === lower) ??
        files.find((f) => f.originalName.toLowerCase() === lower);
      if (!found) {
        throw new Error(`Workspace file not found: ${targetPath}`);
      }
      const row = getWorkspaceFileRowById(found.id);
      if (!row) throw new Error(`Workspace file missing: ${targetPath}`);
      const fullPath = resolveWorkspaceStoredFile(row.storedFileName);
      if (!fullPath) throw new Error(`File missing on disk: ${targetPath}`);
      const stat = fs.statSync(fullPath);
      if (stat.size > MAX_SANDBOX_READ_BYTES) {
        throw new Error(`File exceeds 2 MB sandbox read limit: ${found.relativePath}`);
      }
      return fs.readFileSync(fullPath, "utf8");
    },
    writeOutput: (fileName: string, content: string) => {
      if (generatedFiles.length >= MAX_SANDBOX_OUTPUT_FILES) {
        throw new Error(
          `Exceeded max ${MAX_SANDBOX_OUTPUT_FILES} output files per execution`
        );
      }
      const cleanName = path.basename(fileName || "output.txt");
      const buf = Buffer.from(content, "utf8");
      const part = saveGeneratedFileBuffer({
        fileName: cleanName,
        buffer: buf,
        previewContent: content,
      });
      generatedFiles.push(part);
      return { fileName: part.fileName, url: part.url, size: part.size };
    },
  };

  return { bridge, generatedFiles };
}
