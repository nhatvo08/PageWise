import path from "path";
import { parseDocumentBuffer } from "@/lib/adapters";
import type {
  NoteAttachmentKind,
  NoteAttachmentMetadata,
  NoteAttachmentSlidePreview,
  NoteAttachmentTablePreview,
} from "@/contracts";

const CODE_EXTENSIONS: Record<string, string> = {
  ".ts": "typescript",
  ".tsx": "tsx",
  ".js": "javascript",
  ".jsx": "jsx",
  ".mjs": "javascript",
  ".cjs": "javascript",
  ".py": "python",
  ".json": "json",
  ".yaml": "yaml",
  ".yml": "yaml",
  ".toml": "toml",
  ".sql": "sql",
  ".css": "css",
  ".scss": "scss",
  ".sh": "bash",
  ".ps1": "powershell",
  ".java": "java",
  ".kt": "kotlin",
  ".go": "go",
  ".rs": "rust",
  ".c": "c",
  ".h": "c",
  ".cpp": "cpp",
  ".hpp": "cpp",
  ".cs": "csharp",
  ".php": "php",
  ".rb": "ruby",
  ".swift": "swift",
  ".xml": "xml",
  ".r": "r",
};

const MIME_BY_EXT: Record<string, string> = {
  ".pdf": "application/pdf",
  ".docx": "application/vnd.openxmlformats-officedocument.wordprocessingml.document",
  ".pptx": "application/vnd.openxmlformats-officedocument.presentationml.presentation",
  ".xlsx": "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
  ".xls": "application/vnd.ms-excel",
  ".csv": "text/csv; charset=utf-8",
  ".tsv": "text/tab-separated-values; charset=utf-8",
  ".md": "text/markdown; charset=utf-8",
  ".markdown": "text/markdown; charset=utf-8",
  ".txt": "text/plain; charset=utf-8",
  ".html": "text/html; charset=utf-8",
  ".htm": "text/html; charset=utf-8",
  ".epub": "application/epub+zip",
  ".png": "image/png",
  ".jpg": "image/jpeg",
  ".jpeg": "image/jpeg",
  ".webp": "image/webp",
  ".gif": "image/gif",
  ".svg": "image/svg+xml",
  ".mp3": "audio/mpeg",
  ".wav": "audio/wav",
  ".m4a": "audio/mp4",
  ".ogg": "audio/ogg",
  ".flac": "audio/flac",
  ".mp4": "video/mp4",
  ".webm": "video/webm",
  ".mov": "video/quicktime",
  ".json": "application/json; charset=utf-8",
};

const IMAGE_EXTS = new Set([".png", ".jpg", ".jpeg", ".webp", ".gif", ".svg"]);
const AUDIO_EXTS = new Set([".mp3", ".wav", ".m4a", ".ogg", ".flac"]);
const VIDEO_EXTS = new Set([".mp4", ".webm", ".mov"]);
const SPREADSHEET_EXTS = new Set([".xlsx", ".xls", ".csv", ".tsv"]);

