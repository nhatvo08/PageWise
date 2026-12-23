import fs from "fs";
import path from "path";
import JSZip from "jszip";
import { getDataDir } from "@/db";
import { createId } from "@/lib/utils";
import type { ChatGeneratedFilePart } from "./types";

export {
  buildDocxBufferFromMarkdown,
  buildPptxBufferFromSlides,
  buildXlsxBufferFromSheets,
  parseMarkdownToSlides,
  type DeckTheme,
  type SlideDefinition,
} from "./file-generation-office";
export {
  buildEpubBufferFromChapters,
  buildIcsCalendarBuffer,
  buildLatexDocument,
  buildPdfBufferFromMarkdown,
  buildRtfBufferFromMarkdown,
  type CalendarEventInput,
  type EpubChapterInput,
} from "./file-generation-docs";

export const MAX_GENERATED_FILE_BYTES = 15 * 1024 * 1024;
const SAFE_GENERATED_NAME_RE = /^[a-zA-Z0-9_-]+\.[a-zA-Z0-9]+$/;

const FORMAT_MIME: Record<string, { ext: string; mediaType: string; language?: string }> = {
  md: { ext: "md", mediaType: "text/markdown; charset=utf-8", language: "markdown" },
  html: { ext: "html", mediaType: "text/html; charset=utf-8", language: "html" },
  htm: { ext: "htm", mediaType: "text/html; charset=utf-8", language: "html" },
  svg: { ext: "svg", mediaType: "image/svg+xml; charset=utf-8", language: "svg" },
  csv: { ext: "csv", mediaType: "text/csv; charset=utf-8", language: "csv" },
  tsv: { ext: "tsv", mediaType: "text/tab-separated-values; charset=utf-8", language: "csv" },
  json: { ext: "json", mediaType: "application/json; charset=utf-8", language: "json" },
  txt: { ext: "txt", mediaType: "text/plain; charset=utf-8" },
  ts: { ext: "ts", mediaType: "text/typescript; charset=utf-8", language: "typescript" },
  tsx: { ext: "tsx", mediaType: "text/typescript; charset=utf-8", language: "tsx" },
  js: { ext: "js", mediaType: "text/javascript; charset=utf-8", language: "javascript" },
  jsx: { ext: "jsx", mediaType: "text/javascript; charset=utf-8", language: "jsx" },
  py: { ext: "py", mediaType: "text/x-python; charset=utf-8", language: "python" },
  sql: { ext: "sql", mediaType: "application/sql; charset=utf-8", language: "sql" },
  css: { ext: "css", mediaType: "text/css; charset=utf-8", language: "css" },
  xml: { ext: "xml", mediaType: "application/xml; charset=utf-8", language: "xml" },
  yaml: { ext: "yaml", mediaType: "application/yaml; charset=utf-8", language: "yaml" },
  yml: { ext: "yml", mediaType: "application/yaml; charset=utf-8", language: "yaml" },
  toml: { ext: "toml", mediaType: "application/toml; charset=utf-8", language: "toml" },
  sh: { ext: "sh", mediaType: "text/x-shellscript; charset=utf-8", language: "bash" },
  tex: { ext: "tex", mediaType: "application/x-tex; charset=utf-8", language: "latex" },
  mmd: { ext: "mmd", mediaType: "text/plain; charset=utf-8", language: "mermaid" },
  ics: { ext: "ics", mediaType: "text/calendar; charset=utf-8", language: "text" },
  rtf: { ext: "rtf", mediaType: "application/rtf", language: "markdown" },
  pdf: { ext: "pdf", mediaType: "application/pdf" },
  epub: { ext: "epub", mediaType: "application/epub+zip" },
  docx: {
    ext: "docx",
    mediaType:
      "application/vnd.openxmlformats-officedocument.wordprocessingml.document",
  },
  xlsx: {
    ext: "xlsx",
    mediaType:
      "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
  },
  pptx: {
    ext: "pptx",
    mediaType:
      "application/vnd.openxmlformats-officedocument.presentationml.presentation",
  },
  zip: { ext: "zip", mediaType: "application/zip" },
};

export function getChatGeneratedDir(): string {
  const dir = path.join(getDataDir(), "chat-generated");
  fs.mkdirSync(dir, { recursive: true });
  return dir;
}

export function resolveGeneratedFile(
  storedFileName: string
): { filePath: string; mediaType: string } | null {
  const clean = storedFileName.trim();
  if (!SAFE_GENERATED_NAME_RE.test(clean)) return null;
  const dir = getChatGeneratedDir();
  const full = path.resolve(dir, clean);
  const rel = path.relative(dir, full);
  if (rel.startsWith("..") || path.isAbsolute(rel)) return null;
  try {
    if (!fs.statSync(full).isFile()) return null;
  } catch {
    return null;
  }
  const ext = path.extname(clean).replace(/^\./, "").toLowerCase();
  const mediaType = FORMAT_MIME[ext]?.mediaType ?? "application/octet-stream";
  return { filePath: full, mediaType };
}

export async function buildZipBufferFromEntries(
  entries: Array<{ path: string; content: string }>
): Promise<Buffer> {
  const zip = new JSZip();
  for (const entry of entries.slice(0, 80)) {
    const cleanPath = entry.path
      .replace(/\\/g, "/")
      .replace(/^\/+/, "")
      .split("/")
      .filter((s) => s && s !== "." && s !== "..")
      .join("/");
    if (!cleanPath) continue;
    zip.file(cleanPath, entry.content);
  }
  return zip.generateAsync({ type: "nodebuffer" });
}

export function saveGeneratedFileBuffer(opts: {
  fileName: string;
  buffer: Buffer;
  previewContent?: string;
  language?: string;
}): ChatGeneratedFilePart {
  if (opts.buffer.length === 0) {
    throw new Error("Generated file is empty");
  }
  if (opts.buffer.length > MAX_GENERATED_FILE_BYTES) {
    throw new Error("Generated file exceeds 15 MB limit");
  }

  const cleanFileName = path
    .basename(opts.fileName || "output.txt")
    .replace(/[<>:"/\\|?*\x00-\x1f]/g, "_")
    .slice(0, 140);
  const rawExt = path.extname(cleanFileName).replace(/^\./, "").toLowerCase();
  const fmt = FORMAT_MIME[rawExt] ?? {
    ext: rawExt && /^[a-z0-9]{1,8}$/.test(rawExt) ? rawExt : "txt",
    mediaType: "text/plain; charset=utf-8",
  };

  const id = createId("gen");
  const storedFileName = `${id}.${fmt.ext}`;
  const fullPath = path.join(getChatGeneratedDir(), storedFileName);
  fs.writeFileSync(fullPath, opts.buffer);

  return {
    type: "generated-file",
    id,
    fileName: cleanFileName,
    storedFileName,
    mediaType: fmt.mediaType,
    size: opts.buffer.length,
    url: `/api/chat/generated-files/${storedFileName}?downloadName=${encodeURIComponent(cleanFileName)}`,
    previewContent: opts.previewContent && opts.previewContent.length <= 300_000 ? opts.previewContent : undefined,
    language: opts.language ?? fmt.language,
  };
}
