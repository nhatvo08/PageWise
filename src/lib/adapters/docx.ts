import mammoth from "mammoth";
import sanitizeHtml from "sanitize-html";
import { parseHTML } from "linkedom";
import JSZip from "jszip";
import { XMLParser } from "fast-xml-parser";
import { assertSafeZipArchive } from "./zip-safety";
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

function escapeHtmlText(text: string): string {
  return text
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;");
}

interface DocxParagraphStyleMeta {
  outlineLevel: number | null; // 1..4 if heading
  fontSizePt: number;
  isBold: boolean;
  isAllCaps: boolean;
  isTocStyle: boolean;
}

interface StyleDef {
  id: string;
  name: string;
  basedOn?: string;
  outlineLevel?: number; // 0-based in OpenXML
  fontSizePt?: number;
  isBold?: boolean;
  isAllCaps?: boolean;
}

function toArray<T>(val: T | T[] | undefined): T[] {
  if (val == null) return [];
  return Array.isArray(val) ? val : [val];
}

function collectXmlText(node: unknown, out: string[] = []): string[] {
  if (node == null) return out;
  if (typeof node === "string" || typeof node === "number") {
    out.push(String(node));
    return out;
  }
  if (Array.isArray(node)) {
    for (const item of node) collectXmlText(item, out);
    return out;
  }
  if (typeof node === "object") {
    const obj = node as Record<string, unknown>;
    if ("t" in obj) {
      const t = obj.t;
      if (typeof t === "string" || typeof t === "number") {
        out.push(String(t));
      } else if (t && typeof t === "object" && "#text" in (t as Record<string, unknown>)) {
        out.push(String((t as Record<string, unknown>)["#text"] ?? ""));
      }
    }
    for (const [k, v] of Object.entries(obj)) {
      if (k !== "t" && !k.startsWith("@_")) collectXmlText(v, out);
    }
  }
  return out;
}

function parseBoolProp(prop: unknown): boolean {
  if (prop === undefined || prop === null) return false;
  if (typeof prop === "boolean") return prop;
  if (typeof prop === "string") return prop !== "0" && prop.toLowerCase() !== "false";
  if (typeof prop === "object") {
    const val = (prop as Record<string, unknown>)["@_val"];
    if (val === undefined) return true; // Presence of <w:b/> means true
    return String(val) !== "0" && String(val).toLowerCase() !== "false";
  }
  return true;
}

const HEADING_STYLE_NAME_RE =
  /^(?:heading|tiêu\s*đề|tieu\s*de|chương|chuong|title|subtitle)\s*(\d)?$/i;
const TOC_STYLE_RE = /^(?:toc|table\s+of\s+contents|mục\s+lục)/i;

/**
 * Inspects `word/styles.xml` and `word/document.xml` directly so custom Vietnamese/academic styles
 * with `<w:outlineLvl>`, large font sizes, or bold standalone paragraphs are recognized accurately
 * even when Mammoth converts them to plain `<p>` tags.
 */