export function detectAttachmentKind(
  fileName: string,
  mimeType = ""
): { fileKind: NoteAttachmentKind; ext: string; mimeType: string; language?: string } {
  const ext = path.extname(fileName || "").toLowerCase();
  const safeMime =
    MIME_BY_EXT[ext] ||
    (mimeType && mimeType.trim() ? mimeType.trim() : "application/octet-stream");

  if (ext === ".pdf" || safeMime === "application/pdf") {
    return { fileKind: "pdf", ext: ".pdf", mimeType: "application/pdf" };
  }
  if (ext === ".docx") {
    return { fileKind: "docx", ext, mimeType: safeMime };
  }
  if (ext === ".pptx") {
    return { fileKind: "pptx", ext, mimeType: safeMime };
  }
  if (SPREADSHEET_EXTS.has(ext)) {
    return { fileKind: "spreadsheet", ext, mimeType: safeMime };
  }
  if (ext === ".md" || ext === ".markdown" || ext === ".mdx") {
    return { fileKind: "markdown", ext, mimeType: "text/markdown; charset=utf-8" };
  }
  if (ext === ".html" || ext === ".htm") {
    return { fileKind: "html", ext, mimeType: "text/html; charset=utf-8" };
  }
  if (ext === ".epub") {
    return { fileKind: "epub", ext, mimeType: "application/epub+zip" };
  }
  if (IMAGE_EXTS.has(ext) || safeMime.startsWith("image/")) {
    return { fileKind: "image", ext: ext || ".png", mimeType: safeMime };
  }
  if (AUDIO_EXTS.has(ext) || safeMime.startsWith("audio/")) {
    return { fileKind: "audio", ext: ext || ".mp3", mimeType: safeMime };
  }
  if (VIDEO_EXTS.has(ext) || safeMime.startsWith("video/")) {
    return { fileKind: "video", ext: ext || ".mp4", mimeType: safeMime };
  }
  if (CODE_EXTENSIONS[ext]) {
    return {
      fileKind: "code",
      ext,
      mimeType: "text/plain; charset=utf-8",
      language: CODE_EXTENSIONS[ext],
    };
  }
  if (ext === ".txt" || ext === ".log" || safeMime.startsWith("text/")) {
    return { fileKind: "text", ext: ext || ".txt", mimeType: "text/plain; charset=utf-8" };
  }
  return { fileKind: "file", ext: ext || ".bin", mimeType: safeMime };
}

function countWords(text: string): number {
  const trimmed = text.trim();
  if (!trimmed) return 0;
  return trimmed.split(/\s+/).length;
}

