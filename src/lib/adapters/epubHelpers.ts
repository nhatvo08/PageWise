import JSZip from "jszip";
import { XMLParser } from "fast-xml-parser";
import { parseHTML } from "linkedom";
import path from "path";
import {
  cleanHeadingTitle,
  collectHtmlBlocks,
  readBlockText,
  isBoldStandaloneParagraph,
  matchHeadingPattern,
  smartSplitFlowBlocks,
  type FlowBlock,
} from "./section-detector";
import type { RenderedSection, TocItem } from "./types";

interface RawNavEntry {
  title: string;
  filePath: string; // normalized zip path without #fragment
  fragment?: string;
  level: number;
}

function toArray<T>(val: T | T[] | undefined): T[] {
  if (!val) return [];
  return Array.isArray(val) ? val : [val];
}

function safeDecodeUriComponent(raw: string): string {
  try {
    return decodeURIComponent(raw);
  } catch {
    return raw;
  }
}

function resolveZipRelativePath(baseDir: string, href: string): {
  filePath: string;
  fragment?: string;
} {
  const [rawPath, fragment] = href.split("#");
  const decoded = safeDecodeUriComponent(rawPath || "");
  const normalized = (
    baseDir && baseDir !== "."
      ? path.posix.normalize(`${baseDir}/${decoded}`)
      : path.posix.normalize(decoded)
  ).replace(/^\/+/, "");
  return { filePath: normalized, fragment: fragment || undefined };
}

/**
 * Parses EPUB 3 Navigation Document (`<nav epub:type="toc">`) up to 4 levels deep.
 */
function parseEpub3Nav(navHtml: string, navDir: string): RawNavEntry[] {
  const entries: RawNavEntry[] = [];
  const { document } = parseHTML(navHtml);
  const navs = Array.from(document.querySelectorAll("nav"));
  const tocNav =
    navs.find((n) => {
      const epubType = n.getAttribute("epub:type") || n.getAttribute("role") || "";
      return /toc|doc-toc/i.test(epubType);
    }) || navs[0];
  if (!tocNav) return entries;

  const walkList = (ol: Element, level: number) => {
    for (const li of Array.from(ol.children)) {
      if (li.tagName.toLowerCase() !== "li") continue;
      const anchor = Array.from(li.children).find(
        (c) => c.tagName.toLowerCase() === "a" || c.tagName.toLowerCase() === "span"
      );
      const href = anchor?.getAttribute("href") || "";
      const title = cleanHeadingTitle(anchor?.textContent || "");
      if (title && href) {
        const { filePath, fragment } = resolveZipRelativePath(navDir, href);
        entries.push({
          title: title.slice(0, 140),
          filePath,
          fragment,
          level: Math.min(4, level),
        });
      }
      if (level < 4) {
        const childList = Array.from(li.children).find(
          (c) => c.tagName.toLowerCase() === "ol" || c.tagName.toLowerCase() === "ul"
        );
        if (childList) walkList(childList, level + 1);
      }
    }
  };

  const rootList = tocNav.querySelector("ol, ul");
  if (rootList) walkList(rootList, 1);
  return entries;
}

/**
 * Parses EPUB 2 NCX (`toc.ncx` `<navMap><navPoint>`) up to 4 levels deep.
 */
function parseEpub2Ncx(ncxXml: string, ncxDir: string, parser: XMLParser): RawNavEntry[] {
  const entries: RawNavEntry[] = [];
  try {
    const parsed = parser.parse(ncxXml);
    const navPoints = toArray(parsed?.ncx?.navMap?.navPoint);

    const walk = (nodes: Record<string, unknown>[], level: number) => {
      for (const node of nodes) {
        const label = node?.navLabel as Record<string, unknown> | undefined;
        const rawTitle = label?.text;
        const titleStr =
          typeof rawTitle === "object" && rawTitle !== null
            ? String((rawTitle as Record<string, unknown>)["#text"] || "")
            : String(rawTitle || "");
        const title = cleanHeadingTitle(titleStr);
        const content = node?.content as Record<string, unknown> | undefined;
        const src = content?.["@_src"] ? String(content["@_src"]) : "";

        if (title && src) {
          const { filePath, fragment } = resolveZipRelativePath(ncxDir, src);
          entries.push({
            title: title.slice(0, 140),
            filePath,
            fragment,
            level: Math.min(4, level),
          });
        }

        if (level < 4 && node?.navPoint) {
          walk(
            toArray(
              node.navPoint as
                | Record<string, unknown>
                | Record<string, unknown>[]
            ),
            level + 1
          );
        }
      }
    };

    walk(navPoints as Record<string, unknown>[], 1);
  } catch {
    // Ignore malformed NCX
  }
  return entries;
}

