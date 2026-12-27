import fs from "fs";
import path from "path";
import JSZip from "jszip";
import { createId } from "@/lib/utils";
import {
  GENERATED_FORMAT_MIME,
  getChatGeneratedDir,
  resolveGeneratedFile,
} from "@/lib/chat-files/resolvers";
import type { ChatGeneratedFilePart } from "./types";

export { resolveGeneratedFile };
export {
  buildDocxBufferFromMarkdown,
  parseMarkdownToSlides,
  type DeckTheme,
  type SlideDefinition,
} from "@/lib/chat-files/file-generation-office";
export {
  buildEpubBufferFromChapters,
  buildIcsCalendarBuffer,
  buildLatexDocument,
  buildPdfBufferFromMarkdown,
  buildRtfBufferFromMarkdown,
  type CalendarEventInput,
  type EpubChapterInput,
} from "@/lib/chat-files/file-generation-docs";

const MAX_GENERATED_FILE_BYTES = 15 * 1024 * 1024;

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
  const fmt = GENERATED_FORMAT_MIME[rawExt] ?? {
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
    previewContent:
      opts.previewContent && opts.previewContent.length <= 300_000
        ? opts.previewContent
        : undefined,
    language: opts.language ?? fmt.language,
  };
}
