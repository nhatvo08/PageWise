import { Readability } from "@mozilla/readability";
import { parseHTML } from "linkedom";
import sanitizeHtml from "sanitize-html";
import { prepareWebPage } from "./web-page";
import {
  cleanHeadingTitle,
  collectHtmlBlocks,
  readBlockText,
  isBoldStandaloneParagraph,
  matchHeadingPattern,
  smartSplitFlowBlocks,
  type FlowBlock,
} from "./section-detector";
import {
  chunkSections,
  cleanFileTitle,
  normalizeWhitespace,
  type DocumentAdapter,
  type ParsedDocument,
} from "./types";

const SANITIZE_OPTS: sanitizeHtml.IOptions = {
  allowedTags: [
    "h1", "h2", "h3", "h4", "h5", "h6",
    "p", "br", "hr", "blockquote", "pre", "code",
    "ul", "ol", "li", "strong", "b", "em", "i", "u", "s", "sub", "sup",
    "table", "caption", "thead", "tbody", "tfoot", "tr", "th", "td",
    "dl", "dt", "dd", "details", "summary", "kbd", "mark",
    "a", "img", "figure", "figcaption", "span", "div", "article", "section", "main",
  ],
  allowedAttributes: {
    a: ["href", "title", "target", "rel"],
    img: ["src", "alt", "title"],
    ol: ["start"],
    th: ["colspan", "rowspan"],
    td: ["colspan", "rowspan"],
  },
  allowedClasses: {
    code: ["mermaid", /^language-[a-z0-9_+-]+$/i],
    pre: ["mermaid", /^language-[a-z0-9_+-]+$/i],
    div: ["mermaid"],
  },
  allowedSchemes: ["http", "https", "mailto"],
  allowedSchemesByTag: {
    img: ["http", "https", "data"],
  },
  transformTags: {
    img: (tagName, attribs) => {
      if (attribs.src && /^data:image\/svg\+xml/i.test(attribs.src.trim())) {
        const rest = { ...attribs };
        delete rest.src;
        return { tagName, attribs: rest };
      }
      return { tagName, attribs };
    },
  },
};