function readXmlTextValue(rawVal: unknown, fallback = ""): string {
  const item = Array.isArray(rawVal) ? rawVal[0] : rawVal;
  if (item == null) return fallback;
  if (typeof item === "object") {
    return String((item as Record<string, unknown>)["#text"] || fallback);
  }
  return String(item);
}

export async function parseEpubPackageMetadata(
  zip: JSZip,
  parser: XMLParser,
  fallbackTitle: string
) {
  let title = fallbackTitle;
  let author = "";
  let opfPath = "";

  const containerFile = zip.file("META-INF/container.xml");
  if (containerFile) {
    const containerObj = parser.parse(await containerFile.async("text"));
    const rootfiles = toArray(containerObj?.container?.rootfiles?.rootfile);
    if (rootfiles[0]?.["@_full-path"]) {
      opfPath = String(rootfiles[0]["@_full-path"]);
    }
  }
  if (!opfPath) {
    const opfMatch = Object.keys(zip.files).find((f) => f.toLowerCase().endsWith(".opf"));
    if (opfMatch) opfPath = opfMatch;
  }

  const opfDir = opfPath ? path.posix.dirname(opfPath) : "";
  const spineFiles: string[] = [];
  let navDocPath = "";
  let ncxPath = "";

  if (opfPath && zip.file(opfPath)) {
    const opf = parser.parse(await zip.file(opfPath)!.async("text"));
    const pkg = opf?.package;
    const meta = pkg?.metadata;
    if (meta?.title) title = readXmlTextValue(meta.title, title);
    if (meta?.creator) author = readXmlTextValue(meta.creator, "");

    const idToHref = new Map<string, string>();
    const tocIdAttr = pkg?.spine?.["@_toc"] ? String(pkg.spine["@_toc"]) : "";

    for (const item of toArray(pkg?.manifest?.item)) {
      const id = item["@_id"] ? String(item["@_id"]) : "";
      const href = item["@_href"] ? String(item["@_href"]) : "";
      const props = item["@_properties"] ? String(item["@_properties"]) : "";
      const mediaType = item["@_media-type"] ? String(item["@_media-type"]) : "";
      if (!id || !href) continue;

      idToHref.set(id, href);
      const resolved = resolveZipRelativePath(opfDir, href).filePath;
      if (/\bnav\b/i.test(props) && !navDocPath) navDocPath = resolved;
      if (
        (!ncxPath && id === tocIdAttr) ||
        mediaType === "application/x-dtbncx+xml" ||
        href.toLowerCase().endsWith(".ncx")
      ) {
        ncxPath = resolved;
      }
    }

    for (const ref of toArray(pkg?.spine?.itemref)) {
      const href = ref["@_idref"] ? idToHref.get(String(ref["@_idref"])) : undefined;
      if (href) spineFiles.push(resolveZipRelativePath(opfDir, href).filePath);
    }
  }

  if (spineFiles.length === 0) {
    const htmlEntries = Object.keys(zip.files)
      .filter((f) => /\.(xhtml|html|htm)$/i.test(f) && !zip.files[f].dir)
      .sort();
    spineFiles.push(...htmlEntries);
  }

  return { title, author, spineFiles, navDocPath, ncxPath };
}

export async function loadEpubNativeNavMap(
  zip: JSZip,
  parser: XMLParser,
  navDocPath: string,
  ncxPath: string
): Promise<Map<string, RawNavEntry[]>> {
  let nativeNavEntries: RawNavEntry[] = [];
  if (navDocPath && zip.file(navDocPath)) {
    try {
      const navHtml = await zip.file(navDocPath)!.async("text");
      nativeNavEntries = parseEpub3Nav(navHtml, path.posix.dirname(navDocPath));
    } catch {
      // Fallback to NCX
    }
  }
  if (nativeNavEntries.length === 0 && ncxPath && zip.file(ncxPath)) {
    try {
      const ncxXml = await zip.file(ncxPath)!.async("text");
      nativeNavEntries = parseEpub2Ncx(ncxXml, path.posix.dirname(ncxPath), parser);
    } catch {
      // Fallback to heading scan
    }
  }

  const navByFile = new Map<string, RawNavEntry[]>();
  for (const entry of nativeNavEntries) {
    const key = entry.filePath.toLowerCase();
    const list = navByFile.get(key);
    if (list) list.push(entry);
    else navByFile.set(key, [entry]);
  }
  return navByFile;
}

