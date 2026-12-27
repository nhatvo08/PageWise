import JSZip from "jszip";
import { XMLParser } from "fast-xml-parser";
import {
  cleanHeadingTitle,
  collectHtmlBlocks,
  readBlockText,
  isBoldStandaloneParagraph,
  matchHeadingPattern,
  type FlowBlock,
} from "./section-detector";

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

interface DocxXmlMetadata {
  byNormalizedText: Map<string, DocxParagraphStyleMeta>;
  bodyFontSizePt: number;
}

const HEADING_STYLE_NAME_RE =
  /^(?:heading|tiêu\s*đề|tieu\s*de|chương|chuong|title|subtitle)\s*(\d)?$/i;
const TOC_STYLE_RE = /^(?:toc|table\s+of\s+contents|mục\s+lục)/i;

export function escapeHtmlText(text: string): string {
  return text
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;");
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

function parseStyleMap(stylesXml: Record<string, unknown>): Map<string, StyleDef> {
  const styleMap = new Map<string, StyleDef>();
  const stylesRoot = stylesXml?.styles as Record<string, unknown> | undefined;
  const styles = toArray(
    stylesRoot?.style as Record<string, unknown> | Record<string, unknown>[] | undefined
  );

  for (const s of styles) {
    const id = String(s?.["@_styleId"] || "");
    if (!id) continue;
    const nameObj = s?.name as Record<string, unknown> | undefined;
    const basedOnObj = s?.basedOn as Record<string, unknown> | undefined;
    const pPr = s?.pPr as Record<string, unknown> | undefined;
    const rPr = s?.rPr as Record<string, unknown> | undefined;

    const name = String(nameObj?.["@_val"] || id);
    const basedOn = basedOnObj?.["@_val"] ? String(basedOnObj["@_val"]) : undefined;
    const outLvlRaw = (pPr?.outlineLvl as Record<string, unknown> | undefined)?.["@_val"];
    const outlineLevel =
      outLvlRaw !== undefined && outLvlRaw !== "" ? Number(outLvlRaw) : undefined;
    const szRaw = (rPr?.sz as Record<string, unknown> | undefined)?.["@_val"];
    const fontSizePt = szRaw ? Number(szRaw) / 2 : undefined;
    const isBold = rPr && "b" in rPr ? parseBoolProp(rPr.b) : undefined;
    const isAllCaps = rPr && "caps" in rPr ? parseBoolProp(rPr.caps) : undefined;

    styleMap.set(id, { id, name, basedOn, outlineLevel, fontSizePt, isBold, isAllCaps });
  }
  return styleMap;
}

function resolveStyleDef(styleMap: Map<string, StyleDef>, styleId?: string) {
  let cur = styleId ? styleMap.get(styleId) : undefined;
  const visited = new Set<string>();
  let outlineLevel: number | undefined;
  let fontSizePt: number | undefined;
  let isBold: boolean | undefined;
  let isAllCaps: boolean | undefined;
  let name = cur?.name || styleId || "";

  while (cur && !visited.has(cur.id)) {
    visited.add(cur.id);
    if (outlineLevel === undefined && cur.outlineLevel !== undefined) outlineLevel = cur.outlineLevel;
    if (fontSizePt === undefined && cur.fontSizePt !== undefined) fontSizePt = cur.fontSizePt;
    if (isBold === undefined && cur.isBold !== undefined) isBold = cur.isBold;
    if (isAllCaps === undefined && cur.isAllCaps !== undefined) isAllCaps = cur.isAllCaps;
    if (!name && cur.name) name = cur.name;
    cur = cur.basedOn ? styleMap.get(cur.basedOn) : undefined;
  }

  return { name, outlineLevel, fontSizePt, isBold, isAllCaps };
}

function resolveParagraphOutlineLevel(
  pPr: Record<string, unknown> | undefined,
  resolved: ReturnType<typeof resolveStyleDef>
): number | null {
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
  return outlineLevel;
}

function analyzeParagraphRuns(
  p: Record<string, unknown>,
  resolved: ReturnType<typeof resolveStyleDef>
) {
  const runs = toArray(p?.r as Record<string, unknown> | Record<string, unknown>[] | undefined);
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
    const rBold = rPr && "b" in rPr ? parseBoolProp(rPr.b) : Boolean(resolved.isBold);
    if (rBold) boldRunChars += rText.length;
    if (rPr && "caps" in rPr && parseBoolProp(rPr.caps)) allCapsRun = true;
    totalRunChars += rText.length;
  }

  return {
    fontSizePt: maxRunSz || resolved.fontSizePt || 11,
    isBold: totalRunChars > 0 ? boldRunChars / totalRunChars >= 0.8 : Boolean(resolved.isBold),
    isAllCaps: allCapsRun || Boolean(resolved.isAllCaps),
  };
}

function pickDominantFontSize(sizeHistogram: Map<number, number>): number {
  let bodyFontSizePt = 11;
  let bestCount = -1;
  for (const [sz, count] of sizeHistogram.entries()) {
    if (count > bestCount) {
      bestCount = count;
      bodyFontSizePt = sz;
    }
  }
  return Math.max(8, bodyFontSizePt);
}

