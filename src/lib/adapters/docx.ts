import mammoth from "mammoth";
import sanitizeHtml from "sanitize-html";
import { parseHTML } from "linkedom";
import { assertSafeZipArchive } from "./zip-safety";
import { smartSplitFlowBlocks } from "./section-detector";
import {
  buildDocxFlowBlocks,
  escapeHtmlText,
  extractDocxXmlMetadata,
} from "./docxHelpers";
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
    "table", "thead", "tbody", "tr", "th", "td",
    "a", "img", "figure", "figcaption", "span", "div",
  ],
  allowedAttributes: {
    a: ["href", "title", "target", "rel"],
    img: ["src", "alt", "title"],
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

export const docxAdapter: DocumentAdapter = {
  supportedTypes: ["docx"],

  async parse(buffer: Buffer, fileName: string): Promise<ParsedDocument> {
    await assertSafeZipArchive(buffer);
    const [result, xmlMeta] = await Promise.all([
      mammoth.convertToHtml(
        { buffer },
        {
          styleMap: [
            "p[style-name='Title'] => h1:fresh",
            "p[style-name='Subtitle'] => h2:fresh",
            "p[style-name='Tiêu đề 1'] => h1:fresh",
            "p[style-name='Tiêu đề 2'] => h2:fresh",
            "p[style-name='Tiêu đề 3'] => h3:fresh",
            "p[style-name='Tiêu đề 4'] => h4:fresh",
          ],
        }
      ),
      extractDocxXmlMetadata(buffer),
    ]);

    const cleanHtml = sanitizeHtml(result.value || "", SANITIZE_OPTS);
    const { document } = parseHTML(`<div id="root">${cleanHtml}</div>`);
    const root = document.getElementById("root");

    const fallbackTitle = cleanFileTitle(fileName);
    const flowBlocks = root ? buildDocxFlowBlocks(root, xmlMeta) : [];

    const split = smartSplitFlowBlocks({
      blocks: flowBlocks,
      fallbackTitle,
      unitLabelPrefix: "Mục",
      idPrefix: "docx-sec",
    });

    const title = split.detectedTitle || fallbackTitle;
    const rawPlain = normalizeWhitespace(result.value.replace(/<[^>]+>/g, " "));
    const sections =
      split.sections.length > 0
        ? split.sections
        : [
            {
              unitIndex: 1,
              unitLabel: "Mục 1",
              heading: title,
              content: cleanHtml || `<p>${escapeHtmlText(rawPlain)}</p>`,
              plainText: rawPlain,
            },
          ];

    const toc: ParsedDocument["toc"] =
      split.toc.length > 0
        ? split.toc
        : [
            {
              id: "docx-sec-1",
              title,
              unitIndex: 1,
              level: 1,
              source: "heuristic",
            },
          ];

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
