import { detectFileType, type SupportedFileType } from "@/lib/adapters";
import { convertSubtitleBufferToMarkdown } from "@/lib/adapters/media";
import { detectImageExtFromMagic } from "@/lib/adapters/web/media-archiver";
import { documentFormatRegistry } from "@/core";

export interface RemoteDocument {
  fileName: string;
  fileType: SupportedFileType;
  buffer: Buffer;
}

function decodeName(value: string) {
  try {
    return decodeURIComponent(value);
  } catch {
    return value;
  }
}

function remoteName(url: URL, headers: Headers) {
  const disposition = headers.get("content-disposition") || "";
  const encoded = /filename\*\s*=\s*UTF-8'[^']*'([^;]+)/i.exec(disposition);
  const plain = /filename\s*=\s*(?:"([^"]+)"|([^;]+))/i.exec(disposition);
  const path = url.pathname.split("/").filter(Boolean).pop();
  return decodeName(encoded?.[1] || plain?.[1] || plain?.[2] || path || "")
    .split(/[/\\]/).pop()?.trim() || url.hostname.replace(/^www\./, "");
}

export function documentName(name: string, fileType: SupportedFileType) {
  const stem = name.replace(/\.(?:pdf|mdx?|markdown|txt|docx|pptx|epub|xlsx|xls|csv|tsv|html?|srt|vtt|png|jpe?g|webp|gif|avif|json|ya?ml|xml)$/i, "")
    .normalize().replace(/[^\p{L}\p{M}\p{N}_. -]+/gu, "_").slice(0, 120).trim();
  const ext = fileType === "image" ? "png" : fileType === "code" ? "txt" : fileType;
  return (stem || "Document") + "." + ext;
}

function decodeText(bytes: Buffer, contentType: string, allowLossyUtf8: boolean) {
  const prefix = bytes.subarray(0, 4096).toString("latin1");
  const charset = /charset\s*=\s*["']?([\w.-]+)/i;
  const meta = prefix.match(/<meta\b[^>]*charset\s*=[^>]*>/i)?.[0] || "";
  const bom = prefix.startsWith("\xff\xfe") ? "utf-16le"
    : prefix.startsWith("\xfe\xff") ? "utf-16be"
    : prefix.startsWith("\xef\xbb\xbf") ? "utf-8" : "";
  for (const label of [bom, charset.exec(contentType)?.[1], charset.exec(meta)?.[1], "utf-8"]) {
    if (!label) continue;
    try {
      return new TextDecoder(label, { fatal: true }).decode(bytes);
    } catch {
      // Unknown or inconsistent labels can still have a valid UTF-8 body.
    }
  }
  if (allowLossyUtf8 && !bytes.subarray(0, 4096).includes(0)) {
    try {
      return new TextDecoder("utf-8", { fatal: false }).decode(bytes);
    } catch {
      return null;
    }
  }
  return null;
}

const CODE_MIMES = new Set([
  "application/json",
  "text/json",
  "application/javascript",
  "text/javascript",
  "application/x-yaml",
  "text/yaml",
  "text/x-python",
  "text/css",
]);

function decodeRemoteText(bytes: Buffer, mime: string, contentType: string, generic: boolean) {
  const markup = [
    "text/html",
    "application/xhtml+xml",
    "application/xml",
    "text/xml",
    "application/rss+xml",
    "application/atom+xml",
  ].includes(mime);
  const textType = [
    "text/plain",
    "text/markdown",
    "text/x-markdown",
    "text/vtt",
    "application/x-subrip",
    "text/csv",
    "text/tab-separated-values",
  ].includes(mime);
  const isCodeMime = CODE_MIMES.has(mime);

  if (!generic && !markup && !textType && !isCodeMime) return null;
  const text = decodeText(bytes, contentType, markup || textType || isCodeMime);
  if (!text?.trim() || text.slice(0, 4096).includes("\u0000")) return null;
  if (!markup && Array.from(text.slice(0, 4096)).some((ch) => ch < " " && !/\s/.test(ch))) return null;
  return { text, markup, isCodeMime };
}

export function readRemoteDocument(url: URL, headers: Headers, bytes: Buffer): RemoteDocument | null {
  const name = remoteName(url, headers);
  const contentType = headers.get("content-type") || "";
  const mime = contentType.split(";")[0].trim().toLowerCase();
  const generic = !mime || mime === "application/octet-stream";
  const byName = detectFileType(name);
  const asFile = (fileType: SupportedFileType, buffer = bytes, explicitName?: string) => ({
    fileName: explicitName || documentName(name, fileType), fileType, buffer,
  });

  if (bytes.subarray(0, 5).toString() === "%PDF-") return asFile("pdf");
  if (bytes.subarray(0, 4).toString() === "PK\x03\x04") {
    const format = documentFormatRegistry.list().find((fmt) => fmt.mimeTypes.includes(mime));
    const type = format?.id || byName;
    if (type === "epub" || type === "docx" || type === "pptx" || type === "xlsx") return asFile(type);
    return null;
  }

  // Valid raster images (validated strictly by magic bytes so corrupt payloads are rejected)
  const imageExt = detectImageExtFromMagic(bytes);
  if (imageExt && (mime.startsWith("image/") || generic || byName === "image")) {
    const stem = name.replace(/\.[^.]+$/, "").slice(0, 120) || "Image";
    return asFile("image", bytes, `${stem}.${imageExt}`);
  }

  const decoded = decodeRemoteText(bytes, mime, contentType, generic);
  if (!decoded) return null;
  const { text, markup, isCodeMime } = decoded;
  const buffer = Buffer.from(text);

  if (
    markup ||
    ((generic || mime === "text/plain") &&
      /<(?:!doctype\s+html|html|body|head|article|main|section|h1|p|rss|feed)\b/i.test(text.slice(0, 2048)))
  ) {
    return asFile("html", buffer);
  }
  if (mime === "text/vtt" || mime === "application/x-subrip" || /\.(srt|vtt)$/i.test(name)) {
    const converted = convertSubtitleBufferToMarkdown(buffer, name);
    return converted.cueCount ? asFile("md", Buffer.from(converted.markdown)) : null;
  }
  if (mime === "text/csv" || mime === "text/tab-separated-values") {
    return asFile("txt", buffer);
  }
  if (isCodeMime || byName === "code") {
    const safeFileName = name.includes(".") ? name.slice(0, 120) : `${name.slice(0, 110)}.json`;
    return asFile("code", buffer, safeFileName);
  }
  if (generic && byName !== "md" && byName !== "txt") return null;
  return asFile(byName === "txt" ? "txt" : "md", buffer);
}
