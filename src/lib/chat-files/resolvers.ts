import fs from "fs";
import path from "path";
import { getDataDir } from "@/db";

const SAFE_GENERATED_NAME_RE = /^[a-zA-Z0-9_-]+\.[a-zA-Z0-9]+$/;
const SAFE_ATTACHMENT_NAME_RE = /^[a-zA-Z0-9_-]+\.[a-zA-Z0-9]+$/;

export const GENERATED_FORMAT_MIME: Record<
  string,
  { ext: string; mediaType: string; language?: string }
> = {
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

export const ATTACHMENT_EXT_FALLBACK_MIME: Record<string, string> = {
  ".png": "image/png",
  ".jpg": "image/jpeg",
  ".jpeg": "image/jpeg",
  ".webp": "image/webp",
  ".gif": "image/gif",
  ".pdf": "application/pdf",
  ".mp3": "audio/mpeg",
  ".wav": "audio/wav",
  ".webm": "audio/webm",
  ".ogg": "audio/ogg",
  ".txt": "text/plain",
  ".md": "text/markdown",
  ".csv": "text/csv",
  ".json": "application/json",
  ".docx":
    "application/vnd.openxmlformats-officedocument.wordprocessingml.document",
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
  const mediaType = GENERATED_FORMAT_MIME[ext]?.mediaType ?? "application/octet-stream";
  return { filePath: full, mediaType };
}

export function getChatAttachmentsDir(): string {
  const dir = path.join(getDataDir(), "chat-attachments");
  fs.mkdirSync(dir, { recursive: true });
  return dir;
}

export function resolveChatAttachmentFile(
  storedFileName: string
): { filePath: string; mediaType: string } | null {
  const clean = storedFileName.trim();
  if (!SAFE_ATTACHMENT_NAME_RE.test(clean)) return null;
  const dir = getChatAttachmentsDir();
  const full = path.resolve(dir, clean);
  const rel = path.relative(dir, full);
  if (rel.startsWith("..") || path.isAbsolute(rel)) return null;
  try {
    if (!fs.statSync(full).isFile()) return null;
  } catch {
    return null;
  }
  const ext = path.extname(clean).toLowerCase();
  const mediaType = ATTACHMENT_EXT_FALLBACK_MIME[ext] || "application/octet-stream";
  return { filePath: full, mediaType };
}
