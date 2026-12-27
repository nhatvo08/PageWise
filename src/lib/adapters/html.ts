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
import { createDocumentSanitizeOptions } from "./sanitize-html-options";

const SANITIZE_OPTS = createDocumentSanitizeOptions({
  extraTags: ["caption", "tfoot", "dl", "dt", "dd", "details", "summary", "kbd", "mark", "article", "main"],
  extraAttributes: {
    a: ["href", "title", "target", "rel"],
    ol: ["start"],
  },
});

interface PrimaryContainerStats {
  html: string;
  textLen: number;
  headingCount: number;
  initialArticleHtml: string;
}

function inspectPrimaryContainer(
  document: Document,
  web: ReturnType<typeof prepareWebPage> | null
): PrimaryContainerStats {
  const primaryContainer = web
    ? web.primary
    : document.querySelector("article") || document.querySelector("main");

  if (web && primaryContainer?.textContent?.trim()) {
    return {
      html: "",
      textLen: 0,
      headingCount: 0,
      initialArticleHtml: primaryContainer.innerHTML,
    };
  }
  if (!primaryContainer || web) {
    return { html: "", textLen: 0, headingCount: 0, initialArticleHtml: "" };
  }

  const cloned = primaryContainer.cloneNode(true) as Element;
  for (const noise of Array.from(
    cloned.querySelectorAll("nav, footer, aside, script, style, noscript")
  )) {
    noise.remove();
  }
  return {
    html: cloned.innerHTML || "",
    textLen: (cloned.textContent || "").replace(/\s+/g, " ").trim().length,
    headingCount: cloned.querySelectorAll("h1, h2, h3, h4").length,
    initialArticleHtml: "",
  };
}

function extractWithReadability(document: Document) {
  try {
    const readableDoc = document.cloneNode(true) as unknown as Document;
    // Preserve Mermaid blocks when Readability unwraps div elements.
    for (const el of Array.from(readableDoc.querySelectorAll("div.mermaid"))) {
      const pre = readableDoc.createElement("pre");
      pre.setAttribute("class", "mermaid");
      pre.textContent = el.textContent || "";
      el.replaceWith(pre);
    }
    return new Readability(readableDoc, { keepClasses: true }).parse();
  } catch {
    return null;
  }
}

function shouldPreferPrimaryContainer(
  articleHtml: string,
  stats: PrimaryContainerStats
): boolean {
  const { document: rDoc } = parseHTML(`<div id="r">${articleHtml}</div>`);
  const rRoot = rDoc.getElementById("r");
  const rTextLen = (rRoot?.textContent || "").replace(/\s+/g, " ").trim().length;
  const rHeadingCount = rRoot?.querySelectorAll("h1, h2, h3, h4").length || 0;
  const droppedHeadings =
    stats.headingCount >= 2 && rHeadingCount < stats.headingCount;
  const droppedSubstantialBody =
    stats.textLen > 120 && rTextLen < stats.textLen * 0.7;
  return droppedHeadings || droppedSubstantialBody;
}

function resolveWebLinks(root: Element, baseUrl: string) {
  for (const el of Array.from(root.querySelectorAll("a[href], img[src]"))) {
    const attr = el.tagName.toLowerCase() === "a" ? "href" : "src";
    const rel = el.getAttribute(attr)?.trim();
    if (!rel || /^(?:#|[a-z][a-z\d+.-]*:)/i.test(rel)) continue;
    try {
      const resolved = new URL(rel, baseUrl);
      if (resolved.protocol === "http:" || resolved.protocol === "https:") {
        el.setAttribute(attr, resolved.href);
      }
    } catch {
      el.removeAttribute(attr);
    }
  }
}

function detectHtmlElementHeading(el: Element, text: string): FlowBlock["heading"] {
  if (!text) return undefined;
  const tag = el.tagName.toLowerCase();
  if (/^h[1-6]$/.test(tag)) {
    const pat = matchHeadingPattern(text, { hasStrongVisual: true });
    return {
      title: cleanHeadingTitle(text),
      rawLevel: Math.min(4, Number(tag.slice(1))),
      source: "native",
      pattern: pat.matched ? pat : undefined,
    };
  }
  if (tag === "p" && text.length <= 125) {
    const isBold = isBoldStandaloneParagraph(el);
    const pat = matchHeadingPattern(text, {
      hasStrongVisual: isBold,
      allowAllCaps: isBold,
    });
    if (pat.matched && (isBold || pat.confidence >= 0.86)) {
      return {
        title: cleanHeadingTitle(text),
        rawLevel: pat.rank,
        source: "structure",
        pattern: pat,
      };
    }
  }
  return undefined;
}

function buildHtmlFlowBlocks(root: Element): FlowBlock[] {
  return collectHtmlBlocks(root).map((el) => {
    const text = readBlockText(el).replace(/\s+/g, " ").trim();
    return {
      html: el.outerHTML,
      text,
      heading: detectHtmlElementHeading(el, text),
    };
  });
}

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

    // Compute cleaned primary semantic container (<article> or <main>) as a safety net
    // against Readability aggressively pruning short sibling <section> blocks.
    const primaryStats = inspectPrimaryContainer(document, web);
    let articleHtml = primaryStats.initialArticleHtml;

    if (!articleHtml) {
      const parsed = extractWithReadability(document);
      if (parsed) {
        if (parsed.title) title = parsed.title.trim();
        if (parsed.byline) author = parsed.byline.trim();
        articleHtml = parsed.content || "";
      }
    }

    if (articleHtml && primaryStats.html && shouldPreferPrimaryContainer(articleHtml, primaryStats)) {
      articleHtml = primaryStats.html;
    }

    if (!articleHtml) {
      const titleTag = document.querySelector("title")?.textContent?.trim();
      if (titleTag) title = titleTag;
      articleHtml = primaryStats.html || document.body?.innerHTML || (web ? "" : rawHtml);
    }
    title = web?.title || title;
    author = web?.author || author;

    const cleanHtml = sanitizeHtml(articleHtml, SANITIZE_OPTS);
    const { document: cleanDoc } = parseHTML(`<div id="root">${cleanHtml}</div>`);
    const root = cleanDoc.getElementById("root");

    // Resolve web links on sanitized elements without rewriting text or local anchors.
    if (sourceUrl && root) {
      resolveWebLinks(root, web?.base || sourceUrl);
    }

    const flowBlocks = root ? buildHtmlFlowBlocks(root) : [];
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
