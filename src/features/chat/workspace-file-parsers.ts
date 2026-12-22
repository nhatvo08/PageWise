import fs from "fs";
import path from "path";
import JSZip from "jszip";
import { XMLParser } from "fast-xml-parser";
import mammoth from "mammoth";
import { assertSafeZipArchive } from "@/lib/adapters/zip-safety";
import { pptxAdapter } from "@/lib/adapters/pptx";
import { epubAdapter } from "@/lib/adapters/epub";
import { htmlAdapter } from "@/lib/adapters/html";

export type WorkspaceFileKind =
  | "image"
  | "pdf"
  | "audio"
  | "spreadsheet"
  | "presentation"
  | "ebook"
  | "document"
  | "code"
  | "data";

export interface WorkspaceFileMetadata {
  language?: string;
  lineCount?: number;
  pageCount?: number;
  slideCount?: number;
  sheetNames?: string[];
  rowCount?: number;
  charCount?: number;
}

export interface ClassifiedWorkspaceFile {
  ext: string; // without leading dot
  mediaType: string;
  kind: WorkspaceFileKind;
  language?: string;
}

const IGNORED_SEGMENTS = new Set([
  "node_modules",
  ".git",
  ".svn",
  ".hg",
  ".next",
  ".nuxt",
  ".svelte-kit",
  ".turbo",
  ".cache",
  "dist",
  "build",
  "out",
  "coverage",
  "__pycache__",
  ".venv",
  "venv",
  ".pytest_cache",
  ".mypy_cache",
  "target",
  ".idea",
  ".vscode",
]);

const IGNORED_FILENAMES = new Set([
  ".ds_store",
  "thumbs.db",
  "desktop.ini",
  "package-lock.json",
  "yarn.lock",
  "pnpm-lock.yaml",
]);

export function shouldIgnoreWorkspacePath(relativePath: string): boolean {
  const normalized = relativePath.replace(/\\/g, "/").replace(/^\/+/, "");
  if (!normalized) return true;
  const segments = normalized.split("/").filter(Boolean);
  if (segments.length === 0) return true;
  for (let i = 0; i < segments.length; i++) {
    const seg = segments[i];
    const lower = seg.toLowerCase();
    if (i < segments.length - 1 && IGNORED_SEGMENTS.has(lower)) return true;
    if (lower === "__macosx") return true;
  }
  const base = segments[segments.length - 1].toLowerCase();
  if (IGNORED_FILENAMES.has(base)) return true;
  return false;
}

