import fs from "fs";
import path from "path";
import JSZip from "jszip";
import { XMLParser } from "fast-xml-parser";
import mammoth from "mammoth";
import { assertSafeZipArchive } from "@/lib/adapters/zip-safety";
import { pptxAdapter } from "@/lib/adapters/pptx";
import { epubAdapter } from "@/lib/adapters/epub";
import { htmlAdapter } from "@/lib/adapters/html";
import type { WorkspaceFileMetadata, WorkspaceFileKind } from "./workspace-file-kinds";
export {
  type WorkspaceFileKind, type WorkspaceFileMetadata, type ClassifiedWorkspaceFile,
  shouldIgnoreWorkspacePath, isZipFileName, classifyWorkspaceFile,
} from "./workspace-file-kinds";

export function parseCsvText(raw: string, delimiter = ","): string[][] {
  const rows: string[][] = [];
  let row: string[] = [];
  let cell = "";
  let inQuotes = false;

  for (let i = 0; i < raw.length; i++) {
    const ch = raw[i];
    if (inQuotes) {
      if (ch === '"') {
        if (raw[i + 1] === '"') {
          cell += '"';
          i += 1;
        } else {
          inQuotes = false;
        }
      } else {
        cell += ch;
      }
    } else if (ch === '"') {
      inQuotes = true;
    } else if (ch === delimiter) {
      row.push(cell);
      cell = "";
    } else if (ch === "\r") {
      if (raw[i + 1] === "\n") i += 1;
      row.push(cell);
      rows.push(row);
      row = [];
      cell = "";
    } else if (ch === "\n") {
      row.push(cell);
      rows.push(row);
      row = [];
      cell = "";
    } else {
      cell += ch;
    }
  }
  if (cell.length > 0 || row.length > 0) {
    row.push(cell);
    rows.push(row);
  }
  return rows;
}

function colLettersToIndex(ref: string): number {
  const match = /^([A-Z]+)/i.exec(ref);
  if (!match) return -1;
  const letters = match[1].toUpperCase();
  let idx = 0;
  for (let i = 0; i < letters.length; i++) {
    idx = idx * 26 + (letters.charCodeAt(i) - 64);
  }
  return idx - 1;
}

function toArr<T>(v: T | T[] | undefined): T[] {
  if (v == null) return [];
  return Array.isArray(v) ? v : [v];
}

function extractXmlText(node: unknown): string {
  if (node == null) return "";
  if (typeof node === "string" || typeof node === "number" || typeof node === "boolean") {
    return String(node);
  }
  if (Array.isArray(node)) return node.map(extractXmlText).join("");
  if (typeof node === "object") {
    const obj = node as Record<string, unknown>;
    if ("#text" in obj) return String(obj["#text"] ?? "");
    return Object.entries(obj)
      .filter(([k]) => !k.startsWith("@_"))
      .map(([, v]) => extractXmlText(v))
      .join("");
  }
  return "";
}

export interface ParsedSpreadsheet {
  sheets: Array<{ name: string; rows: string[][] }>;
}