export async function readEpubSpineHtml(zip: JSZip, entryPath: string): Promise<string | null> {
  const entry = zip.file(entryPath) || zip.file(safeDecodeUriComponent(entryPath));
  return entry ? entry.async("text") : null;
}

export function buildEpubFlowBlocks(root: Element): FlowBlock[] {
  return collectHtmlBlocks(root).map((el) => {
    const tag = el.tagName.toLowerCase();
    const text = readBlockText(el).replace(/\s+/g, " ").trim();
    let heading: FlowBlock["heading"];
    if (text && /^h[1-6]$/.test(tag)) {
      const pat = matchHeadingPattern(text, { hasStrongVisual: true });
      heading = {
        title: cleanHeadingTitle(text),
        rawLevel: Math.min(4, Number(tag.slice(1))),
        source: "structure",
        pattern: pat.matched ? pat : undefined,
      };
    } else if (text && tag === "p" && isBoldStandaloneParagraph(el)) {
      const pat = matchHeadingPattern(text, { hasStrongVisual: true });
      if (pat.matched && pat.confidence >= 0.84) {
        heading = {
          title: cleanHeadingTitle(text),
          rawLevel: pat.rank,
          source: "structure",
          pattern: pat,
        };
      }
    }
    return { html: el.outerHTML, text, heading };
  });
}

export function appendEpubSpineUnit(params: {
  flowBlocks: FlowBlock[];
  fileNavEntries: RawNavEntry[];
  body: Element | null;
  cleanHtml: string;
  plain: string;
  nextUnitIdx: number;
  sections: RenderedSection[];
  toc: TocItem[];
}): number {
  const { flowBlocks, fileNavEntries, body, cleanHtml, plain, nextUnitIdx, sections, toc } = params;
  const firstNative = fileNavEntries[0];
  const headingBlocks = flowBlocks.filter((b) => b.heading);

  // Smart Balanced Splitting for long spine files (> 4500 chars) with multiple major headings
  if (plain.length > 4500 && headingBlocks.length >= 2) {
    const split = smartSplitFlowBlocks({
      blocks: flowBlocks,
      fallbackTitle: firstNative?.title || `Chương ${nextUnitIdx}`,
      unitLabelPrefix: "Chương",
      idPrefix: `epub-u${nextUnitIdx}`,
      startUnitIndex: nextUnitIdx,
    });
    sections.push(...split.sections);

    if (fileNavEntries.length > 0) {
      for (const nav of fileNavEntries) {
        const needle = nav.title.toLowerCase().slice(0, 24);
        const matchedSec =
          split.sections.find(
            (s) =>
              s.heading.toLowerCase().includes(needle) ||
              s.plainText.toLowerCase().includes(needle)
          ) || split.sections[0];
        toc.push({
          id: `epub-toc-${toc.length + 1}`,
          title: nav.title,
          unitIndex: matchedSec.unitIndex,
          level: nav.level,
          source: "native",
          ...(nav.fragment ? { anchor: nav.title } : {}),
        });
      }
    } else {
      toc.push(...split.toc);
    }

    return nextUnitIdx + split.sections.length;
  }

  const headingEl = body?.querySelector("h1, h2, h3, title");
  const heading =
    firstNative?.title ||
    cleanHeadingTitle(headingEl?.textContent || "") ||
    `Chương ${nextUnitIdx}`;

  sections.push({
    unitIndex: nextUnitIdx,
    unitLabel: `Chương ${nextUnitIdx}`,
    heading,
    content: cleanHtml,
    plainText: plain,
  });

  if (fileNavEntries.length > 0) {
    for (const nav of fileNavEntries) {
      toc.push({
        id: `epub-toc-${toc.length + 1}`,
        title: nav.title,
        unitIndex: nextUnitIdx,
        level: nav.level,
        source: "native",
        ...(nav.fragment ? { anchor: nav.title } : {}),
      });
    }
  } else {
    toc.push({
      id: `epub-ch-${nextUnitIdx}`,
      title: heading.slice(0, 140),
      unitIndex: nextUnitIdx,
      level: 1,
      source: "structure",
    });

    const baseLower = heading.toLowerCase();
    for (const hb of headingBlocks) {
      const subTitle = hb.heading!.title;
      if (!subTitle || subTitle.toLowerCase() === baseLower) continue;
      toc.push({
        id: `epub-sub-${toc.length + 1}`,
        title: subTitle.slice(0, 140),
        unitIndex: nextUnitIdx,
        level: Math.min(4, Math.max(2, hb.heading!.rawLevel)),
        source: "structure",
        anchor: subTitle.slice(0, 100),
      });
    }
  }

  return nextUnitIdx + 1;
}