const EXT_TABLE: Record<string, ClassifiedWorkspaceFile> = {
  // Images
  ".png": { ext: "png", mediaType: "image/png", kind: "image" },
  ".jpg": { ext: "jpg", mediaType: "image/jpeg", kind: "image" },
  ".jpeg": { ext: "jpg", mediaType: "image/jpeg", kind: "image" },
  ".webp": { ext: "webp", mediaType: "image/webp", kind: "image" },
  ".gif": { ext: "gif", mediaType: "image/gif", kind: "image" },
  // PDF & Audio
  ".pdf": { ext: "pdf", mediaType: "application/pdf", kind: "pdf" },
  ".mp3": { ext: "mp3", mediaType: "audio/mpeg", kind: "audio" },
  ".wav": { ext: "wav", mediaType: "audio/wav", kind: "audio" },
  ".webm": { ext: "webm", mediaType: "audio/webm", kind: "audio" },
  ".ogg": { ext: "ogg", mediaType: "audio/ogg", kind: "audio" },
  // Spreadsheets
  ".xlsx": {
    ext: "xlsx",
    mediaType:
      "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
    kind: "spreadsheet",
  },
  ".csv": { ext: "csv", mediaType: "text/csv", kind: "spreadsheet" },
  ".tsv": { ext: "tsv", mediaType: "text/tab-separated-values", kind: "spreadsheet" },
  // Presentations & Ebooks
  ".pptx": {
    ext: "pptx",
    mediaType:
      "application/vnd.openxmlformats-officedocument.presentationml.presentation",
    kind: "presentation",
  },
  ".epub": { ext: "epub", mediaType: "application/epub+zip", kind: "ebook" },
  // Documents
  ".docx": {
    ext: "docx",
    mediaType:
      "application/vnd.openxmlformats-officedocument.wordprocessingml.document",
    kind: "document",
  },
  ".html": { ext: "html", mediaType: "text/html", kind: "document", language: "html" },
  ".htm": { ext: "html", mediaType: "text/html", kind: "document", language: "html" },
  ".md": { ext: "md", mediaType: "text/markdown", kind: "document", language: "markdown" },
  ".markdown": { ext: "md", mediaType: "text/markdown", kind: "document", language: "markdown" },
  ".mdx": { ext: "mdx", mediaType: "text/markdown", kind: "document", language: "mdx" },
  ".txt": { ext: "txt", mediaType: "text/plain", kind: "document" },
  ".rst": { ext: "rst", mediaType: "text/plain", kind: "document" },
  ".tex": { ext: "tex", mediaType: "text/plain", kind: "document", language: "latex" },
  ".log": { ext: "log", mediaType: "text/plain", kind: "document" },
  // Structured data & config
  ".json": { ext: "json", mediaType: "application/json", kind: "data", language: "json" },
  ".jsonl": { ext: "jsonl", mediaType: "application/x-ndjson", kind: "data", language: "json" },
  ".xml": { ext: "xml", mediaType: "application/xml", kind: "data", language: "xml" },
  ".svg": { ext: "svg", mediaType: "image/svg+xml", kind: "data", language: "xml" },
  ".yaml": { ext: "yaml", mediaType: "application/yaml", kind: "data", language: "yaml" },
  ".yml": { ext: "yml", mediaType: "application/yaml", kind: "data", language: "yaml" },
  ".toml": { ext: "toml", mediaType: "application/toml", kind: "data", language: "toml" },
  ".sql": { ext: "sql", mediaType: "application/sql", kind: "data", language: "sql" },
  ".ipynb": { ext: "ipynb", mediaType: "application/x-ipynb+json", kind: "data", language: "python" },
  ".ini": { ext: "ini", mediaType: "text/plain", kind: "data", language: "ini" },
  ".cfg": { ext: "cfg", mediaType: "text/plain", kind: "data" },
  ".env": { ext: "env", mediaType: "text/plain", kind: "data" },
  // Code
  ".ts": { ext: "ts", mediaType: "text/typescript", kind: "code", language: "typescript" },
  ".tsx": { ext: "tsx", mediaType: "text/typescript", kind: "code", language: "tsx" },
  ".js": { ext: "js", mediaType: "text/javascript", kind: "code", language: "javascript" },
  ".jsx": { ext: "jsx", mediaType: "text/javascript", kind: "code", language: "jsx" },
  ".mjs": { ext: "mjs", mediaType: "text/javascript", kind: "code", language: "javascript" },
  ".cjs": { ext: "cjs", mediaType: "text/javascript", kind: "code", language: "javascript" },
  ".py": { ext: "py", mediaType: "text/x-python", kind: "code", language: "python" },
  ".java": { ext: "java", mediaType: "text/x-java", kind: "code", language: "java" },
  ".c": { ext: "c", mediaType: "text/x-c", kind: "code", language: "c" },
  ".h": { ext: "h", mediaType: "text/x-c", kind: "code", language: "c" },
  ".cpp": { ext: "cpp", mediaType: "text/x-c++", kind: "code", language: "cpp" },
  ".cc": { ext: "cc", mediaType: "text/x-c++", kind: "code", language: "cpp" },
  ".hpp": { ext: "hpp", mediaType: "text/x-c++", kind: "code", language: "cpp" },
  ".cs": { ext: "cs", mediaType: "text/x-csharp", kind: "code", language: "csharp" },
  ".go": { ext: "go", mediaType: "text/x-go", kind: "code", language: "go" },
  ".rs": { ext: "rs", mediaType: "text/x-rust", kind: "code", language: "rust" },
  ".php": { ext: "php", mediaType: "text/x-php", kind: "code", language: "php" },
  ".rb": { ext: "rb", mediaType: "text/x-ruby", kind: "code", language: "ruby" },
  ".swift": { ext: "swift", mediaType: "text/x-swift", kind: "code", language: "swift" },
  ".kt": { ext: "kt", mediaType: "text/x-kotlin", kind: "code", language: "kotlin" },
  ".scala": { ext: "scala", mediaType: "text/x-scala", kind: "code", language: "scala" },
  ".css": { ext: "css", mediaType: "text/css", kind: "code", language: "css" },
  ".scss": { ext: "scss", mediaType: "text/x-scss", kind: "code", language: "scss" },
  ".less": { ext: "less", mediaType: "text/x-less", kind: "code", language: "less" },
  ".sh": { ext: "sh", mediaType: "text/x-shellscript", kind: "code", language: "bash" },
  ".bash": { ext: "bash", mediaType: "text/x-shellscript", kind: "code", language: "bash" },
  ".zsh": { ext: "zsh", mediaType: "text/x-shellscript", kind: "code", language: "bash" },
  ".ps1": { ext: "ps1", mediaType: "text/plain", kind: "code", language: "powershell" },
  ".bat": { ext: "bat", mediaType: "text/plain", kind: "code", language: "batch" },
  ".vue": { ext: "vue", mediaType: "text/plain", kind: "code", language: "vue" },
  ".svelte": { ext: "svelte", mediaType: "text/plain", kind: "code", language: "svelte" },
  ".graphql": { ext: "graphql", mediaType: "text/plain", kind: "code", language: "graphql" },
  ".gql": { ext: "gql", mediaType: "text/plain", kind: "code", language: "graphql" },
  ".prisma": { ext: "prisma", mediaType: "text/plain", kind: "code", language: "prisma" },
  ".r": { ext: "r", mediaType: "text/plain", kind: "code", language: "r" },
  ".lua": { ext: "lua", mediaType: "text/plain", kind: "code", language: "lua" },
  ".dart": { ext: "dart", mediaType: "text/plain", kind: "code", language: "dart" },
};

