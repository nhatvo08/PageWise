import { tool, type ToolSet } from "ai";
import { z } from "zod";
import {
  listWorkspaceFilesForContext,
  type ChatWorkspaceFileItem,
} from "./workspace-files";
import {
  buildInspectSpreadsheetTool,
  buildReadWorkspaceFileTool,
  loadExtractedFile,
} from "./workspace-file-toolsHelpers";

function buildListWorkspaceFilesTool(
  isVi: boolean,
  getFiles: () => ChatWorkspaceFileItem[]
) {
  return tool({
    description: isVi
      ? "Liệt kê cây tệp và thư mục người dùng đã tải lên trong phiên chat hoặc Project hiện tại (kèm kích thước, số dòng, trang, tên sheet)."
      : "List uploaded files and folders in the current chat session and project workspace with metadata (size, lines, pages, sheets).",
    inputSchema: z.object({
      directory: z.string().max(200).optional(),
      query: z.string().max(120).optional(),
      kind: z
        .enum([
          "image",
          "pdf",
          "audio",
          "spreadsheet",
          "presentation",
          "ebook",
          "document",
          "code",
          "data",
        ])
        .optional(),
    }),
    execute: async ({ directory, query, kind }) => {
      let files = getFiles();
      if (directory?.trim()) {
        const prefix = directory
          .trim()
          .replace(/\\/g, "/")
          .replace(/^\/+|\/+$/g, "");
        files = files.filter(
          (f) =>
            f.relativePath === prefix || f.relativePath.startsWith(`${prefix}/`)
        );
      }
      if (query?.trim()) {
        const q = query.trim().toLowerCase();
        files = files.filter((f) => f.relativePath.toLowerCase().includes(q));
      }
      if (kind) {
        files = files.filter((f) => f.kind === kind);
      }
      return {
        ok: true,
        count: files.length,
        summary: isVi
          ? `${files.length} tệp trong workspace`
          : `${files.length} file(s) in workspace`,
        files: files.slice(0, 120).map((f) => ({
          path: f.relativePath,
          kind: f.kind,
          scope: f.scope,
          size: f.size,
          metadata: f.metadata,
        })),
      };
    },
  });
}

function buildSearchWorkspaceFilesTool(
  isVi: boolean,
  getFiles: () => ChatWorkspaceFileItem[]
) {
  return tool({
    description: isVi
      ? "Tìm kiếm từ khóa hoặc biểu thức chính quy (regex) xuyên suốt các tệp và thư mục đã tải lên trong workspace."
      : "Search for a keyword or regex pattern across all uploaded files and folders in the workspace.",
    inputSchema: z.object({
      query: z.string().min(1).max(200),
      isRegex: z.boolean().optional().default(false),
      pathPrefix: z.string().max(200).optional(),
      maxResults: z.number().int().min(1).max(40).optional().default(20),
    }),
    execute: async ({ query, isRegex, pathPrefix, maxResults }) => {
      let files = getFiles().filter(
        (f) => f.kind !== "image" && f.kind !== "audio"
      );
      if (pathPrefix?.trim()) {
        const pref = pathPrefix.trim().replace(/\\/g, "/").replace(/^\/+/, "");
        files = files.filter((f) => f.relativePath.startsWith(pref));
      }

      let regex: RegExp;
      try {
        regex = isRegex
          ? new RegExp(query, "i")
          : new RegExp(query.replace(/[.*+?^${}()|[\]\\]/g, "\\$&"), "i");
      } catch {
        return { ok: false, error: "Invalid regex pattern" };
      }

      const hits: Array<{ path: string; line: number; snippet: string }> = [];
      for (const file of files.slice(0, 80)) {
        if (hits.length >= maxResults) break;
        const extracted = await loadExtractedFile(file).catch(() => null);
        if (!extracted?.text) continue;
        const lines = extracted.text.split("\n");
        for (let i = 0; i < lines.length; i++) {
          if (regex.test(lines[i])) {
            hits.push({
              path: file.relativePath,
              line: i + 1,
              snippet: lines[i].trim().slice(0, 220),
            });
            if (hits.length >= maxResults) break;
          }
        }
      }

      return {
        ok: true,
        summary: isVi
          ? `Tìm thấy ${hits.length} kết quả khớp "${query}"`
          : `Found ${hits.length} match(es) for "${query}"`,
        hits,
      };
    },
  });
}

export function buildWorkspaceFileTools(args: {
  sessionId?: string | null;
  projectId?: string | null;
  locale: "vi" | "en";
}): ToolSet {
  const { sessionId, projectId, locale } = args;
  const isVi = locale === "vi";
  const getFiles = () => listWorkspaceFilesForContext({ sessionId, projectId });

  return {
    list_workspace_files: buildListWorkspaceFilesTool(isVi, getFiles),
    read_workspace_file: buildReadWorkspaceFileTool(isVi, getFiles),
    search_workspace_files: buildSearchWorkspaceFilesTool(isVi, getFiles),
    inspect_spreadsheet: buildInspectSpreadsheetTool(isVi, getFiles),
  };
}
