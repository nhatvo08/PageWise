import { prepareWordDrawings } from "./word-graphics";
import { DOMParser, parseHTML } from "linkedom";
import mammoth from "mammoth";
import sanitizeHtml from "sanitize-html";
import {
  PAPER_SIZES,
  clampMargin,
  firstLineOptions,
  gapOptions,
  lineOptions,
  pageSetup,
  wordArticle,
  wordFonts,
  type PaperSize,
} from "./word-source";

const HIGHLIGHT_MAP: Record<string, string> = {
  yellow: "#fde68a",
  green: "#bbf7d0",
  cyan: "#a5f3fc",
  magenta: "#fbcfe8",
  blue: "#bfdbfe",
  red: "#fecaca",
  lightGray: "#e2e8f0",
};

function runStyle(run: Element) {
  const value = (tag: string, attr = "val") =>
    run.getElementsByTagName("w:" + tag)[0]?.getAttribute("w:" + attr);
  const color = value("color");
  const font = value("rFonts", "ascii");
  const size = Number(value("sz")) / 2;
  const fill = value("shd", "fill");
  const hl = value("highlight");
  return {
    css: [
      color && /^[a-f\d]{6}$/i.test(color) && "color: #" + color,
      size >= 6 && size <= 96 && "font-size: " + size + "pt",
      font && wordFonts.includes(font) && "font-family: " + font,
    ]
      .filter(Boolean)
      .join("; "),
    highlight:
      fill && /^[a-f\d]{6}$/i.test(fill)
        ? "#" + fill
        : hl && HIGHLIGHT_MAP[hl]
          ? HIGHLIGHT_MAP[hl]
          : undefined,
  };
}

function decorate(block: Element, paragraph: Element) {
  const align = paragraph.getElementsByTagName("w:jc")[0]?.getAttribute("w:val");
  if (align && ["left", "right", "center", "both"].includes(align)) {
    block.setAttribute("style", "text-align: " + (align === "both" ? "justify" : align));
  }
  const layout = (tag: string, key: string) =>
    Number(paragraph.getElementsByTagName("w:" + tag)[0]?.getAttribute("w:" + key) ?? NaN);
  const line = layout("spacing", "line") / 240;
  const before = layout("spacing", "before") / 20;
  const gap = layout("spacing", "after") / 20;
  const indent = layout("ind", "left") / 20;
  const firstLine = layout("ind", "firstLine") / 20;
  const css = [
    block.getAttribute("style"),
    lineOptions.includes(line) && "line-height: " + line,
    gapOptions.includes(before) && "margin-top: " + before + "pt",
    gapOptions.includes(gap) && "margin-bottom: " + gap + "pt",
    indent > 0 && indent <= 108 && "margin-left: " + indent + "pt",
    firstLine > 0 && firstLineOptions.includes(firstLine) && "text-indent: " + firstLine + "pt",
  ];
  if (css.some(Boolean)) block.setAttribute("style", css.filter(Boolean).join("; "));

  const runs = Array.from(paragraph.getElementsByTagName("w:r"))
    .map(run => ({
      text: Array.from(run.getElementsByTagName("w:t"))
        .map(n => n.textContent)
        .join(""),
      ...runStyle(run),
    }))
    .filter(r => r.text);
  if (!runs.length || runs.map(r => r.text).join("") !== block.textContent) return;

  const doc = block.ownerDocument;
  const walker = doc.createTreeWalker(block, 4);
  const nodes: Node[] = [];
  while (walker.nextNode()) nodes.push(walker.currentNode);
  let index = 0;
  let offset = 0;
  for (const node of nodes) {
    let rest = node.textContent ?? "";
    const fragment = doc.createDocumentFragment();
    while (rest && index < runs.length) {
      const run = runs[index];
      const len = Math.min(rest.length, run.text.length - offset);
      let part: Node = doc.createTextNode(rest.slice(0, len));
      if (run.css) {
        const span = doc.createElement("span");
        span.setAttribute("style", run.css);
        span.appendChild(part);
        part = span;
      }
      if (run.highlight) {
        const mark = doc.createElement("mark");
        mark.setAttribute("data-color", run.highlight);
        mark.setAttribute("style", "background-color: " + run.highlight);
        mark.appendChild(part);
        part = mark;
      }
      fragment.appendChild(part);
      rest = rest.slice(len);
      offset += len;
      if (offset === run.text.length) {
        index++;
        offset = 0;
      }
    }
    if (node.textContent) node.parentNode?.replaceChild(fragment, node);
  }
}

function detectPaperSize(widthTwips: number, heightTwips: number): PaperSize {
  const wMm = (widthTwips * 25.4) / 1440;
  const hMm = (heightTwips * 25.4) / 1440;
  const shortSide = Math.min(wMm, hMm);
  const longSide = Math.max(wMm, hMm);
  let best: PaperSize = "A4";
  let bestDiff = Infinity;
  for (const [name, [pw, ph]] of Object.entries(PAPER_SIZES) as [PaperSize, [number, number]][]) {
    const diff = Math.abs(shortSide - pw) + Math.abs(longSide - ph);
    if (diff < bestDiff) {
      bestDiff = diff;
      best = name;
    }
  }
  return bestDiff < 18 ? best : "A4";
}