async function extractDocxXmlMetadata(buffer: Buffer): Promise<{
  byNormalizedText: Map<string, DocxParagraphStyleMeta>;
  bodyFontSizePt: number;
}> {
  const byNormalizedText = new Map<string, DocxParagraphStyleMeta>();
  let bodyFontSizePt = 11;

  try {
    const zip = await JSZip.loadAsync(buffer);
    const parser = new XMLParser({
      ignoreAttributes: false,
      attributeNamePrefix: "@_",
      removeNSPrefix: true,
      trimValues: false,
      parseTagValue: false,
    });

    const styleMap = new Map<string, StyleDef>();
    const stylesFile = zip.file("word/styles.xml");
    if (stylesFile) {
      const stylesXml = parser.parse(await stylesFile.async("text"));
      const styles = toArray(stylesXml?.styles?.style);
      for (const s of styles) {
        const id = String(s?.["@_styleId"] || "");
        if (!id) continue;
        const name = String(s?.name?.["@_val"] || id);
        const basedOn = s?.basedOn?.["@_val"] ? String(s.basedOn["@_val"]) : undefined;
        const outLvlRaw = s?.pPr?.outlineLvl?.["@_val"];
        const outlineLevel =
          outLvlRaw !== undefined && outLvlRaw !== ""
            ? Number(outLvlRaw)
            : undefined;
        const szRaw = s?.rPr?.sz?.["@_val"];
        const fontSizePt = szRaw ? Number(szRaw) / 2 : undefined;
        const isBold = s?.rPr && "b" in s.rPr ? parseBoolProp(s.rPr.b) : undefined;
        const isAllCaps = s?.rPr && "caps" in s.rPr ? parseBoolProp(s.rPr.caps) : undefined;

        styleMap.set(id, { id, name, basedOn, outlineLevel, fontSizePt, isBold, isAllCaps });
      }
    }

    const resolveStyle = (styleId?: string) => {
      let cur = styleId ? styleMap.get(styleId) : undefined;
      const visited = new Set<string>();
      let outlineLevel: number | undefined;
      let fontSizePt: number | undefined;
      let isBold: boolean | undefined;
      let isAllCaps: boolean | undefined;
      let name = cur?.name || styleId || "";

      while (cur && !visited.has(cur.id)) {
        visited.add(cur.id);
        if (outlineLevel === undefined && cur.outlineLevel !== undefined) {
          outlineLevel = cur.outlineLevel;
        }
        if (fontSizePt === undefined && cur.fontSizePt !== undefined) {
          fontSizePt = cur.fontSizePt;
        }
        if (isBold === undefined && cur.isBold !== undefined) {
          isBold = cur.isBold;
        }
        if (isAllCaps === undefined && cur.isAllCaps !== undefined) {
          isAllCaps = cur.isAllCaps;
        }
        if (!name && cur.name) name = cur.name;
        cur = cur.basedOn ? styleMap.get(cur.basedOn) : undefined;
      }

      return { name, outlineLevel, fontSizePt, isBold, isAllCaps };
    };

    const docFile = zip.file("word/document.xml");
    if (!docFile) return { byNormalizedText, bodyFontSizePt };

    const docXml = parser.parse(await docFile.async("text"));
    const body = docXml?.document?.body;
    const paragraphs = toArray(body?.p);
    const sizeHistogram = new Map<number, number>();

    for (const p of paragraphs) {
      const text = collectXmlText(p).join("").replace(/\s+/g, " ").trim();
      if (!text) continue;

      const pPr = p?.pPr as Record<string, unknown> | undefined;
      const styleId = (pPr?.pStyle as Record<string, unknown> | undefined)?.["@_val"];
      const resolved = resolveStyle(styleId ? String(styleId) : undefined);

      const directOutlineRaw = (pPr?.outlineLvl as Record<string, unknown> | undefined)?.["@_val"];
      const hasDirectOutline =
        directOutlineRaw !== undefined &&
        directOutlineRaw !== null &&
        String(directOutlineRaw).trim() !== "";
      const directOutlineNum = hasDirectOutline ? Number(directOutlineRaw) : NaN;
      let outlineLevel: number | null;
      if (hasDirectOutline && Number.isFinite(directOutlineNum)) {
        // In OpenXML (ECMA-376), outlineLvl 0..8 are headings 1..9 while 9 means normal body text
        // and explicitly overrides any heading level inherited from the paragraph style.
        outlineLevel =
          directOutlineNum >= 0 && directOutlineNum <= 8
            ? Math.min(4, Math.max(1, directOutlineNum + 1))
            : null;
      } else {
        outlineLevel =
          resolved.outlineLevel !== undefined && resolved.outlineLevel <= 8
            ? Math.min(4, Math.max(1, resolved.outlineLevel + 1))
            : null;
      }

      // Also inspect style name (e.g., "Title", "Heading 1", "Tiêu đề 2", "Chương")
      if (outlineLevel === null && resolved.name) {
        const m = HEADING_STYLE_NAME_RE.exec(resolved.name.trim());
        if (m) {
          outlineLevel = m[1]
            ? Math.min(4, Math.max(1, Number(m[1])))
            : /subtitle/i.test(resolved.name)
              ? 2
              : 1;
        }
      }

      const isTocStyle =
        TOC_STYLE_RE.test(resolved.name) ||
        (styleId ? TOC_STYLE_RE.test(String(styleId)) : false);

      // Inspect runs for direct font size / bold / caps
      const runs = toArray(p?.r);
      let maxRunSz = 0;
      let boldRunChars = 0;
      let totalRunChars = 0;
      let allCapsRun = false;

      for (const r of runs) {
        const rText = collectXmlText(r).join("").trim();
        if (!rText) continue;
        const rPr = r?.rPr as Record<string, unknown> | undefined;
        const szRaw = (rPr?.sz as Record<string, unknown> | undefined)?.["@_val"];
        if (szRaw) maxRunSz = Math.max(maxRunSz, Number(szRaw) / 2);
        const rBold =
          rPr && "b" in rPr ? parseBoolProp(rPr.b) : Boolean(resolved.isBold);
        if (rBold) boldRunChars += rText.length;
        if (rPr && "caps" in rPr && parseBoolProp(rPr.caps)) allCapsRun = true;
        totalRunChars += rText.length;
      }

      const fontSizePt = maxRunSz || resolved.fontSizePt || 11;
      const isBold =
        totalRunChars > 0
          ? boldRunChars / totalRunChars >= 0.8
          : Boolean(resolved.isBold);
      const isAllCaps = allCapsRun || Boolean(resolved.isAllCaps);

      const bucket = Math.round(fontSizePt * 2) / 2;
      sizeHistogram.set(bucket, (sizeHistogram.get(bucket) || 0) + text.length);

      const key = text.toLowerCase();
      if (!byNormalizedText.has(key)) {
        byNormalizedText.set(key, {
          outlineLevel,
          fontSizePt,
          isBold,
          isAllCaps,
          isTocStyle,
        });
      }
    }

    let bestCount = -1;
    for (const [sz, count] of sizeHistogram.entries()) {
      if (count > bestCount) {
        bestCount = count;
        bodyFontSizePt = sz;
      }
    }
  } catch {
    // Non-fatal: fallback cleanly to Mammoth HTML + pattern detection
  }

  return { byNormalizedText, bodyFontSizePt: Math.max(8, bodyFontSizePt) };
}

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
    const flowBlocks: FlowBlock[] = [];

    if (root) {
      const elements = collectHtmlBlocks(root);

      for (const el of elements) {
        const tag = el.tagName.toLowerCase();
        const text = readBlockText(el).replace(/\s+/g, " ").trim();
        const meta = text ? xmlMeta.byNormalizedText.get(text.toLowerCase()) : undefined;

        let heading: FlowBlock["heading"];

        if (text && !meta?.isTocStyle) {
          const isSemanticHeading = /^h[1-6]$/.test(tag);
          const isBoldPara = isBoldStandaloneParagraph(el) || Boolean(meta?.isBold);
          const isLargeFont =
            Boolean(meta) && meta!.fontSizePt >= xmlMeta.bodyFontSizePt * 1.18;
          const hasStrongVisual =
            isSemanticHeading ||
            (meta?.outlineLevel !== null && meta?.outlineLevel !== undefined) ||
            isLargeFont ||
            (isBoldPara && text.length <= 105);

          const pattern = matchHeadingPattern(text, {
            hasStrongVisual,
            allowAllCaps: isBoldPara || isLargeFont || Boolean(meta?.isAllCaps),
          });

          if (isSemanticHeading) {
            heading = {
              title: cleanHeadingTitle(text),
              rawLevel: Math.min(4, Number(tag.slice(1))),
              source: "native",
              pattern: pattern.matched ? pattern : undefined,
            };
          } else if (meta?.outlineLevel) {
            heading = {
              title: cleanHeadingTitle(text),
              rawLevel: meta.outlineLevel,
              source: "native",
              pattern: pattern.matched ? pattern : undefined,
            };
          } else if (tag === "p" && text.length <= 125) {
            if (isLargeFont && (isBoldPara || pattern.matched || text.length <= 85)) {
              const ratio = meta!.fontSizePt / xmlMeta.bodyFontSizePt;
              heading = {
                title: cleanHeadingTitle(text),
                rawLevel: pattern.matched
                  ? pattern.rank
                  : ratio >= 1.45
                    ? 1
                    : ratio >= 1.25
                      ? 2
                      : 3,
                source: "structure",
                pattern: pattern.matched ? pattern : undefined,
              };
            } else if (pattern.matched && (isBoldPara || pattern.confidence >= 0.84)) {
              heading = {
                title: cleanHeadingTitle(text),
                rawLevel: pattern.rank,
                source: "structure",
                pattern,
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
      fallbackTitle,
      unitLabelPrefix: "Mục",
      idPrefix: "docx-sec",
    });

    const title = split.detectedTitle || fallbackTitle;
    const sections =
      split.sections.length > 0
        ? split.sections
        : [
            {
              unitIndex: 1,
              unitLabel: "Mục 1",
              heading: title,
              content:
                cleanHtml ||
                `<p>${escapeHtmlText(normalizeWhitespace(result.value.replace(/<[^>]+>/g, " ")))}</p>`,
              plainText: normalizeWhitespace(result.value.replace(/<[^>]+>/g, " ")),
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