export const htmlAdapter: DocumentAdapter = {
  supportedTypes: ["html"],

  async parse(
    buffer: Buffer,
    fileName: string,
    sourceUrl?: string
  ): Promise<ParsedDocument> {
    const rawHtml = buffer.toString("utf8");
    const fragment = sourceUrl && !/<(?:html|body)\b/i.test(rawHtml);
    const { document } = parseHTML(fragment ? "<html><body>" + rawHtml + "</body></html>" : rawHtml);
    const web = sourceUrl ? prepareWebPage(document, sourceUrl) : null;

    let title = cleanFileTitle(fileName);
    let author = "";
    let articleHtml = "";

    // Compute cleaned primary semantic container (<article> or <main>) as a safety net
    // against Readability aggressively pruning short sibling <section> blocks.
    const primaryContainer = web
      ? web.primary
      : document.querySelector("article") || document.querySelector("main");
    let primaryContainerHtml = "";
    let primaryContainerTextLen = 0;
    let primaryContainerHeadingCount = 0;
    if (web && primaryContainer?.textContent?.trim()) {
      articleHtml = primaryContainer.innerHTML;
    } else if (primaryContainer && !web) {
      const cloned = primaryContainer.cloneNode(true) as Element;
      for (const noise of Array.from(
        cloned.querySelectorAll("nav, footer, aside, script, style, noscript")
      )) {
        noise.remove();
      }
      primaryContainerHtml = cloned.innerHTML || "";
      primaryContainerTextLen = (cloned.textContent || "").replace(/\s+/g, " ").trim().length;
      primaryContainerHeadingCount = cloned.querySelectorAll("h1, h2, h3, h4").length;
    }

    if (!articleHtml) {
      try {
        const readableDoc = document.cloneNode(true) as unknown as Document;
        // Preserve Mermaid blocks when Readability unwraps div elements.
        for (const el of Array.from(readableDoc.querySelectorAll("div.mermaid"))) {
          const pre = readableDoc.createElement("pre");
          pre.setAttribute("class", "mermaid");
          pre.textContent = el.textContent || "";
          el.replaceWith(pre);
        }
        const parsed = new Readability(readableDoc, { keepClasses: true }).parse();
        if (parsed) {
          if (parsed.title) title = parsed.title.trim();
          if (parsed.byline) author = parsed.byline.trim();
          articleHtml = parsed.content || "";
        }
      } catch {
        // Fall back to the cleaned body.
      }
    }

    if (articleHtml && primaryContainerHtml) {
      const { document: rDoc } = parseHTML(`<div id="r">${articleHtml}</div>`);
      const rRoot = rDoc.getElementById("r");
      const rTextLen = (rRoot?.textContent || "").replace(/\s+/g, " ").trim().length;
      const rHeadingCount = rRoot?.querySelectorAll("h1, h2, h3, h4").length || 0;
      const droppedHeadings =
        primaryContainerHeadingCount >= 2 &&
        rHeadingCount < primaryContainerHeadingCount;
      const droppedSubstantialBody =
        primaryContainerTextLen > 120 && rTextLen < primaryContainerTextLen * 0.7;

      if (droppedHeadings || droppedSubstantialBody) {
        articleHtml = primaryContainerHtml;
      }
    }

    if (!articleHtml) {
      const titleTag = document.querySelector("title")?.textContent?.trim();
      if (titleTag) title = titleTag;
      articleHtml = primaryContainerHtml || document.body?.innerHTML || (web ? "" : rawHtml);
    }
    title = web?.title || title;
    author = web?.author || author;

    const cleanHtml = sanitizeHtml(articleHtml, SANITIZE_OPTS);
    const { document: cleanDoc } = parseHTML(`<div id="root">${cleanHtml}</div>`);
    const root = cleanDoc.getElementById("root");

    // Resolve web links on sanitized elements without rewriting text or local anchors.
    if (sourceUrl && root) {
      for (const el of Array.from(root.querySelectorAll("a[href], img[src]"))) {
        const attr = el.tagName.toLowerCase() === "a" ? "href" : "src";
        const rel = el.getAttribute(attr)?.trim();
        if (!rel || /^(?:#|[a-z][a-z\d+.-]*:)/i.test(rel)) continue;
        try {
          const resolved = new URL(rel, web?.base || sourceUrl);
          if (resolved.protocol === "http:" || resolved.protocol === "https:") {
            el.setAttribute(attr, resolved.href);
          }
        } catch {
          el.removeAttribute(attr);
        }
      }
    }

    const flowBlocks: FlowBlock[] = [];

    if (root) {
      const elements = collectHtmlBlocks(root);

      for (const el of elements) {
        const tag = el.tagName.toLowerCase();
        const text = readBlockText(el).replace(/\s+/g, " ").trim();
        let heading: FlowBlock["heading"];

        if (text) {
          if (/^h[1-6]$/.test(tag)) {
            const pat = matchHeadingPattern(text, { hasStrongVisual: true });
            heading = {
              title: cleanHeadingTitle(text),
              rawLevel: Math.min(4, Number(tag.slice(1))),
              source: "native",
              pattern: pat.matched ? pat : undefined,
            };
          } else if (tag === "p" && text.length <= 125) {
            const isBold = isBoldStandaloneParagraph(el);
            const pat = matchHeadingPattern(text, {
              hasStrongVisual: isBold,
              allowAllCaps: isBold,
            });
            if (pat.matched && (isBold || pat.confidence >= 0.86)) {
              heading = {
                title: cleanHeadingTitle(text),
                rawLevel: pat.rank,
                source: "structure",
                pattern: pat,
              };
            }
          }
        }

        flowBlocks.push({
          html: el.outerHTML,
          text,
          heading,
        });
      }
    }

    const split = smartSplitFlowBlocks({
      blocks: flowBlocks,
      fallbackTitle: title,
      unitLabelPrefix: "Mục",
      idPrefix: "html-sec",
    });

    const sections =
      split.sections.length > 0
        ? split.sections
        : [
            {
              unitIndex: 1,
              unitLabel: "Mục 1",
              heading: title,
              content: cleanHtml,
              plainText: normalizeWhitespace(cleanHtml.replace(/<[^>]+>/g, " ")),
            },
          ];

    return {
      title,
      author,
      fileType: "html",
      totalUnits: sections.length,
      toc: split.toc,
      sections,
      chunks: chunkSections(sections),
    };
  },
};