function parseZoneText(el: Element): string {
  return Array.from(el.getElementsByTagName("w:t"))
    .map(t => t.textContent)
    .join("")
    .replace(/\s*\/\s*$/, "")
    .trimEnd()
    .slice(0, 160);
}

type PreparedWordZip = Awaited<ReturnType<typeof prepareWordDrawings>>["zip"];
type ParsedDocument = ReturnType<typeof parseHTML>["document"];

async function convertWordToSafeHtml(prepared: Buffer): Promise<string> {
  const result = await mammoth.convertToHtml(
    { buffer: prepared },
    {
      styleMap: ["u => u", "strike => s", "br[type='page'] => br.pw-break:fresh"],
      convertImage: mammoth.images.imgElement(async image => {
        if (!["image/png", "image/jpeg", "image/webp", "image/gif"].includes(image.contentType)) {
          return { src: "" };
        }
        const b64 = await image.read("base64");
        if (b64.length > 1_500_000) return { src: "" };
        return { src: `data:${image.contentType};base64,${b64}` };
      }),
    },
  );
  return sanitizeHtml(result.value, {
    allowedTags: [...sanitizeHtml.defaults.allowedTags, "u", "s", "img"],
    allowedAttributes: {
      ...sanitizeHtml.defaults.allowedAttributes,
      br: ["class"],
      img: ["src", "alt"],
      td: ["colspan", "rowspan"],
      th: ["colspan", "rowspan"],
    },
    allowedSchemes: ["http", "https", "mailto", "data"],
  });
}

function upgradeWordImages(document: ParsedDocument): void {
  // Upgrade imported <img> tags inside paragraphs to standard WordImage figures
  for (const img of Array.from(document.body.querySelectorAll("img"))) {
    const src = img.getAttribute("src") ?? "";
    if (!src) {
      img.remove();
      continue;
    }
    const fig = document.createElement("figure");
    fig.setAttribute("data-word-image", "true");
    fig.setAttribute("data-align", "center");
    fig.setAttribute("data-width", "80");
    const cloned = document.createElement("img");
    cloned.setAttribute("src", src);
    cloned.setAttribute("alt", img.getAttribute("alt") ?? "");
    fig.appendChild(cloned);
    if (img.parentElement?.tagName === "P" && img.parentElement.textContent?.trim() === "") {
      img.parentElement.replaceWith(fig);
    } else {
      img.replaceWith(fig);
    }
  }
}

async function reconstructFootnotes(document: ParsedDocument, zip: PreparedWordZip): Promise<void> {
  const fnXml = await zip.file("word/footnotes.xml")?.async("string");
  if (!fnXml || fnXml.length > 500_000) return;
  const fnDoc = new DOMParser().parseFromString(fnXml, "text/xml").documentElement as unknown as Element;
  const fnMap = new Map<string, string>();
  for (const fn of Array.from(fnDoc.getElementsByTagName("w:footnote"))) {
    const id = fn.getAttribute("w:id");
    if (!id || Number(id) <= 0) continue;
    const text = Array.from(fn.getElementsByTagName("w:t"))
      .map(t => t.textContent)
      .join("")
      .trim();
    if (text) fnMap.set(id, text);
  }
  if (fnMap.size === 0) return;
  for (const a of Array.from(document.body.querySelectorAll('a[href^="#footnote-"]'))) {
    const id = a.getAttribute("href")?.replace("#footnote-", "") ?? "";
    const note = fnMap.get(id);
    if (!note) continue;
    const sup = document.createElement("sup");
    sup.setAttribute("data-word-footnote", `fn-${id}`);
    sup.setAttribute("data-note", note);
    const target = a.parentElement?.tagName === "SUP" ? a.parentElement : a;
    target.replaceWith(sup);
  }
  // Remove mammoth's appended footnotes <ol> list if it matches
  for (const ol of Array.from(document.body.querySelectorAll("ol"))) {
    if (ol.querySelector('li[id^="footnote-"]')) ol.remove();
  }
}

function applyParagraphDecorations(root: Element, document: ParsedDocument): void {
  const paragraphs = Array.from(root.getElementsByTagName("w:p"))
    .map(p => ({
      p,
      text: Array.from(p.getElementsByTagName("w:t"))
        .map(t => t.textContent)
        .join(""),
    }))
    .filter(item => item.text);
  let at = 0;
  for (const block of document.body.querySelectorAll("p,h1,h2,h3,h4,h5,h6,li")) {
    for (let i = at; i < Math.min(paragraphs.length, at + 10); i++) {
      if (paragraphs[i].text !== block.textContent) continue;
      decorate(block, paragraphs[i].p);
      at = i + 1;
      break;
    }
  }
  for (const mark of document.body.querySelectorAll("br.pw-break")) {
    const br = document.createElement("div");
    br.setAttribute("data-page-break", "true");
    if (mark.parentElement?.tagName === "P" && mark.parentElement.childNodes.length === 1) {
      mark.parentElement.replaceWith(br);
    } else {
      mark.replaceWith(br);
    }
  }
}