export async function parseXlsxBuffer(buffer: Buffer): Promise<ParsedSpreadsheet> {
  await assertSafeZipArchive(buffer, {
    maxEntries: 500,
    maxTotalBytes: 80 * 1024 * 1024,
    maxEntryBytes: 30 * 1024 * 1024,
  });
  const zip = await JSZip.loadAsync(buffer);
  const xml = new XMLParser({
    ignoreAttributes: false,
    attributeNamePrefix: "@_",
    parseTagValue: false,
    trimValues: false,
  });

  // 1. Shared strings table
  const sharedStrings: string[] = [];
  const ssFile = zip.file("xl/sharedStrings.xml");
  if (ssFile) {
    const ssParsed = xml.parse(await ssFile.async("string")) as {
      sst?: { si?: unknown };
    };
    for (const si of toArr(ssParsed?.sst?.si)) {
      sharedStrings.push(extractXmlText(si));
    }
  }

  // 2. Workbook relationships (rId -> target path)
  const relMap = new Map<string, string>();
  const relsFile = zip.file("xl/_rels/workbook.xml.rels");
  if (relsFile) {
    const relsParsed = xml.parse(await relsFile.async("string")) as {
      Relationships?: { Relationship?: unknown };
    };
    for (const rel of toArr(relsParsed?.Relationships?.Relationship)) {
      const r = rel as Record<string, unknown>;
      const id = String(r["@_Id"] || "");
      const target = String(r["@_Target"] || "");
      if (id && target) {
        const cleanTarget = target.replace(/^\/+/, "");
        relMap.set(
          id,
          cleanTarget.startsWith("xl/") ? cleanTarget : `xl/${cleanTarget}`
        );
      }
    }
  }

  // 3. Sheet definitions
  const wbFile = zip.file("xl/workbook.xml");
  const sheetDefs: Array<{ name: string; path: string }> = [];
  if (wbFile) {
    const wbParsed = xml.parse(await wbFile.async("string")) as {
      workbook?: { sheets?: { sheet?: unknown } };
    };
    const sheets = toArr(wbParsed?.workbook?.sheets?.sheet);
    sheets.forEach((s, i) => {
      const rec = s as Record<string, unknown>;
      const name = String(rec["@_name"] || `Sheet${i + 1}`);
      const rid = String(rec["@_r:id"] || rec["@_id"] || "");
      const targetPath = relMap.get(rid) || `xl/worksheets/sheet${i + 1}.xml`;
      sheetDefs.push({ name, path: targetPath });
    });
  }

  const parsedSheets: Array<{ name: string; rows: string[][] }> = [];
  for (const def of sheetDefs.slice(0, 30)) {
    const sheetFile = zip.file(def.path);
    if (!sheetFile) continue;
    const sheetParsed = xml.parse(await sheetFile.async("string")) as {
      worksheet?: { sheetData?: { row?: unknown } };
    };
    const rawRows = toArr(sheetParsed?.worksheet?.sheetData?.row);
    const rows: string[][] = [];

    for (const rawRow of rawRows.slice(0, 20_000)) {
      const rObj = rawRow as Record<string, unknown>;
      const cells = toArr(rObj.c);
      const outRow: string[] = [];
      for (const c of cells) {
        const cObj = c as Record<string, unknown>;
        const ref = String(cObj["@_r"] || "");
        const colIdx = ref ? colLettersToIndex(ref) : outRow.length;
        const cellType = String(cObj["@_t"] || "");
        let val = "";
        if (cellType === "s") {
          const idx = Number(cObj.v ?? -1);
          val = idx >= 0 && idx < sharedStrings.length ? sharedStrings[idx] : "";
        } else if (cellType === "inlineStr") {
          val = extractXmlText(cObj.is);
        } else if (cellType === "b") {
          val = String(cObj.v) === "1" ? "TRUE" : "FALSE";
        } else if (cObj.v !== undefined && cObj.v !== null) {
          val = String(cObj.v);
        }
        if (colIdx >= 0 && colIdx < 200) {
          while (outRow.length < colIdx) outRow.push("");
          outRow[colIdx] = val;
        }
      }
      rows.push(outRow);
    }
    parsedSheets.push({ name: def.name, rows });
  }

  return { sheets: parsedSheets };
}

function formatIpynbAsMarkdown(raw: string): string {
  try {
    const nb = JSON.parse(raw) as {
      cells?: Array<{
        cell_type?: string;
        source?: string | string[];
        outputs?: Array<{
          text?: string | string[];
          data?: { "text/plain"?: string | string[] };
        }>;
      }>;
    };
    if (!Array.isArray(nb.cells)) return raw;
    return nb.cells
      .map((cell, idx) => {
        const src = Array.isArray(cell.source)
          ? cell.source.join("")
          : String(cell.source ?? "");
        if (cell.cell_type === "markdown") {
          return `<!-- Cell ${idx + 1} (markdown) -->\n${src.trim()}`;
        }
        const outParts = (cell.outputs ?? [])
          .map((o) => {
            const t = o.text ?? o.data?.["text/plain"];
            return Array.isArray(t) ? t.join("") : String(t ?? "");
          })
          .filter(Boolean)
          .join("\n")
          .slice(0, 1500);
        return [
          `<!-- Cell ${idx + 1} (code) -->`,
          "```python",
          src.trimEnd(),
          "```",
          outParts ? `Output:\n\`\`\`\n${outParts.trimEnd()}\n\`\`\`` : "",
        ]
          .filter(Boolean)
          .join("\n");
      })
      .join("\n\n");
  } catch {
    return raw;
  }
}