/**
 * Inspects `word/styles.xml` and `word/document.xml` directly so custom Vietnamese/academic styles
 * with `<w:outlineLvl>`, large font sizes, or bold standalone paragraphs are recognized accurately
 * even when Mammoth converts them to plain `<p>` tags.
 */
export async function extractDocxXmlMetadata(buffer: Buffer): Promise<DocxXmlMetadata> {
  const byNormalizedText = new Map<string, DocxParagraphStyleMeta>();
  const sizeHistogram = new Map<number, number>();

  try {
    const zip = await JSZip.loadAsync(buffer);
    const parser = new XMLParser({
      ignoreAttributes: false,
      attributeNamePrefix: "@_",
      removeNSPrefix: true,
      trimValues: false,
      parseTagValue: false,
    });

    const stylesFile = zip.file("word/styles.xml");
    const styleMap = stylesFile
      ? parseStyleMap(parser.parse(await stylesFile.async("text")))
      : new Map<string, StyleDef>();

    const docFile = zip.file("word/document.xml");
    if (!docFile) return { byNormalizedText, bodyFontSizePt: 11 };

    const docXml = parser.parse(await docFile.async("text"));
    const paragraphs = toArray(
      docXml?.document?.body?.p as Record<string, unknown> | Record<string, unknown>[] | undefined
    );

    for (const p of paragraphs) {
      const text = collectXmlText(p).join("").replace(/\s+/g, " ").trim();
      if (!text) continue;

      const pPr = p?.pPr as Record<string, unknown> | undefined;
      const styleId = (pPr?.pStyle as Record<string, unknown> | undefined)?.["@_val"];
      const resolved = resolveStyleDef(styleMap, styleId ? String(styleId) : undefined);
      const outlineLevel = resolveParagraphOutlineLevel(pPr, resolved);
      const isTocStyle =
        TOC_STYLE_RE.test(resolved.name) ||
        (styleId ? TOC_STYLE_RE.test(String(styleId)) : false);
      const { fontSizePt, isBold, isAllCaps } = analyzeParagraphRuns(p, resolved);

      const bucket = Math.round(fontSizePt * 2) / 2;
      sizeHistogram.set(bucket, (sizeHistogram.get(bucket) || 0) + text.length);

      const key = text.toLowerCase();
      if (!byNormalizedText.has(key)) {
        byNormalizedText.set(key, { outlineLevel, fontSizePt, isBold, isAllCaps, isTocStyle });
      }
    }
  } catch {
    // Non-fatal: fallback cleanly to Mammoth HTML + pattern detection
  }

  return { byNormalizedText, bodyFontSizePt: pickDominantFontSize(sizeHistogram) };
}

function detectDocxElementHeading(
  el: Element,
  text: string,
  xmlMeta: DocxXmlMetadata
): FlowBlock["heading"] {
  const meta = text ? xmlMeta.byNormalizedText.get(text.toLowerCase()) : undefined;
  if (!text || meta?.isTocStyle) return undefined;

  const tag = el.tagName.toLowerCase();
  const isSemanticHeading = /^h[1-6]$/.test(tag);
  const isBoldPara = isBoldStandaloneParagraph(el) || Boolean(meta?.isBold);
  const isLargeFont = Boolean(meta) && meta!.fontSizePt >= xmlMeta.bodyFontSizePt * 1.18;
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
    return {
      title: cleanHeadingTitle(text),
      rawLevel: Math.min(4, Number(tag.slice(1))),
      source: "native",
      pattern: pattern.matched ? pattern : undefined,
    };
  }
  if (meta?.outlineLevel) {
    return {
      title: cleanHeadingTitle(text),
      rawLevel: meta.outlineLevel,
      source: "native",
      pattern: pattern.matched ? pattern : undefined,
    };
  }
  if (tag !== "p" || text.length > 125) return undefined;

  if (isLargeFont && (isBoldPara || pattern.matched || text.length <= 85)) {
    const ratio = meta!.fontSizePt / xmlMeta.bodyFontSizePt;
    return {
      title: cleanHeadingTitle(text),
      rawLevel: pattern.matched ? pattern.rank : ratio >= 1.45 ? 1 : ratio >= 1.25 ? 2 : 3,
      source: "structure",
      pattern: pattern.matched ? pattern : undefined,
    };
  }
  if (pattern.matched && (isBoldPara || pattern.confidence >= 0.84)) {
    return {
      title: cleanHeadingTitle(text),
      rawLevel: pattern.rank,
      source: "structure",
      pattern,
    };
  }
  return undefined;
}

export function buildDocxFlowBlocks(root: Element, xmlMeta: DocxXmlMetadata): FlowBlock[] {
  return collectHtmlBlocks(root).map((el) => {
    const text = readBlockText(el).replace(/\s+/g, " ").trim();
    return {
      html: el.outerHTML,
      text,
      heading: detectDocxElementHeading(el, text, xmlMeta),
    };
  });
}
