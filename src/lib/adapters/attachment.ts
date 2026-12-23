import { chunkSections, cleanFileTitle, type ParsedDocument, type SupportedFileType } from "./types";
import { fileMime } from "./formats";

export function attachment(
  fileType: SupportedFileType,
  name: string,
  buffer: Buffer,
  parts: { heading: string; content: string; plainText?: string; unitLabel?: string; notes?: string }[],
  meta: Record<string, unknown> = {},
): ParsedDocument {
  const sections = parts.map((part, i) => ({
    unitIndex: i + 1,
    unitLabel: part.unitLabel || part.heading,
    plainText: part.plainText ?? part.content,
    ...part,
  }));
  return {
    fileType,
    title: cleanFileTitle(name),
    author: "",
    totalUnits: sections.length,
    sections,
    toc: sections.map((s) => ({ id: "u" + s.unitIndex, title: s.heading, unitIndex: s.unitIndex, level: 1 })),
    chunks: chunkSections(sections),
    mediaMeta: { mimeType: fileMime(name), size: buffer.length, ...meta },
  };
}
