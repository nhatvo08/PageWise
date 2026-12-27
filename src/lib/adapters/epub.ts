import JSZip from "jszip";
import { XMLParser } from "fast-xml-parser";
import sanitizeHtml from "sanitize-html";
import { parseHTML } from "linkedom";
import { assertSafeZipArchive } from "./zip-safety";
import { readBlockText, normalizeTocLevels } from "./section-detector";
import {
  appendEpubSpineUnit,
  buildEpubFlowBlocks,
  loadEpubNativeNavMap,
  parseEpubPackageMetadata,
  readEpubSpineHtml,
} from "./epubHelpers";
import {
  chunkSections,
  cleanFileTitle,
  normalizeWhitespace,
  type DocumentAdapter,
  type ParsedDocument,
  type RenderedSection,
  type TocItem,
} from "./types";
import { createDocumentSanitizeOptions } from "./sanitize-html-options";

const SANITIZE_OPTS = createDocumentSanitizeOptions();

export const epubAdapter: DocumentAdapter = {
  supportedTypes: ["epub"],

  async parse(buffer: Buffer, fileName: string): Promise<ParsedDocument> {
    await assertSafeZipArchive(buffer);
    const zip = await JSZip.loadAsync(buffer);
    const parser = new XMLParser({
      ignoreAttributes: false,
      attributeNamePrefix: "@_",
      removeNSPrefix: true,
      parseTagValue: false,
    });

    const fallbackTitle = cleanFileTitle(fileName);
    const { title, author, spineFiles, navDocPath, ncxPath } =
      await parseEpubPackageMetadata(zip, parser, fallbackTitle);
    const navByFile = await loadEpubNativeNavMap(zip, parser, navDocPath, ncxPath);

    const sections: RenderedSection[] = [];
    const toc: TocItem[] = [];
    let nextUnitIdx = 1;

    for (const entryPath of spineFiles) {
      // Skip pure navigation document if spine includes it and other chapters exist
      if (
        navDocPath &&
        entryPath.toLowerCase() === navDocPath.toLowerCase() &&
        spineFiles.length > 1
      ) {
        continue;
      }

      const rawHtml = await readEpubSpineHtml(zip, entryPath);
      if (rawHtml === null) continue;

      const { document } = parseHTML(rawHtml);
      const body = document.body || document.documentElement;
      const innerHtml = body?.innerHTML || rawHtml;
      const cleanHtml = sanitizeHtml(innerHtml, SANITIZE_OPTS).trim();

      // Inspect internal headings & extract plainText from sanitized DOM (strips <style>/<script>)
      const { document: cleanDoc } = parseHTML(`<div id="root">${cleanHtml}</div>`);
      const root = cleanDoc.getElementById("root");
      const plain = normalizeWhitespace(root ? readBlockText(root) : "");
      if (!plain) continue;

      const fileNavEntries = navByFile.get(entryPath.toLowerCase()) || [];
      const flowBlocks = root ? buildEpubFlowBlocks(root) : [];
      nextUnitIdx = appendEpubSpineUnit({
        flowBlocks,
        fileNavEntries,
        body,
        cleanHtml,
        plain,
        nextUnitIdx,
        sections,
        toc,
      });
    }

    if (sections.length === 0) {
      sections.push({
        unitIndex: 1,
        unitLabel: "Chương 1",
        heading: title,
        content: "<p>(Không trích xuất được nội dung từ EPUB)</p>",
        plainText: "",
      });
    }

    return {
      title: title.trim() || fallbackTitle,
      author: author.trim(),
      fileType: "epub",
      totalUnits: sections.length,
      toc: normalizeTocLevels(toc),
      sections,
      chunks: chunkSections(sections),
    };
  },
};
