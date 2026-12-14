import mammoth from "mammoth";
import sanitizeHtml from "sanitize-html";
import { parseHTML } from "linkedom";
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
    "a", "img", "figure", "figcaption", "span", "div",
  ],
  allowedAttributes: {
    a: ["href", "title", "target", "rel"],
    img: ["src", "alt", "title"],
    th: ["colspan", "rowspan"],
    td: ["colspan", "rowspan"],
  },
  allowedSchemes: ["http", "https", "data"],
};

export const docxAdapter: DocumentAdapter = {
  supportedTypes: ["docx"],

  async parse(buffer: Buffer, fileName: string): Promise<ParsedDocument> {
    const result = await mammoth.convertToHtml({ buffer });
    const cleanHtml = sanitizeHtml(result.value || "", SANITIZE_OPTS);
    const { document } = parseHTML(`<div id="root">${cleanHtml}</div>`);
    const root = document.getElementById("root");

    let title = cleanFileTitle(fileName);
    const toc: TocItem[] = [];
    const sections: RenderedSection[] = [];

    if (root) {
      let currentHeading = title;
      let currentHtmlParts: string[] = [];
      let currentTextParts: string[] = [];
      let unitIndex = 1;

      const flush = () => {
        const htmlBody = currentHtmlParts.join("\n").trim();
        const plainBody = normalizeWhitespace(currentTextParts.join("\n\n"));
        if (!htmlBody && sections.length > 0) return;
        sections.push({
          unitIndex,
          unitLabel: `Mục ${unitIndex}`,
          heading: currentHeading,
          content: htmlBody || cleanHtml,
          plainText: plainBody || normalizeWhitespace(root.textContent || ""),
        });
        unitIndex++;
      };

      const STRUCTURAL_RE =
        /^(?:chương|phần|bài|mục|chapter|part|section|unit|lesson)\s+(?:\d+|[IVXLCDM]+)\b/i;

      for (const child of Array.from(root.children)) {
        const tag = child.tagName.toLowerCase();
        const text = (child.textContent || "").trim();
        const isSemanticHeading =
          tag === "h1" || tag === "h2" || tag === "h3" || tag === "h4";
        const isBoldChapterPara =
          tag === "p" &&
          text.length > 0 &&
          text.length <= 100 &&
          STRUCTURAL_RE.test(text);

        if (isSemanticHeading || isBoldChapterPara) {
          if (tag === "h1" && toc.length === 0 && text) {
            title = text;
          }
          if (currentHtmlParts.length > 0) {
            flush();
            currentHtmlParts = [];
            currentTextParts = [];
          }
          currentHeading = text || `Mục ${unitIndex}`;
          toc.push({
            id: `docx-sec-${unitIndex}`,
            title: currentHeading,
            unitIndex,
            level: isSemanticHeading ? Math.min(3, Number(tag.slice(1))) : 1,
          });
        } else if (
          toc.length === 0 &&
          currentTextParts.join(" ").length > 3500 &&
          currentHtmlParts.length > 0
        ) {
          flush();
          currentHtmlParts = [];
          currentTextParts = [];
          currentHeading = `Mục ${unitIndex}`;
          toc.push({
            id: `docx-sec-${unitIndex}`,
            title: currentHeading,
            unitIndex,
            level: 1,
          });
        }
        currentHtmlParts.push(child.outerHTML);
        if (text) currentTextParts.push(text);
      }

      if (currentHtmlParts.length > 0 || sections.length === 0) {
        flush();
      }
    }

    if (sections.length === 0) {
      const plain = normalizeWhitespace(result.value.replace(/<[^>]+>/g, " "));
      sections.push({
        unitIndex: 1,
        unitLabel: "Mục 1",
        heading: title,
        content: cleanHtml || `<p>${plain}</p>`,
        plainText: plain,
      });
    }

    return {
      title,
      author: "",
      fileType: "docx",
      totalUnits: sections.length,
      toc,
      sections,
      chunks: chunkSections(sections),
    };
  },
};