export interface ExtractedWorkspaceContent {
  text: string;
  pages?: string[];
  slides?: string[];
  sheets?: Array<{ name: string; rows: string[][] }>;
  metadata: WorkspaceFileMetadata;
}

export async function extractWorkspaceFileContent(opts: {
  filePath: string;
  kind: WorkspaceFileKind;
  ext: string;
  originalName: string;
  language?: string;
}): Promise<ExtractedWorkspaceContent> {
  const { filePath, kind, ext, originalName, language } = opts;
  const buffer = fs.readFileSync(filePath);

  if (kind === "image" || kind === "audio") {
    return { text: "", metadata: {} };
  }

  if (kind === "pdf") {
    const { extractText } = await import("unpdf");
    const res = await extractText(new Uint8Array(buffer), { mergePages: false });
    const pages = Array.isArray(res.text)
      ? res.text.map((p) => String(p || "").trim())
      : [String(res.text || "").trim()];
    const joined = pages.join("\n\n");
    return {
      text: joined,
      pages,
      metadata: { pageCount: pages.length, charCount: joined.length },
    };
  }

  if (ext === "docx") {
    const res = await mammoth.extractRawText({ buffer });
    const text = res.value.trim();
    return {
      text,
      metadata: {
        lineCount: text ? text.split("\n").length : 0,
        charCount: text.length,
      },
    };
  }

  if (ext === "xlsx") {
    const parsed = await parseXlsxBuffer(buffer);
    const totalRows = parsed.sheets.reduce((sum, s) => sum + s.rows.length, 0);
    const preview = parsed.sheets
      .map((s) => {
        const lines = s.rows.slice(0, 50).map((r) => r.join("\t"));
        return `### Sheet: ${s.name} (${s.rows.length} rows)\n${lines.join("\n")}`;
      })
      .join("\n\n");
    return {
      text: preview,
      sheets: parsed.sheets,
      metadata: {
        sheetNames: parsed.sheets.map((s) => s.name),
        rowCount: totalRows,
        charCount: preview.length,
      },
    };
  }

  if (ext === "csv" || ext === "tsv") {
    const raw = buffer.toString("utf8");
    const delimiter = ext === "tsv" ? "\t" : ",";
    const rows = parseCsvText(raw, delimiter);
    return {
      text: raw,
      sheets: [{ name: path.basename(originalName, `.${ext}`), rows }],
      metadata: {
        sheetNames: [path.basename(originalName, `.${ext}`)],
        rowCount: rows.length,
        lineCount: raw.split("\n").length,
        charCount: raw.length,
      },
    };
  }

  if (ext === "pptx") {
    const parsed = await pptxAdapter.parse(buffer, originalName);
    const slides = parsed.sections.map((s) =>
      `${s.heading ? `# ${s.heading}\n` : ""}${s.plainText}${s.notes ? `\n\n[Speaker Notes]\n${s.notes}` : ""}`.trim()
    );
    const text = slides.join("\n\n---\n\n");
    return {
      text,
      slides,
      metadata: { slideCount: slides.length, charCount: text.length },
    };
  }

  if (ext === "epub") {
    const parsed = await epubAdapter.parse(buffer, originalName);
    const pages = parsed.sections.map((s) =>
      `${s.heading ? `# ${s.heading}\n` : ""}${s.plainText}`.trim()
    );
    const text = pages.join("\n\n");
    return {
      text,
      pages,
      metadata: { pageCount: pages.length, charCount: text.length },
    };
  }

  if (ext === "html" || ext === "htm") {
    const parsed = await htmlAdapter.parse(buffer, originalName);
    const text = parsed.sections.map((s) => s.plainText).join("\n\n").trim();
    return {
      text,
      metadata: {
        language: "html",
        lineCount: text ? text.split("\n").length : 0,
        charCount: text.length,
      },
    };
  }

  const rawText = buffer.toString("utf8");
  const text = ext === "ipynb" ? formatIpynbAsMarkdown(rawText) : rawText;
  return {
    text,
    metadata: {
      language,
      lineCount: text ? text.split("\n").length : 0,
      charCount: text.length,
    },
  };
}