async function parseHeaderFooterZones(page: ReturnType<typeof pageSetup>, zip: PreparedWordZip): Promise<void> {
  for (const key of ["header", "footer"] as const) {
    const part = await zip.file("word/" + key + "1.xml")?.async("string");
    if (!part || part.length > 500_000) continue;
    const doc = new DOMParser().parseFromString(part, "text/xml").documentElement as unknown as Element;
    const tblCells = Array.from(doc.getElementsByTagName("w:tc"));
    if (tblCells.length === 3) {
      page[key] = parseZoneText(tblCells[0]);
      const center = parseZoneText(tblCells[1]);
      const right = parseZoneText(tblCells[2]);
      if (key === "header") {
        if (center) page.headerCenter = center;
        if (right) page.headerRight = right;
      } else {
        if (center) page.footerCenter = center;
        if (right) page.footerRight = right;
      }
    } else {
      page[key] = parseZoneText(doc);
    }
    if (key === "footer") {
      const instr = Array.from(doc.getElementsByTagName("w:instrText")).map(t => t.textContent ?? "");
      page.numbered = instr.some(s => /\bPAGE\b/.test(s));
      if (page.numbered && instr.some(s => /\bNUMPAGES\b/.test(s))) {
        page.numberFormat = "page-of-total";
      }
    }
  }
}

async function extractPageSetup(root: Element, zip: PreparedWordZip) {
  const page = pageSetup("");
  const size = root.getElementsByTagName("w:pgSz")[0];
  page.landscape = size?.getAttribute("w:orient") === "landscape";
  const wTwips = Number(size?.getAttribute("w:w")) || 0;
  const hTwips = Number(size?.getAttribute("w:h")) || 0;
  if (wTwips > 0 && hTwips > 0) page.paper = detectPaperSize(wTwips, hTwips);

  const pgMar = root.getElementsByTagName("w:pgMar")[0];
  if (pgMar) {
    const readMm = (attr: string) => {
      const raw = Number(pgMar.getAttribute("w:" + attr));
      return raw > 0 ? clampMargin(Math.round((raw * 25.4) / 1440), 20) : 20;
    };
    const [top, bottom, left, right] = [readMm("top"), readMm("bottom"), readMm("left"), readMm("right")];
    page.margin = left;
    if (!(top === left && bottom === left && right === left)) {
      page.marginTop = top;
      page.marginBottom = bottom;
      page.marginLeft = left;
      page.marginRight = right;
    }
  }

  const cols = Number(root.getElementsByTagName("w:cols")[0]?.getAttribute("w:num"));
  if (cols === 2 || cols === 3) page.columns = cols;
  if (root.getElementsByTagName("w:titlePg").length > 0) page.differentFirstPage = true;
  await parseHeaderFooterZones(page, zip);
  return page;
}

function applyTableCellStyles(root: Element, document: ParsedDocument): void {
  const cells = Array.from(root.getElementsByTagName("w:tc")).filter(
    c => !Array.from(c.getElementsByTagName("w:vMerge")).some(v => v.getAttribute("w:val") !== "restart"),
  );
  Array.from(document.body.querySelectorAll("td,th")).forEach((cell, i) => {
    const tcPr = cells[i]?.getElementsByTagName("w:tcPr")[0];
    if (!tcPr) return;
    const shade = tcPr.getElementsByTagName("w:shd")[0]?.getAttribute("w:fill");
    const vAlign = tcPr.getElementsByTagName("w:vAlign")[0]?.getAttribute("w:val");
    const styles: string[] = [];
    if (shade && /^[a-f0-9]{6}$/i.test(shade)) styles.push("background-color: #" + shade);
    if (vAlign === "center") styles.push("vertical-align: middle");
    else if (vAlign === "bottom" || vAlign === "top") styles.push("vertical-align: " + vAlign);
    if (styles.length) cell.setAttribute("style", styles.join("; "));
  });
}

export async function readWord(buffer: Buffer) {
  const { buffer: prepared, zip, xml, restore } = await prepareWordDrawings(buffer);
  const safe = await convertWordToSafeHtml(prepared);
  if (!xml || xml.length > 8_000_000) return "<article>" + safe + "</article>";
  const root = new DOMParser().parseFromString(xml, "text/xml").documentElement as unknown as Element;
  const { document } = parseHTML("<html><body>" + safe + "</body></html>");

  upgradeWordImages(document);
  await reconstructFootnotes(document, zip);
  applyParagraphDecorations(root, document);
  const page = await extractPageSetup(root, zip);
  applyTableCellStyles(root, document);

  return wordArticle(restore(document.body.innerHTML), page);
}
