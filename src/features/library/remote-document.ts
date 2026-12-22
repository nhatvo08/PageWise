import { detectFileType, type SupportedFileType } from "@/lib/adapters";
import { convertSubtitleBufferToMarkdown } from "@/lib/adapters/media";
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
  const stem = name.replace(/\.(?:pdf|mdx?|markdown|txt|docx|pptx|epub|html?|srt|vtt)$/i, "")
    .normalize().replace(/[^\p{L}\p{M}\p{N}_. -]+/gu, "_").slice(0, 120).trim();
  return (stem || "Document") + "." + fileType;
}

function decodeText(bytes: Buffer, contentType: string) {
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
  return null;
}

export function readRemoteDocument(url: URL, headers: Headers, bytes: Buffer): RemoteDocument | null {
  const name = remoteName(url, headers);
  const contentType = headers.get("content-type") || "";
  const mime = contentType.split(";")[0].trim().toLowerCase();
  const generic = !mime || mime === "application/octet-stream";
  const byName = detectFileType(name);
  const asFile = (fileType: SupportedFileType, buffer = bytes) => ({
    fileName: documentName(name, fileType), fileType, buffer,
  });

  if (bytes.subarray(0, 5).toString() === "%PDF-") return asFile("pdf");
  if (bytes.subarray(0, 4).toString() === "PK\x03\x04") {
    const format = documentFormatRegistry.list().find((fmt) => fmt.mimeTypes.includes(mime));
    const type = format?.id || byName;
    if (type === "epub" || type === "docx" || type === "pptx") return asFile(type);
    return null;
  }

  const markup = ["text/html", "application/xhtml+xml", "application/xml", "text/xml"].includes(mime);
  const textType = ["text/plain", "text/markdown", "text/x-markdown", "text/vtt",
    "application/x-subrip", "text/csv", "text/tab-separated-values"].includes(mime);
  if (!generic && !markup && !textType) return null;
  const text = decodeText(bytes, contentType);
  if (!text?.trim() || Array.from(text.slice(0, 4096)).some((ch) => ch < " " && !/\s/.test(ch))) return null;
  const buffer = Buffer.from(text);
  if (markup || ((generic || mime === "text/plain") &&
    /<(?:!doctype\s+html|html|body|head|article|main|section|h1|p)\b/i.test(text.slice(0, 2048)))) {
    return asFile("html", buffer);
  }
  if (mime === "text/vtt" || mime === "application/x-subrip" || /\.(srt|vtt)$/i.test(name)) {
    const converted = convertSubtitleBufferToMarkdown(buffer, name);
    return converted.cueCount ? asFile("md", Buffer.from(converted.markdown)) : null;
  }
  if (generic && byName !== "md" && byName !== "txt") return null;
  return asFile(byName === "txt" || mime === "text/csv" || mime === "text/tab-separated-values"
    ? "txt" : "md", buffer);
}
