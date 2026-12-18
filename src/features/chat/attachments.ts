import fs from "fs";
import path from "path";
import mammoth from "mammoth";
import { getDataDir } from "@/db";
import { createId } from "@/lib/utils";
import type { ModelCapabilities } from "@/lib/ai/model-capabilities";
import type { ChatAttachmentItem } from "./types";

const MAX_ATTACHMENT_BYTES = 15 * 1024 * 1024;
const SAFE_FILENAME_RE = /^[a-zA-Z0-9_-]+\.[a-zA-Z0-9]+$/;

const ALLOWED_MIME_MAP: Record<
  string,
  { ext: string; kind: ChatAttachmentItem["kind"] }
> = {
  "image/png": { ext: "png", kind: "image" },
  "image/jpeg": { ext: "jpg", kind: "image" },
  "image/webp": { ext: "webp", kind: "image" },
  "image/gif": { ext: "gif", kind: "image" },
  "application/pdf": { ext: "pdf", kind: "pdf" },
  "audio/mpeg": { ext: "mp3", kind: "audio" },
  "audio/mp3": { ext: "mp3", kind: "audio" },
  "audio/wav": { ext: "wav", kind: "audio" },
  "audio/webm": { ext: "webm", kind: "audio" },
  "audio/ogg": { ext: "ogg", kind: "audio" },
  "text/plain": { ext: "txt", kind: "document" },
  "text/markdown": { ext: "md", kind: "document" },
  "text/csv": { ext: "csv", kind: "document" },
  "application/json": { ext: "json", kind: "document" },
  "application/vnd.openxmlformats-officedocument.wordprocessingml.document": {
    ext: "docx",
    kind: "document",
  },
};

const EXT_FALLBACK_MIME: Record<string, string> = {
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

export function getChatAttachmentsDir(): string {
  const dir = path.join(getDataDir(), "chat-attachments");
  fs.mkdirSync(dir, { recursive: true });
  return dir;
}

export function resolveChatAttachmentFile(
  storedFileName: string
): { filePath: string; mediaType: string } | null {
  const clean = storedFileName.trim();
  if (!SAFE_FILENAME_RE.test(clean)) return null;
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
  const mediaType = EXT_FALLBACK_MIME[ext] || "application/octet-stream";
  return { filePath: full, mediaType };
}

export function saveChatAttachmentBuffer(opts: {
  buffer: Buffer;
  originalName: string;
  mimeType?: string;
}): ChatAttachmentItem {
  if (opts.buffer.length === 0) {
    throw new Error("Attachment file is empty");
  }
  if (opts.buffer.length > MAX_ATTACHMENT_BYTES) {
    throw new Error("Attachment exceeds 15 MB limit");
  }

  const extLower = path.extname(opts.originalName || "").toLowerCase();
  const normalizedMime =
    (opts.mimeType && ALLOWED_MIME_MAP[opts.mimeType.toLowerCase()]
      ? opts.mimeType.toLowerCase()
      : EXT_FALLBACK_MIME[extLower]) || "";

  const meta = ALLOWED_MIME_MAP[normalizedMime];
  if (!meta) {
    throw new Error(
      `Unsupported attachment type: ${opts.mimeType || extLower || "unknown"}`
    );
  }

  const id = createId("att");
  const storedFileName = `${id}.${meta.ext}`;
  const filePath = path.join(getChatAttachmentsDir(), storedFileName);
  fs.writeFileSync(filePath, opts.buffer);

  return {
    id,
    name: path.basename(opts.originalName || storedFileName).slice(0, 200),
    mediaType: normalizedMime,
    size: opts.buffer.length,
    url: `/api/ai/chat/attachments/${storedFileName}`,
    kind: meta.kind,
  };
}

export type ResolvedAttachmentPart =
  | { type: "text"; text: string }
  | { type: "image"; image: Buffer; mediaType: string }
  | { type: "file"; data: Buffer; mediaType: string };

/**
 * Converts stored ChatAttachmentItems into AI SDK content parts,
 * using native multimodal parts (image/PDF/audio) when the model supports them
 * and clean server-side text extraction fallback otherwise.
 */
export async function buildAttachmentModelParts(
  attachments: ChatAttachmentItem[],
  caps: ModelCapabilities,
  locale: "vi" | "en"
): Promise<ResolvedAttachmentPart[]> {
  const parts: ResolvedAttachmentPart[] = [];

  for (const att of attachments.slice(0, 5)) {
    const fileName = path.posix.basename(att.url);
    const resolved = resolveChatAttachmentFile(fileName);
    if (!resolved) continue;
    const buffer = fs.readFileSync(resolved.filePath);

    if (att.kind === "image") {
      if (caps.supportsVision) {
        parts.push({
          type: "image",
          image: buffer,
          mediaType: att.mediaType,
        });
      } else {
        parts.push({
          type: "text",
          text:
            locale === "vi"
              ? `[Người dùng đính kèm ảnh "${att.name}" nhưng model hiện tại chưa hỗ trợ Vision]`
              : `[User attached image "${att.name}", but the active model does not support Vision]`,
        });
      }
      continue;
    }

    if (att.kind === "pdf") {
      if (caps.supportsPdfNative) {
        parts.push({
          type: "file",
          data: buffer,
          mediaType: "application/pdf",
        });
      } else {
        try {
          const { extractText } = await import("unpdf");
          const extracted = await extractText(new Uint8Array(buffer), {
            mergePages: true,
          });
          const text = String(extracted.text || "").trim().slice(0, 14_000);
          parts.push({
            type: "text",
            text: `[Attached PDF: ${att.name}]\n${text || "(No extractable text)"}`,
          });
        } catch {
          parts.push({
            type: "text",
            text: `[Attached PDF: ${att.name} — could not extract text]`,
          });
        }
      }
      continue;
    }

    if (att.kind === "audio") {
      if (caps.supportsAudioNative) {
        parts.push({
          type: "file",
          data: buffer,
          mediaType: att.mediaType,
        });
      } else {
        parts.push({
          type: "text",
          text:
            locale === "vi"
              ? `[Người dùng đính kèm tệp âm thanh "${att.name}" — model hiện tại chưa hỗ trợ audio trực tiếp (hãy dùng Google Gemini)]`
              : `[User attached audio "${att.name}" — active model does not support native audio (use Google Gemini)]`,
        });
      }
      continue;
    }

    // Document fallback (.txt, .md, .csv, .json, .docx)
    if (att.name.toLowerCase().endsWith(".docx")) {
      try {
        const res = await mammoth.extractRawText({ buffer });
        parts.push({
          type: "text",
          text: `[Attached DOCX: ${att.name}]\n${res.value.trim().slice(0, 14_000)}`,
        });
      } catch {
        parts.push({
          type: "text",
          text: `[Attached DOCX: ${att.name} — failed to parse]`,
        });
      }
    } else {
      const text = buffer.toString("utf8").trim().slice(0, 14_000);
      parts.push({
        type: "text",
        text: `[Attached file: ${att.name}]\n${text}`,
      });
    }
  }

  return parts;
}
