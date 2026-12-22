import JSZip from "jszip";
import { XMLParser } from "fast-xml-parser";
import sanitizeHtml from "sanitize-html";
import { parseHTML } from "linkedom";
import path from "path";
import { assertSafeZipArchive } from "./zip-safety";
import {
  cleanHeadingTitle,
  collectHtmlBlocks,
  readBlockText,
  isBoldStandaloneParagraph,
  matchHeadingPattern,
  normalizeTocLevels,
  smartSplitFlowBlocks,
  type FlowBlock,
} from "./section-detector";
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
      const rootfiles = toArray(containerObj?.container?.rootfiles?.rootfile);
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
    let navDocPath = "";
    let ncxPath = "";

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
      const tocIdAttr = pkg?.spine?.["@_toc"] ? String(pkg.spine["@_toc"]) : "";

      for (const item of manifestItems) {
        const id = item["@_id"] ? String(item["@_id"]) : "";
        const href = item["@_href"] ? String(item["@_href"]) : "";
        const props = item["@_properties"] ? String(item["@_properties"]) : "";
        const mediaType = item["@_media-type"] ? String(item["@_media-type"]) : "";

        if (id && href) {
          idToHref.set(id, href);
          const resolved = resolveZipRelativePath(opfDir, href).filePath;
          if (/\bnav\b/i.test(props) && !navDocPath) {
            navDocPath = resolved;
          }
          if (
            (!ncxPath && id === tocIdAttr) ||
            mediaType === "application/x-dtbncx+xml" ||
            href.toLowerCase().endsWith(".ncx")
          ) {
            ncxPath = resolved;
          }
        }
      }

      const itemrefs = toArray(pkg?.spine?.itemref);
      for (const ref of itemrefs) {
        const idref = ref["@_idref"];
        const href = idref ? idToHref.get(String(idref)) : undefined;
        if (href) {
          spineFiles.push(resolveZipRelativePath(opfDir, href).filePath);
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

    // Extract official EPUB 3 Nav or EPUB 2 NCX TOC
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

    // Group native TOC entries by normalized spine file path
    const navByFile = new Map<string, RawNavEntry[]>();
    for (const entry of nativeNavEntries) {
      const key = entry.filePath.toLowerCase();
      const list = navByFile.get(key);
      if (list) list.push(entry);
      else navByFile.set(key, [entry]);
    }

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

      const entry = zip.file(entryPath) || zip.file(safeDecodeUriComponent(entryPath));
      if (!entry) continue;

      const rawHtml = await entry.async("text");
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
      const firstNative = fileNavEntries[0];

      const domBlocks = root ? collectHtmlBlocks(root) : [];

      const flowBlocks: FlowBlock[] = domBlocks.map((el) => {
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

        // Prefer native nav entries mapped onto the newly split units if available
        if (fileNavEntries.length > 0) {
          for (const nav of fileNavEntries) {
            const matchedSec =
              split.sections.find((s) =>
                s.heading.toLowerCase().includes(nav.title.toLowerCase().slice(0, 24)) ||
                s.plainText.toLowerCase().includes(nav.title.toLowerCase().slice(0, 24))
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

        nextUnitIdx += split.sections.length;
        continue;
      }

      // Normal spine file -> 1 unit, with native multi-level nav entries or internal subheadings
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

        // Include distinct internal subheadings (h2-h4) as intra-unit TOC entries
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

      nextUnitIdx++;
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
      toc: normalizeTocLevels(toc),
      sections,
      chunks: chunkSections(sections),
    };
  },
};