const SPECIAL_BASENAMES: Record<string, ClassifiedWorkspaceFile> = {
  dockerfile: { ext: "dockerfile", mediaType: "text/plain", kind: "code", language: "dockerfile" },
  makefile: { ext: "makefile", mediaType: "text/plain", kind: "code", language: "makefile" },
  readme: { ext: "txt", mediaType: "text/plain", kind: "document" },
  license: { ext: "txt", mediaType: "text/plain", kind: "document" },
  ".gitignore": { ext: "txt", mediaType: "text/plain", kind: "data" },
};

export function isZipFileName(name: string, mimeType?: string): boolean {
  const ext = path.extname(name || "").toLowerCase();
  if (ext === ".zip") return true;
  const mime = (mimeType || "").toLowerCase();
  return mime === "application/zip" || mime === "application/x-zip-compressed";
}

export function classifyWorkspaceFile(
  originalName: string,
  mimeType?: string
): ClassifiedWorkspaceFile | null {
  const base = path.basename(originalName || "").toLowerCase();
  if (SPECIAL_BASENAMES[base]) return SPECIAL_BASENAMES[base];
  const ext = path.extname(base);
  if (ext && EXT_TABLE[ext]) return EXT_TABLE[ext];

  const mime = (mimeType || "").toLowerCase();
  if (mime.startsWith("image/")) {
    if (mime === "image/png") return EXT_TABLE[".png"];
    if (mime === "image/jpeg") return EXT_TABLE[".jpg"];
    if (mime === "image/webp") return EXT_TABLE[".webp"];
    if (mime === "image/gif") return EXT_TABLE[".gif"];
  }
  if (mime === "application/pdf") return EXT_TABLE[".pdf"];
  if (mime.startsWith("text/")) return EXT_TABLE[".txt"];
  if (mime === "application/json") return EXT_TABLE[".json"];
  return null;
}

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
