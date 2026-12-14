import { Readability } from "@mozilla/readability";
import { parseHTML } from "linkedom";
import sanitizeHtml from "sanitize-html";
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
    "a", "img", "figure", "figcaption", "span", "div", "article", "section",
  ],
  allowedAttributes: {
    a: ["href", "title", "target", "rel"],
    img: ["src", "alt", "title"],
    th: ["colspan", "rowspan"],
    td: ["colspan", "rowspan"],
  },
  allowedSchemes: ["http", "https", "data"],
};

export const htmlAdapter: DocumentAdapter = {
  supportedTypes: ["html"],

  async parse(
    buffer: Buffer,
    fileName: string,
    sourceUrl?: string
  ): Promise<ParsedDocument> {
    const rawHtml = buffer.toString("utf8");
    const { document } = parseHTML(rawHtml);

    let title = cleanFileTitle(fileName);
    let author = "";
    let articleHtml = "";

    try {
      const reader = new Readability(document as unknown as Document);
      const parsed = reader.parse();
      if (parsed) {
        if (parsed.title) title = parsed.title.trim();
        if (parsed.byline) author = parsed.byline.trim();
        articleHtml = parsed.content || "";
      }
    } catch {
      // Fallback to raw body
    }

    if (!articleHtml) {
      const titleTag = document.querySelector("title")?.textContent?.trim();
      if (titleTag) title = titleTag;
      articleHtml = document.body?.innerHTML || rawHtml;
    }

    // Resolve relative URLs when imported from web
    if (sourceUrl) {
      try {
        const base = new URL(sourceUrl);
        articleHtml = articleHtml.replace(
          /(src|href)="(\/[^"]+)"/g,
          (_, attr, rel) => `${attr}="${new URL(rel, base).toString()}"`
        );
      } catch {
        // ignore invalid base URL
      }
    }

    const cleanHtml = sanitizeHtml(articleHtml, SANITIZE_OPTS);
    const { document: cleanDoc } = parseHTML(`<div id="root">${cleanHtml}</div>`);
    const root = cleanDoc.getElementById("root");

    const toc: TocItem[] = [];
    const sections: RenderedSection[] = [];

    if (root) {
      let currentHeading = title;
      let htmlParts: string[] = [];
      let textParts: string[] = [];
      let unitIndex = 1;

      const flush = () => {
        const htmlBody = htmlParts.join("\n").trim();
        const plainBody = normalizeWhitespace(textParts.join("\n\n"));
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

      for (const el of Array.from(root.children)) {
        const tag = el.tagName.toLowerCase();
        const txt = (el.textContent || "").trim();
        if (tag === "h1" || tag === "h2" || tag === "h3" || tag === "h4") {
          const headingText = txt;
          if (htmlParts.length > 0) {
            flush();
            htmlParts = [];
            textParts = [];
          }
          currentHeading = headingText || `Mục ${unitIndex}`;
          toc.push({
            id: `html-sec-${unitIndex}`,
            title: currentHeading,
            unitIndex,
            level: Math.min(3, Number(tag.slice(1))),
          });
        } else if (
          toc.length === 0 &&
          textParts.join(" ").length > 3500 &&
          htmlParts.length > 0
        ) {
          flush();
          htmlParts = [];
          textParts = [];
          currentHeading = `Mục ${unitIndex}`;
          toc.push({
            id: `html-sec-${unitIndex}`,
            title: currentHeading,
            unitIndex,
            level: 1,
          });
        }
        htmlParts.push(el.outerHTML);
        if (txt) textParts.push(txt);
      }

      if (htmlParts.length > 0 || sections.length === 0) {
        flush();
      }
    }

    if (sections.length === 0) {
      const plain = normalizeWhitespace(cleanHtml.replace(/<[^>]+>/g, " "));
      sections.push({
        unitIndex: 1,
        unitLabel: "Mục 1",
        heading: title,
        content: cleanHtml,
        plainText: plain,
      });
    }

    return {
      title,
      author,
      fileType: "html",
      totalUnits: sections.length,
      toc,
      sections,
      chunks: chunkSections(sections),
    };
  },
};
