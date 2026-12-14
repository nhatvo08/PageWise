import {
  extractText,
  getDocumentProxy,
  getMeta,
} from "unpdf";
import {
  chunkSections,
  cleanFileTitle,
  normalizeWhitespace,
  type DocumentAdapter,
  type ParsedDocument,
  type RenderedSection,
  type TocItem,
} from "./types";

interface PdfOutlineNode {
  title?: string;
  dest?: unknown;
  items?: PdfOutlineNode[];
}

export const pdfAdapter: DocumentAdapter = {
  supportedTypes: ["pdf"],

  async parse(buffer: Buffer, fileName: string): Promise<ParsedDocument> {
    const data = new Uint8Array(buffer);
    const pdf = await getDocumentProxy(data);
    const totalPages = pdf.numPages || 1;

    let title = cleanFileTitle(fileName);
    let author = "";
    try {
      const meta = await getMeta(pdf);
      const info = meta?.info as unknown as Record<string, unknown> | undefined;
      if (info?.Title && typeof info.Title === "string" && info.Title.trim()) {
        title = info.Title.trim();
      }
      if (info?.Author && typeof info.Author === "string" && info.Author.trim()) {
        author = info.Author.trim();
      }
    } catch {
      // Metadata optional
    }

    const extracted = await extractText(pdf, { mergePages: false });
    const pageTexts = Array.isArray(extracted.text)
      ? extracted.text
      : [String(extracted.text || "")];

    const sections: RenderedSection[] = [];
    for (let i = 0; i < totalPages; i++) {
      const pageNum = i + 1;
      const rawText = normalizeWhitespace(pageTexts[i] || "");
      const firstLine = rawText.split("\n")[0]?.slice(0, 80) || "";
      sections.push({
        unitIndex: pageNum,
        unitLabel: `Trang ${pageNum}`,
        heading: firstLine,
        content: "", // PDF renders natively via pdfjs-dist on the client
        plainText: rawText,
      });
    }

    // Try extracting outline (TOC)
    const toc: TocItem[] = [];
    try {
      const outline = (await pdf.getOutline()) as PdfOutlineNode[] | null;
      if (outline && Array.isArray(outline)) {
        const walk = async (nodes: PdfOutlineNode[], level: number) => {
          for (const node of nodes) {
            if (!node.title) continue;
            let pageIndex = 1;
            try {
              let dest = node.dest;
              if (typeof dest === "string") {
                dest = await pdf.getDestination(dest);
              }
              if (Array.isArray(dest) && dest[0]) {
                const resolved = await pdf.getPageIndex(dest[0]);
                pageIndex = resolved + 1;
              }
            } catch {
              pageIndex = 1;
            }
            toc.push({
              id: `pdf-toc-${toc.length + 1}`,
              title: node.title.trim(),
              unitIndex: Math.max(1, Math.min(totalPages, pageIndex)),
              level: Math.min(3, level),
            });
            if (node.items && node.items.length > 0 && level < 3) {
              await walk(node.items, level + 1);
            }
          }
        };
        await walk(outline, 1);
      }
    } catch {
      // Ignore outline extraction errors
    }

    // Fallback TOC with page first-line headings if PDF has no embedded outline
    if (toc.length === 0) {
      const step = totalPages <= 40 ? 1 : Math.ceil(totalPages / 40);
      for (let p = 1; p <= totalPages; p += step) {
        const snippet = (sections[p - 1]?.heading || "")
          .replace(/\s+/g, " ")
          .trim()
          .slice(0, 65);
        toc.push({
          id: `pdf-p-${p}`,
          title: snippet ? `Trang ${p} · ${snippet}` : `Trang ${p}`,
          unitIndex: p,
          level: 1,
        });
      }
    }

    const chunks = chunkSections(sections);

    // Strip redundant plainText from renderedJson for PDF since viewer renders binary directly
    return {
      title,
      author,
      fileType: "pdf",
      totalUnits: totalPages,
      toc,
      sections: [], // PDF uses binary endpoint + chunks in DB
      chunks,
    };
  },
};
