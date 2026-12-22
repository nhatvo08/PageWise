import path from "path";
import { tool, type ToolSet } from "ai";
import { z } from "zod";
import {
  getWorkspaceFileRowById,
  listWorkspaceFilesForContext,
  resolveWorkspaceStoredFile,
  type ChatWorkspaceFileItem,
} from "./workspace-files";
import {
  extractWorkspaceFileContent,
  type ExtractedWorkspaceContent,
} from "./workspace-file-parsers";

const MAX_READ_CHARS = 12_000;

function findFileByPath(
  files: ChatWorkspaceFileItem[],
  queryPath: string
): ChatWorkspaceFileItem | undefined {
  const norm = queryPath.trim().replace(/\\/g, "/").replace(/^\/+/, "");
  const exact = files.find((f) => f.relativePath === norm);
  if (exact) return exact;
  const lower = norm.toLowerCase();
  return (
    files.find((f) => f.relativePath.toLowerCase() === lower) ??
    files.find((f) => f.originalName.toLowerCase() === lower) ??
    files.find((f) => f.relativePath.toLowerCase().endsWith(`/${lower}`))
  );
}

async function loadExtractedFile(
  file: ChatWorkspaceFileItem
): Promise<ExtractedWorkspaceContent | null> {
  const row = getWorkspaceFileRowById(file.id);
  if (!row) return null;
  const fullPath = resolveWorkspaceStoredFile(row.storedFileName);
  if (!fullPath) return null;
  const ext = path.extname(row.storedFileName).replace(/^\./, "").toLowerCase();
  return extractWorkspaceFileContent({
    filePath: fullPath,
    kind: file.kind,
    ext,
    originalName: file.originalName,
    language: file.metadata.language,
  });
}