function buildExcerpt(text: string, maxChars = 320): string {
  const collapsed = text
    .replace(/^#+\s+/gm, "")
    .replace(/\s+/g, " ")
    .trim();
  if (collapsed.length <= maxChars) return collapsed;
  return `${collapsed.slice(0, maxChars).trimEnd()}…`;
}

function parseCsvTables(raw: string, sheetName: string, delimiter = ","): NoteAttachmentTablePreview[] {
  const lines = raw.replace(/\r\n/g, "\n").split("\n").filter((l) => l.trim().length > 0);
  if (lines.length === 0) return [];

  const parseLine = (line: string): string[] => {
    const cells: string[] = [];
    let cur = "";
    let inQuotes = false;
    for (let i = 0; i < line.length; i++) {
      const ch = line[i];
      if (ch === '"') {
        if (inQuotes && line[i + 1] === '"') {
          cur += '"';
          i++;
        } else {
          inQuotes = !inQuotes;
        }
      } else if (ch === delimiter && !inQuotes) {
        cells.push(cur.trim());
        cur = "";
      } else {
        cur += ch;
      }
    }
    cells.push(cur.trim());
    return cells;
  };

  const headers = parseLine(lines[0]).slice(0, 20);
  const rows = lines.slice(1, 51).map((line) => parseLine(line).slice(0, 20));
  return [
    {
      name: sheetName,
      headers,
      rows,
      totalRows: Math.max(0, lines.length - 1),
    },
  ];
}

function extractTablesFromMarkdownSections(
  sections: Array<{ unitLabel: string; heading?: string; content: string }>
): NoteAttachmentTablePreview[] {
  const tables: NoteAttachmentTablePreview[] = [];
  for (const sec of sections.slice(0, 6)) {
    const lines = sec.content
      .split("\n")
      .map((l) => l.trim())
      .filter((l) => l.startsWith("|") && l.endsWith("|"));
    if (lines.length < 2) continue;
    const parseRow = (row: string) =>
      row
        .slice(1, -1)
        .split("|")
        .map((c) => c.trim());
    const headers = parseRow(lines[0]).slice(0, 20);
    const dataLines = lines.slice(2, 52);
    tables.push({
      name: sec.heading || sec.unitLabel || `Sheet ${tables.length + 1}`,
      headers,
      rows: dataLines.map((l) => parseRow(l).slice(0, 20)),
      totalRows: Math.max(0, lines.length - 2),
    });
  }
  return tables;
}

export async function extractAttachmentPreview(
  buffer: Buffer,
  fileName: string,
  fileKind: NoteAttachmentKind,
  language?: string
): Promise<{ metadata: NoteAttachmentMetadata; extractedText: string }> {
  const metadata: NoteAttachmentMetadata = {};
  if (language) metadata.language = language;

  // Lightweight direct parsing for text/code/markdown/csv
  if (fileKind === "code" || fileKind === "markdown" || fileKind === "text") {
    const text = buffer.toString("utf8");
    const lines = text.split(/\r?\n/);
    metadata.lineCount = lines.length;
    metadata.wordCount = countWords(text);
    metadata.previewExcerpt = buildExcerpt(text, 280);
    metadata.previewText = text.slice(0, 12_000);
    return { metadata, extractedText: text.slice(0, 80_000) };
  }

  if (fileKind === "spreadsheet" && /\.(csv|tsv)$/i.test(fileName)) {
    const text = buffer.toString("utf8");
    const delim = /\.tsv$/i.test(fileName) ? "\t" : ",";
    const tables = parseCsvTables(text, path.basename(fileName), delim);
    metadata.sheetNames = tables.map((t) => t.name);
    metadata.previewTables = tables;
    metadata.lineCount = text.split(/\r?\n/).length;
    metadata.previewExcerpt = tables[0]
      ? `${tables[0].headers.slice(0, 5).join(" · ")} (${tables[0].totalRows} rows)`
      : buildExcerpt(text, 240);
    return { metadata, extractedText: text.slice(0, 80_000) };
  }

  if (fileKind === "image" || fileKind === "audio" || fileKind === "video") {
    return { metadata, extractedText: "" };
  }

  // Rich document formats: reuse PageWise battle-tested adapters
  try {
    const parsed = await parseDocumentBuffer(buffer, fileName);
    const sections = parsed.sections || [];
    const combinedText = sections
      .map((s) => {
        const heading = s.heading || s.unitLabel;
        return `${heading ? `## ${heading}\n` : ""}${s.plainText || s.content}`;
      })
      .join("\n\n")
      .trim();

    metadata.wordCount = countWords(combinedText);
    metadata.previewExcerpt = buildExcerpt(combinedText, 320);

    if (fileKind === "pdf") {
      metadata.pageCount = parsed.totalUnits || sections.length || 1;
      metadata.previewText = combinedText.slice(0, 10_000);
    } else if (fileKind === "pptx") {
      metadata.slideCount = sections.length || parsed.totalUnits || 0;
      const slides: NoteAttachmentSlidePreview[] = sections.slice(0, 30).map((s, idx) => ({
        index: idx + 1,
        title: s.heading || s.unitLabel || `Slide ${idx + 1}`,
        body: (s.plainText || s.content).slice(0, 1800),
      }));
      metadata.previewSlides = slides;
      metadata.previewText = combinedText.slice(0, 10_000);
    } else if (fileKind === "spreadsheet") {
      const tables = extractTablesFromMarkdownSections(sections);
      metadata.sheetNames =
        tables.length > 0
          ? tables.map((t) => t.name)
          : sections.map((s) => s.heading || s.unitLabel);
      metadata.previewTables = tables;
      metadata.previewText = combinedText.slice(0, 8_000);
    } else {
      metadata.pageCount = sections.length || parsed.totalUnits || 1;
      metadata.previewText = combinedText.slice(0, 12_000);
    }

    return {
      metadata,
      extractedText: combinedText.slice(0, 80_000),
    };
  } catch {
    return { metadata, extractedText: "" };
  }
}
