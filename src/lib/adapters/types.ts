export type SupportedFileType =
  | "pdf"
  | "md"
  | "txt"
  | "docx"
  | "epub"
  | "html"
  | "pptx"
  | "xlsx" | "csv" | "image" | "audio" | "video" | "code" | "file";

export type TocSource =
  | "native"
  | "structure"
  | "heuristic"
  | "ai"
  | "manual";

export interface TocItem {
  id: string;
  title: string;
  unitIndex: number; // 1-based page / section / slide / chapter
  level: number; // 1..4
  source?: TocSource;
  anchor?: string; // Optional heading text snippet for intra-unit navigation
}

export interface RenderedSection {
  unitIndex: number; // 1-based
  unitLabel: string; // e.g., "Trang 1", "Mục 2", "Slide 3", "Chương 1"
  heading: string;
  content: string; // raw markdown, sanitized HTML, or plain text depending on fileType
  notes?: string; // e.g., PPTX speaker notes
  plainText: string;
}

export interface DocumentChunkInput {
  chunkIndex: number;
  unitIndex: number;
  unitLabel: string;
  heading: string;
  content: string;
}

export interface ExtractedMediaAsset {
  relativePath: string; // single safe filename e.g. "slide1_img1.png"
  buffer: Buffer;
}

export interface ParsedDocument {
  title: string;
  author: string;
  fileType: SupportedFileType;
  totalUnits: number;
  toc: TocItem[];
  sections: RenderedSection[];
  chunks: DocumentChunkInput[];
  mediaMeta?: Record<string, unknown>;
  extractedMedia?: ExtractedMediaAsset[];
  ocrStatus?: "none" | "needed";
  scannedPages?: number[];
}

export interface DocumentAdapter {
  supportedTypes: SupportedFileType[];
  parse(buffer: Buffer, fileName: string, sourceUrl?: string): Promise<ParsedDocument>;
}

export function cleanFileTitle(fileName: string): string {
  return fileName
    .replace(/\.[^.]+$/, "")
    .replace(/[_-]+/g, " ")
    .replace(/\s+/g, " ")
    .trim() || "Untitled Document";
}

export function normalizeWhitespace(text: string): string {
  return text
    .replace(/\r\n/g, "\n")
    .replace(/[ \t]+\n/g, "\n")
    .replace(/\n{3,}/g, "\n\n")
    .trim();
}

/**
 * Splits sections into overlapping chunks (~1800 chars, ~220 overlap) while preserving
 * exact unitIndex, unitLabel, and heading for accurate citations & FTS5 search.
 */
export function chunkSections(
  sections: RenderedSection[],
  maxChars = 1800,
  overlap = 220
): DocumentChunkInput[] {
  if (!Number.isSafeInteger(maxChars) || maxChars <= 0) {
    throw new RangeError("Invalid chunk size");
  }
  if (!Number.isSafeInteger(overlap) || overlap < 0 || overlap >= maxChars) overlap = 0;
  const chunks: DocumentChunkInput[] = [];
  let chunkIndex = 0;

  for (const section of sections) {
    const text = normalizeWhitespace(
      section.notes
        ? `${section.plainText}\n\n[Speaker Notes]\n${section.notes}`
        : section.plainText
    );
    if (!text) continue;

    if (text.length <= maxChars) {
      chunks.push({
        chunkIndex: chunkIndex++,
        unitIndex: section.unitIndex,
        unitLabel: section.unitLabel,
        heading: section.heading,
        content: text,
      });
      continue;
    }

    // Split by paragraphs first, then fallback to character window
    const paragraphs = text.split(/\n{2,}/);
    let current = "";

    const flush = (str: string) => {
      const cleaned = str.trim();
      if (!cleaned) return;
      chunks.push({
        chunkIndex: chunkIndex++,
        unitIndex: section.unitIndex,
        unitLabel: section.unitLabel,
        heading: section.heading,
        content: cleaned,
      });
    };

    for (const para of paragraphs) {
      if (para.length > maxChars) {
        if (current) {
          flush(current);
          current = "";
        }
        let start = 0;
        while (start < para.length) {
          let end = Math.min(start + maxChars, para.length);
          // Never cut a UTF-16 surrogate pair, even for a one-character window.
          if (/[\uDC00-\uDFFF]/.test(para.charAt(end))) {
            end += end - start === 1 ? 1 : -1;
          }
          flush(para.slice(start, end));
          if (end >= para.length) break;
          start = Math.max(start + 1, end - overlap);
          if (/[\uDC00-\uDFFF]/.test(para.charAt(start))) start++;
        }
        continue;
      }

      if (current.length + para.length + 2 > maxChars) {
        flush(current);
        const tailLength = Math.min(overlap, maxChars - para.length - 2);
        const tail = tailLength > 0
          ? current.slice(-tailLength).replace(/^[\uDC00-\uDFFF]/, "")
          : "";
        current = tail ? `${tail}\n\n${para}` : para;
      } else {
        current = current ? `${current}\n\n${para}` : para;
      }
    }

    if (current) {
      flush(current);
    }
  }

  return chunks;
}
