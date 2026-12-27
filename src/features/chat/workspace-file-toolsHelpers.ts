import path from "path";
import { tool } from "ai";
import { z } from "zod";
import {
  getWorkspaceFileRowById,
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

export async function loadExtractedFile(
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

function formatTableRows(
  rows: string[][],
  startRow: number,
  maxRows: number
): {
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

function formatExtractedSlice(
  file: ChatWorkspaceFileItem,
  extracted: ExtractedWorkspaceContent,
  opts: {
    startLine?: number;
    endLine?: number;
    page?: number;
    slide?: number;
    sheet?: string;
  }
) {
  const { startLine, endLine, page, slide, sheet } = opts;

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

  if (extracted.slides && extracted.slides.length > 0) {
    const slideIdx = (slide ?? page ?? 1) - 1;
    const slice =
      slide || page
        ? extracted.slides.slice(slideIdx, slideIdx + 3)
        : extracted.slides.slice(0, 8);
    const content = slice
      .map(
        (s, idx) =>
          `--- Slide ${(slide || page ? slideIdx : 0) + idx + 1} ---\n${s}`
      )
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
}

export function buildReadWorkspaceFileTool(
  isVi: boolean,
  getFiles: () => ChatWorkspaceFileItem[]
) {
  return tool({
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
    execute: async ({
      path: targetPath,
      startLine,
      endLine,
      page,
      slide,
      sheet,
    }) => {
      const file = findFileByPath(getFiles(), targetPath);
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
      return formatExtractedSlice(file, extracted, {
        startLine,
        endLine,
        page,
        slide,
        sheet,
      });
    },
  });
}

function computeColumnStats(headers: string[], dataRows: string[][]) {
  return headers.slice(0, 40).map((name, idx) => {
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
}

function computeSpreadsheetGroups(
  headers: string[],
  dataRows: string[][],
  groupByColumn?: string,
  aggregateColumn?: string
): Array<{ key: string; count: number; sum?: number; avg?: number }> | undefined {
  if (!groupByColumn) return undefined;
  const gIdx = headers.findIndex(
    (h) => h.toLowerCase() === groupByColumn.trim().toLowerCase()
  );
  if (gIdx < 0) return undefined;
  const aIdx = aggregateColumn
    ? headers.findIndex(
        (h) => h.toLowerCase() === aggregateColumn.trim().toLowerCase()
      )
    : -1;
  const map = new Map<
    string,
    { count: number; sum: number; numCount: number }
  >();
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
  return Array.from(map.entries())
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

export function buildInspectSpreadsheetTool(
  isVi: boolean,
  getFiles: () => ChatWorkspaceFileItem[]
) {
  return tool({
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
      const file = findFileByPath(getFiles(), targetPath);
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
      const headers = headerRow.map((h, i) =>
        h.trim() ? h.trim() : `Col_${i + 1}`
      );
      let dataRows = rawDataRows.filter((r) =>
        r.some((cell) => cell.trim() !== "")
      );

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

      const columnStats = computeColumnStats(headers, dataRows);
      const groups = computeSpreadsheetGroups(
        headers,
        dataRows,
        groupByColumn,
        aggregateColumn
      );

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
  });
}
