import JSZip from "jszip";
import { XMLParser } from "fast-xml-parser";
import sanitizeHtml from "sanitize-html";
import { parseHTML } from "linkedom";
import path from "path";
import {
  chunkSections,
  cleanFileTitle,
  normalizeWhitespace,
  type DocumentAdapter,
  type ParsedDocument,
  type RenderedSection,
  type TocItem,
} from "./types";

const SANITIZE_OPTS: sanitizeHtml.IOptions = {
  allowedTags: [
    "h1", "h2", "h3", "h4", "h5", "h6",
    "p", "br", "hr", "blockquote", "pre", "code",
    "ul", "ol", "li", "strong", "b", "em", "i", "u", "s", "sub", "sup",
    "table", "thead", "tbody", "tr", "th", "td",
    "a", "img", "figure", "figcaption", "span", "div", "section",
  ],
  allowedAttributes: {
    a: ["href", "title"],
    img: ["src", "alt", "title"],
    th: ["colspan", "rowspan"],
    td: ["colspan", "rowspan"],
  },
  allowedSchemes: ["http", "https", "data"],
};

function toArray<T>(val: T | T[] | undefined): T[] {
  if (!val) return [];
  return Array.isArray(val) ? val : [val];
}

export const epubAdapter: DocumentAdapter = {
  supportedTypes: ["epub"],

  async parse(buffer: Buffer, fileName: string): Promise<ParsedDocument> {
    const zip = await JSZip.loadAsync(buffer);
    const parser = new XMLParser({
      ignoreAttributes: false,
      attributeNamePrefix: "@_",
      removeNSPrefix: true,
    });

    let title = cleanFileTitle(fileName);
    let author = "";
    const sections: RenderedSection[] = [];
    const toc: TocItem[] = [];

    // Locate OPF path from META-INF/container.xml
    let opfPath = "";
    const containerFile = zip.file("META-INF/container.xml");
    if (containerFile) {
      const containerXml = await containerFile.async("text");
      const containerObj = parser.parse(containerXml);
      const rootfiles = toArray(
        containerObj?.container?.rootfiles?.rootfile
      );
      if (rootfiles[0]?.["@_full-path"]) {
        opfPath = String(rootfiles[0]["@_full-path"]);
      }
    }

    if (!opfPath) {
      const opfMatch = Object.keys(zip.files).find((f) =>
        f.toLowerCase().endsWith(".opf")
      );
      if (opfMatch) opfPath = opfMatch;
    }

    const opfDir = opfPath ? path.posix.dirname(opfPath) : "";
    const spineFiles: string[] = [];

    if (opfPath && zip.file(opfPath)) {
      const opfXml = await zip.file(opfPath)!.async("text");
      const opf = parser.parse(opfXml);
      const pkg = opf?.package;
      const meta = pkg?.metadata;

      if (meta?.title) {
        const rawTitle = Array.isArray(meta.title) ? meta.title[0] : meta.title;
        title =
          typeof rawTitle === "object"
            ? String(rawTitle["#text"] || title)
            : String(rawTitle);
      }
      if (meta?.creator) {
        const rawCreator = Array.isArray(meta.creator)
          ? meta.creator[0]
          : meta.creator;
        author =
          typeof rawCreator === "object"
            ? String(rawCreator["#text"] || "")
            : String(rawCreator);
      }

      const manifestItems = toArray(pkg?.manifest?.item);
      const idToHref = new Map<string, string>();
      for (const item of manifestItems) {
        if (item["@_id"] && item["@_href"]) {
          idToHref.set(String(item["@_id"]), String(item["@_href"]));
        }
      }

      const itemrefs = toArray(pkg?.spine?.itemref);
      for (const ref of itemrefs) {
        const idref = ref["@_idref"];
        const href = idref ? idToHref.get(String(idref)) : undefined;
        if (href) {
          const resolved =
            opfDir && opfDir !== "."
              ? path.posix.normalize(`${opfDir}/${href}`)
              : href;
          spineFiles.push(resolved);
        }
      }
    }

    // Fallback: scan xhtml/html files if spine empty
    if (spineFiles.length === 0) {
      const htmlEntries = Object.keys(zip.files)
        .filter((f) => /\.(xhtml|html|htm)$/i.test(f) && !zip.files[f].dir)
        .sort();
      spineFiles.push(...htmlEntries);
    }

    let chapterIdx = 1;
    for (const entryPath of spineFiles) {
      const entry = zip.file(entryPath) || zip.file(decodeURIComponent(entryPath));
      if (!entry) continue;
      const rawHtml = await entry.async("text");
      const { document } = parseHTML(rawHtml);
      const body = document.body || document.documentElement;
      const innerHtml = body?.innerHTML || rawHtml;
      const cleanHtml = sanitizeHtml(innerHtml, SANITIZE_OPTS).trim();
      const plain = normalizeWhitespace(body?.textContent || "");

      if (!plain || plain.length < 10) continue;

      const headingEl = body?.querySelector("h1, h2, h3, title");
      const heading =
        headingEl?.textContent?.trim() ||
        `Chương ${chapterIdx}`;

      sections.push({
        unitIndex: chapterIdx,
        unitLabel: `Chương ${chapterIdx}`,
        heading,
        content: cleanHtml,
        plainText: plain,
      });

      toc.push({
        id: `epub-ch-${chapterIdx}`,
        title: heading.slice(0, 120),
        unitIndex: chapterIdx,
        level: 1,
      });
      chapterIdx++;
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
      title: title.trim() || cleanFileTitle(fileName),
      author: author.trim(),
      fileType: "epub",
      totalUnits: sections.length,
      toc,
      sections,
      chunks: chunkSections(sections),
    };
  },
};
