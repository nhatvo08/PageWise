import {
  extractText,
  getDocumentProxy,
  getMeta,
} from "unpdf";
import {
  buildActiveHeadingPaths,
  detectRepeatedHeadersFooters,
  normalizeTocLevels,
} from "./section-detector";
import {
  buildPageVisualLines,
  detectPdfStructureToc,
  pickCleanPdfPageSnippet,
  type PdfPageLayout,
} from "./pdf-layout";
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

const MIN_TEXT_CHARS_PER_PDF_PAGE = 40;
const MAX_PDF_PAGES = 2000;

/**
 * Identifies 1-based page numbers whose extracted text layer is missing or nearly empty
 * (typical of scanned PDFs or image-only slides).
 */
export function detectScannedPages(
  pageTexts: string[],
  totalPages: number,
  minVisibleChars = MIN_TEXT_CHARS_PER_PDF_PAGE
): number[] {
  const scanned: number[] = [];
  for (let i = 0; i < totalPages; i++) {
    const visibleChars = (pageTexts[i] || "").replace(/\s+/g, "").length;
    if (visibleChars < minVisibleChars) {
      scanned.push(i + 1);
    }
  }
  return scanned;
}

export const pdfAdapter: DocumentAdapter = {
  supportedTypes: ["pdf"],

  async parse(buffer: Buffer, fileName: string): Promise<ParsedDocument> {
    const data = new Uint8Array(buffer);
    const pdf = await getDocumentProxy(data);
    try {
      return await parsePdfDocument(pdf, fileName);
    } finally {
      const destroyable = pdf as { destroy?: () => Promise<void> };
      if (typeof destroyable.destroy === "function") {
        await destroyable.destroy().catch(() => {});
      }
    }
  },
};

// eslint-disable-next-line @typescript-eslint/no-explicit-any
async function parsePdfDocument(pdf: any, fileName: string): Promise<ParsedDocument> {
    const totalPages = pdf.numPages || 1;
    if (totalPages > MAX_PDF_PAGES) {
      throw new Error(
        `PDF has too many pages (${totalPages}). Maximum supported is ${MAX_PDF_PAGES}.`
      );
    }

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

    // 1. Try extracting native embedded PDF outline (up to level 4)
    let toc: TocItem[] = [];
    try {
      const outline = (await pdf.getOutline()) as PdfOutlineNode[] | null;
      if (outline && Array.isArray(outline)) {
        const walk = async (nodes: PdfOutlineNode[], level: number) => {
          for (const node of nodes) {
            const cleanTitle = (node.title || "").replace(/\s+/g, " ").trim();
            if (!cleanTitle) continue;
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
              title: cleanTitle.slice(0, 140),
              unitIndex: Math.max(1, Math.min(totalPages, pageIndex)),
              level: Math.min(4, level),
              source: "native",
            });
            if (node.items && node.items.length > 0 && level < 4) {
              await walk(node.items, level + 1);
            }
          }
        };
        await walk(outline, 1);
      }
    } catch {
      // Ignore outline extraction errors
    }

    if (toc.length > 0) {
      toc = normalizeTocLevels(toc);
    }

    // 2. If native outline is absent (or sparse junk like 1 item on a 25+ page doc),
    //    run layout + typography + printed TOC page analysis.
    const needsStructuralDetection =
      toc.length === 0 || (totalPages >= 25 && toc.length <= 2);

    let pageLayouts: PdfPageLayout[] = [];
    if (needsStructuralDetection) {
      try {
        pageLayouts = await extractPdfVisualLayouts(pdf, totalPages);
        const detected = detectPdfStructureToc(pageLayouts, pageTexts);
        if (detected.length > toc.length) {
          toc = detected;
        }
      } catch {
        // Non-fatal: fall through to clean page fallback
      }
    }

    // 3. Clean page-based fallback if neither native outline nor visual headings exist
    if (toc.length === 0) {
      const allLines =
        pageLayouts.length > 0
          ? pageLayouts.map((p) => p.plainLines)
          : pageTexts.map((t) =>
              normalizeWhitespace(t || "")
                .split("\n")
                .map((l) => l.trim())
                .filter(Boolean)
            );
      const repeatedEdges = detectRepeatedHeadersFooters(allLines);
      const step = totalPages <= 40 ? 1 : Math.ceil(totalPages / 40);
      for (let p = 1; p <= totalPages; p += step) {
        const snippet = pickCleanPdfPageSnippet(allLines[p - 1] || [], repeatedEdges);
        toc.push({
          id: `pdf-p-${p}`,
          title: snippet ? `Trang ${p} · ${snippet}` : `Trang ${p}`,
          unitIndex: p,
          level: 1,
          source: "heuristic",
        });
      }
    }

    // 4. Build sections with hierarchical active heading paths for richer FTS5 / RAG chunks
    const headingPaths = buildActiveHeadingPaths(totalPages, toc);
    const sections: RenderedSection[] = [];
    for (let i = 0; i < totalPages; i++) {
      const pageNum = i + 1;
      const rawText = normalizeWhitespace(pageTexts[i] || "");
      const firstLine = rawText.split("\n")[0]?.slice(0, 80) || "";
      sections.push({
        unitIndex: pageNum,
        unitLabel: `Trang ${pageNum}`,
        heading: headingPaths.get(pageNum) || firstLine,
        content: "", // PDF renders natively via pdfjs-dist on the client
        plainText: rawText,
      });
    }

    const chunks = chunkSections(sections);
    const scannedPages = detectScannedPages(pageTexts, totalPages);
    const ocrStatus = scannedPages.length > 0 ? "needed" : "none";

    return {
      title,
      author,
      fileType: "pdf",
      totalUnits: totalPages,
      toc,
      sections: [], // PDF uses binary endpoint + chunks in DB
      chunks,
      ocrStatus,
      scannedPages,
    };
}

// eslint-disable-next-line @typescript-eslint/no-explicit-any
async function extractPdfVisualLayouts(pdf: any, totalPages: number): Promise<PdfPageLayout[]> {
  const layouts: PdfPageLayout[] = [];
  // Cap per-page textContent inspection on huge PDFs to keep ingest fast
  const maxInspectPages = Math.min(totalPages, 600);
  for (let p = 1; p <= maxInspectPages; p++) {
    const page = await pdf.getPage(p);
    try {
      const viewport = page.getViewport({ scale: 1 });
      const content = await page.getTextContent();
      const layout = buildPageVisualLines(
        p,
        content?.items || [],
        content?.styles,
        viewport?.width || 612
      );
      layouts.push(layout);
    } finally {
      if (typeof page.cleanup === "function") {
        page.cleanup();
      }
    }
  }
  return layouts;
}