function formatTableRows(rows: string[][], startRow: number, maxRows: number): {
  preview: string;
  totalRows: number;
  hasMore: boolean;
} {
  const safeStart = Math.max(0, startRow - 1);
  const slice = rows.slice(safeStart, safeStart + maxRows);
  const lines = slice.map((r, i) => `${safeStart + i + 1}: ${r.join(" | ")}`);
  const preview = lines.join("\n").slice(0, MAX_READ_CHARS);
  return {
    preview,
    totalRows: rows.length,
    hasMore: safeStart + slice.length < rows.length,
  };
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
    list_workspace_files: tool({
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
          const prefix = directory.trim().replace(/\\/g, "/").replace(/^\/+|\/+$/g, "");
          files = files.filter(
            (f) => f.relativePath === prefix || f.relativePath.startsWith(`${prefix}/`)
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
    }),

    read_workspace_file: tool({
      description: isVi
        ? "Đọc nội dung một tệp đã tải lên trong workspace theo khoảng dòng (code/text/JSON/CSV), theo trang (PDF/EPUB), theo slide (PPTX), hoặc theo sheet (XLSX)."
        : "Read a slice of an uploaded workspace file by line range (code/text/JSON/CSV), page (PDF/EPUB), slide (PPTX), or sheet (XLSX).",
      inputSchema: z.object({
        path: z.string().min(1).max(320),
        startLine: z.number().int().min(1).optional(),
        endLine: z.number().int().min(1).optional(),
        page: z.number().int().min(1).optional(),
        slide: z.number().int().min(1).optional(),
        sheet: z.string().max(120).optional(),
      }),
      execute: async ({ path: targetPath, startLine, endLine, page, slide, sheet }) => {
        const files = getFiles();
        const file = findFileByPath(files, targetPath);
        if (!file) {
          return {
            ok: false,
            error: isVi
              ? `Không tìm thấy tệp "${targetPath}" trong workspace.`
              : `File "${targetPath}" not found in workspace.`,
          };
        }
        if (file.kind === "image" || file.kind === "audio") {
          return {
            ok: true,
            path: file.relativePath,
            kind: file.kind,
            summary: `${file.relativePath} (${file.mediaType})`,
            note: isVi
              ? "Đây là tệp media (ảnh/âm thanh), không phải văn bản thuần."
              : "This is a media file (image/audio) rather than plain text.",
          };
        }

        const extracted = await loadExtractedFile(file);
        if (!extracted) {
          return { ok: false, error: "Could not read workspace file from disk" };
        }

        // Spreadsheet sheet reading
        if (extracted.sheets && extracted.sheets.length > 0) {
          const targetSheet = sheet
            ? extracted.sheets.find(
                (s) => s.name.toLowerCase() === sheet.trim().toLowerCase()
              ) ?? extracted.sheets[0]
            : extracted.sheets[0];
          const from = startLine ?? 1;
          const count = endLine ? Math.min(200, Math.max(1, endLine - from + 1)) : 80;
          const formatted = formatTableRows(targetSheet.rows, from, count);
          return {
            ok: true,
            path: file.relativePath,
            sheet: targetSheet.name,
            sheetNames: extracted.sheets.map((s) => s.name),
            totalRows: formatted.totalRows,
            hasMore: formatted.hasMore,
            summary: `${file.relativePath} · ${targetSheet.name} (${formatted.totalRows} rows)`,
            content: formatted.preview,
          };
        }

        // Presentation slide reading
        if (extracted.slides && extracted.slides.length > 0) {
          const slideIdx = (slide ?? page ?? 1) - 1;
          const slice =
            slide || page
              ? extracted.slides.slice(slideIdx, slideIdx + 3)
              : extracted.slides.slice(0, 8);
          const content = slice
            .map((s, idx) => `--- Slide ${(slide || page ? slideIdx : 0) + idx + 1} ---\n${s}`)
            .join("\n\n")
            .slice(0, MAX_READ_CHARS);
          return {
            ok: true,
            path: file.relativePath,
            totalSlides: extracted.slides.length,
            summary: `${file.relativePath} (${extracted.slides.length} slides)`,
            content,
          };
        }

        // PDF / EPUB page reading
        if (extracted.pages && extracted.pages.length > 0 && page) {
          const idx = Math.max(0, Math.min(extracted.pages.length - 1, page - 1));
          const slice = extracted.pages.slice(idx, idx + 3);
          const content = slice
            .map((p, i) => `--- Page ${idx + i + 1} ---\n${p}`)
            .join("\n\n")
            .slice(0, MAX_READ_CHARS);
          return {
            ok: true,
            path: file.relativePath,
            page: idx + 1,
            totalPages: extracted.pages.length,
            summary: `${file.relativePath} · p.${idx + 1}/${extracted.pages.length}`,
            content,
          };
        }

        // Default line-based reading (code, markdown, txt, json, docx, etc.)
        const lines = extracted.text.split("\n");
        const from = Math.max(1, startLine ?? 1);
        const to = Math.min(lines.length, endLine ?? from + 199);
        const numbered = lines
          .slice(from - 1, to)
          .map((line, i) => `${from + i}: ${line}`)
          .join("\n");
        const content = numbered.slice(0, MAX_READ_CHARS);
        return {
          ok: true,
          path: file.relativePath,
          startLine: from,
          endLine: to,
          totalLines: lines.length,
          hasMore: to < lines.length || numbered.length > MAX_READ_CHARS,
          summary: `${file.relativePath} (L${from}-${to}/${lines.length})`,
          content,
        };
      },
    }),

    search_workspace_files: tool({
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
    }),

    inspect_spreadsheet: tool({
      description: isVi
        ? "Phân tích bảng tính CSV/TSV/XLSX trong workspace: liệt kê tên cột, kiểu dữ liệu, thống kê số (min/max/sum/avg), lọc dòng và gom nhóm."
        : "Analyze a CSV/TSV/XLSX spreadsheet in the workspace: columns, inferred types, numeric stats (min/max/sum/avg), filtering, and group-by aggregation.",
      inputSchema: z.object({
        path: z.string().min(1).max(320),
        sheet: z.string().max(120).optional(),
        filterColumn: z.string().max(120).optional(),
        filterContains: z.string().max(120).optional(),
        groupByColumn: z.string().max(120).optional(),
        aggregateColumn: z.string().max(120).optional(),
      }),
      execute: async ({
        path: targetPath,
        sheet,
        filterColumn,
        filterContains,
        groupByColumn,
        aggregateColumn,
      }) => {
        const files = getFiles();
        const file = findFileByPath(files, targetPath);
        if (!file) {
          return { ok: false, error: `Spreadsheet "${targetPath}" not found` };
        }
        const extracted = await loadExtractedFile(file).catch(() => null);
        if (!extracted?.sheets || extracted.sheets.length === 0) {
          return {
            ok: false,
            error: `"${file.relativePath}" is not a readable spreadsheet (CSV/TSV/XLSX)`,
          };
        }

        const targetSheet = sheet
          ? extracted.sheets.find(
              (s) => s.name.toLowerCase() === sheet.trim().toLowerCase()
            ) ?? extracted.sheets[0]
          : extracted.sheets[0];

        const [headerRow = [], ...rawDataRows] = targetSheet.rows;
        const headers = headerRow.map((h, i) => (h.trim() ? h.trim() : `Col_${i + 1}`));
        let dataRows = rawDataRows.filter((r) => r.some((cell) => cell.trim() !== ""));

        if (filterColumn && filterContains !== undefined) {
          const colIdx = headers.findIndex(
            (h) => h.toLowerCase() === filterColumn.trim().toLowerCase()
          );
          if (colIdx >= 0) {
            const needle = filterContains.toLowerCase();
            dataRows = dataRows.filter((r) =>
              String(r[colIdx] ?? "").toLowerCase().includes(needle)
            );
          }
        }

        const columnStats = headers.slice(0, 40).map((name, idx) => {
          const nums: number[] = [];
          let nonEmpty = 0;
          const uniqueSample = new Set<string>();
          for (const row of dataRows) {
            const raw = String(row[idx] ?? "").trim();
            if (!raw) continue;
            nonEmpty += 1;
            if (uniqueSample.size < 6) uniqueSample.add(raw);
            const parsed = Number(raw.replace(/,/g, ""));
            if (!Number.isNaN(parsed) && Number.isFinite(parsed)) {
              nums.push(parsed);
            }
          }
          const isNumeric = nonEmpty > 0 && nums.length / nonEmpty >= 0.7;
          if (isNumeric && nums.length > 0) {
            const sum = nums.reduce((a, b) => a + b, 0);
            return {
              name,
              type: "number",
              nonEmpty,
              min: Math.min(...nums),
              max: Math.max(...nums),
              sum: Number(sum.toFixed(4)),
              avg: Number((sum / nums.length).toFixed(4)),
            };
          }
          return {
            name,
            type: "string",
            nonEmpty,
            sampleValues: Array.from(uniqueSample),
          };
        });

        let groups: Array<{ key: string; count: number; sum?: number; avg?: number }> | undefined;
        if (groupByColumn) {
          const gIdx = headers.findIndex(
            (h) => h.toLowerCase() === groupByColumn.trim().toLowerCase()
          );
          const aIdx = aggregateColumn
            ? headers.findIndex(
                (h) => h.toLowerCase() === aggregateColumn.trim().toLowerCase()
              )
            : -1;
          if (gIdx >= 0) {
            const map = new Map<string, { count: number; sum: number; numCount: number }>();
            for (const row of dataRows) {
              const key = String(row[gIdx] ?? "(empty)").trim() || "(empty)";
              const cur = map.get(key) ?? { count: 0, sum: 0, numCount: 0 };
              cur.count += 1;
              if (aIdx >= 0) {
                const n = Number(String(row[aIdx] ?? "").replace(/,/g, "").trim());
                if (!Number.isNaN(n) && Number.isFinite(n)) {
                  cur.sum += n;
                  cur.numCount += 1;
                }
              }
              map.set(key, cur);
            }
            groups = Array.from(map.entries())
              .map(([key, v]) => ({
                key,
                count: v.count,
                ...(aIdx >= 0 && v.numCount > 0
                  ? {
                      sum: Number(v.sum.toFixed(4)),
                      avg: Number((v.sum / v.numCount).toFixed(4)),
                    }
                  : {}),
              }))
              .sort((a, b) => b.count - a.count)
              .slice(0, 30);
          }
        }

        return {
          ok: true,
          path: file.relativePath,
          sheet: targetSheet.name,
          sheetNames: extracted.sheets.map((s) => s.name),
          rowCount: dataRows.length,
          headers,
          columnStats,
          ...(groups ? { groups } : {}),
          sampleRows: dataRows.slice(0, 5),
          summary: `${file.relativePath} · ${targetSheet.name}: ${dataRows.length} rows, ${headers.length} cols`,
        };
      },
    }),
  };
}
