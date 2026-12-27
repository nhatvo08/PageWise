import { parseHTML } from "linkedom";
import sanitizeHtml from "sanitize-html";
import {
  AlignmentType,
  BorderStyle,
  Document,
  ExternalHyperlink,
  Footer,
  FootnoteReferenceRun,
  Header,
  HeadingLevel,
  Packer,
  PageBreak,
  PageOrientation,
  Paragraph,
  Table,
  TableCell,
  TableRow,
  TextRun,
  VerticalAlign,
  WidthType,
  type IRunOptions,
  type ParagraphChild,
} from "docx";
import { extractFigures } from "./word-graphics";
import {
  CALLOUT_DOCX_STYLES,
  DOCX_NO_BORDERS,
  WORD_ALIGN_MAP,
  buildHeaderFooterZone,
  buildImageParagraphs,
} from "./word-export-helpers";
import {
  PAPER_SIZES,
  firstLineOptions,
  gapOptions,
  lineOptions,
  pageSetup,
  pageSize,
  resolvedMargins,
  wordColor,
  wordFonts,
  wordHtml,
} from "./word-source";

const children = (node: Node) => Array.from(node.childNodes);
const tag = (node: Node) => node.nodeName.toLowerCase();
const headings = [
  HeadingLevel.HEADING_1,
  HeadingLevel.HEADING_2,
  HeadingLevel.HEADING_3,
  HeadingLevel.HEADING_4,
  HeadingLevel.HEADING_5,
  HeadingLevel.HEADING_6,
];
const valignMap = {
  top: VerticalAlign.TOP,
  middle: VerticalAlign.CENTER,
  bottom: VerticalAlign.BOTTOM,
};

interface ExportContext {
  footnotes: Record<number, { children: Paragraph[] }>;
  nextFootnoteId: number;
  headings: { level: number; text: string }[];
  maxWidthPx: number;
}

function runs(node: Node, ctx: ExportContext, inherited: IRunOptions = {}): ParagraphChild[] {
  if (node.nodeType === 3) return [new TextRun({ ...inherited, text: node.textContent ?? "" })];
  if (node.nodeType !== 1) return [];
  const el = node as HTMLElement;
  const kind = tag(node);
  if (kind === "br") return [new TextRun({ break: 1 })];
  if (kind === "span" && el.getAttribute("data-word-math") === "inline") {
    const latex = el.getAttribute("data-latex") || el.textContent || "";
    return [new TextRun({ ...inherited, text: latex, font: "Cambria Math", italics: true })];
  }
  if (kind === "sup" && el.hasAttribute("data-word-footnote")) {
    const note = el.getAttribute("data-note") || "";
    const id = ctx.nextFootnoteId++;
    ctx.footnotes[id] = { children: [new Paragraph(note)] };
    return [new FootnoteReferenceRun(id)];
  }
  if (kind === "a") {
    const link = el.getAttribute("href") ?? "";
    if (/^(https?:\/\/|mailto:)/i.test(link)) {
      return [
        new ExternalHyperlink({
          link,
          children: [
            new TextRun({
              ...inherited,
              text: el.textContent || link,
              color: "1D60B1",
              underline: {},
            }),
          ],
        }),
      ];
    }
  }
  const size = parseFloat(el.style.fontSize);
  const font = el.style.fontFamily?.replace(/["']/g, "");
  const markColor =
    kind === "mark"
      ? (wordColor(el.getAttribute("data-color") || el.style.backgroundColor || "")?.slice(1) ?? "FDE68A")
      : undefined;
  const next: IRunOptions = {
    ...inherited,
    ...(["strong", "b"].includes(kind) && { bold: true }),
    ...(["em", "i"].includes(kind) && { italics: true }),
    ...(kind === "sup" && { superScript: true }),
    ...(kind === "sub" && { subScript: true }),
    ...(kind === "u" && { underline: {} }),
    ...(["del", "s"].includes(kind) && { strike: true }),
    ...(markColor && { shading: { fill: markColor } }),
    ...(kind === "code" && { font: "Courier New" }),
    ...(wordFonts.includes(font) && { font }),
    ...(size >= 6 && size <= 96 && { size: Math.round(size * (el.style.fontSize.endsWith("px") ? 1.5 : 2)) }),
    ...(wordColor(el.style.color ?? "") && { color: wordColor(el.style.color)?.slice(1) }),
  };
  return children(node).flatMap(child => runs(child, ctx, next));
}

function buildCalloutBlock(el: HTMLElement, ctx: ExportContext, depth: number): Table {
  const kind = el.getAttribute("data-word-callout") || "note";
  const theme = CALLOUT_DOCX_STYLES[kind] ?? CALLOUT_DOCX_STYLES.note;
  const inner = blocks(el, ctx, depth);
  return new Table({
    width: { size: 100, type: WidthType.PERCENTAGE },
    rows: [
      new TableRow({
        children: [
          new TableCell({
            shading: { fill: theme.fill },
            borders: {
              top: { style: BorderStyle.NONE, size: 0, color: theme.fill },
              bottom: { style: BorderStyle.NONE, size: 0, color: theme.fill },
              right: { style: BorderStyle.NONE, size: 0, color: theme.fill },
              left: { style: BorderStyle.SINGLE, size: 24, color: theme.border },
            },
            margins: { top: 120, bottom: 120, left: 180, right: 160 },
            children: inner.length ? inner : [new Paragraph("")],
          }),
        ],
      }),
    ],
  });
}

function buildTocBlocks(ctx: ExportContext): Paragraph[] {
  return [
    new Paragraph({
      spacing: { before: 120, after: 80 },
      children: [new TextRun({ text: "Table of Contents", bold: true, color: "173F70", size: 24 })],
    }),
    ...ctx.headings.map(
      h =>
        new Paragraph({
          indent: { left: (h.level - 1) * 280 },
          spacing: { after: 40 },
          children: [new TextRun({ text: h.text, size: 20, color: "334155" })],
        }),
    ),
  ];
}

function buildTableCell(cell: Element, borderStyle: string, ctx: ExportContext, depth: number): TableCell {
  const cellEl = cell as HTMLElement;
  const content = blocks(cell, ctx, depth);
  const vAlign = valignMap[cellEl.style.verticalAlign as keyof typeof valignMap];
  const cellBorders =
    borderStyle === "none"
      ? DOCX_NO_BORDERS
      : borderStyle === "minimal"
        ? { ...DOCX_NO_BORDERS, bottom: { style: BorderStyle.SINGLE, size: 4, color: "CBD5E1" } }
        : undefined;
  const bg = wordColor(cellEl.style.backgroundColor ?? "");
  return new TableCell({
    children: content.length ? content : [new Paragraph("")],
    ...(vAlign && { verticalAlign: vAlign }),
    ...(cellBorders && { borders: cellBorders }),
    ...((tag(cell) === "th" || bg) && { shading: { fill: bg?.slice(1) ?? "E7EFFB" } }),
    rowSpan: Math.max(1, Math.min(100, Number(cell.getAttribute("rowspan")) || 1)),
    columnSpan: Math.max(1, Math.min(100, Number(cell.getAttribute("colspan")) || 1)),
  });
}

function buildTableBlock(el: HTMLElement, ctx: ExportContext, depth: number): Table | null {
  const borderStyle = el.getAttribute("data-border") || "default";
  const rows = Array.from(el.querySelectorAll("tr"))
    .filter(tr => tr.closest("table") === el)
    .map(tr => {
      const cells = Array.from(tr.children).map(cell => buildTableCell(cell, borderStyle, ctx, depth));
      const isHeader = tr.children.length > 0 && Array.from(tr.children).every(c => tag(c) === "th");
      return new TableRow({ children: cells, ...(isHeader && { tableHeader: true }) });
    });
  return rows.length ? new Table({ rows, width: { size: 100, type: WidthType.PERCENTAGE } }) : null;
}

function buildListBlocks(el: HTMLElement, name: string, ctx: ExportContext, depth: number): (Paragraph | Table)[] {
  const out: (Paragraph | Table)[] = [];
  const isTaskList = el.getAttribute("data-type") === "taskList";
  let index = Math.max(1, Number(el.getAttribute("start")) || 1);
  const nested = (child: Node) => ["ol", "ul"].includes(tag(child));
  for (const item of Array.from(el.children)) {
    const itemEl = item as HTMLElement;
    const parts = children(item);
    const checked = itemEl.getAttribute("data-checked") === "true";
    const listIndent = isTaskList
      ? { indent: { left: (depth + 1) * 360 } }
      : name === "ul"
        ? { bullet: { level: Math.min(depth, 8) } }
        : { indent: { left: (depth + 1) * 480 } };
    const prefix = isTaskList
      ? [new TextRun({ text: checked ? "☑ " : "☐ ", font: "Segoe UI Symbol" })]
      : name === "ol"
        ? [new TextRun(index++ + ". ")]
        : [];
    out.push(
      new Paragraph({
        ...listIndent,
        children: [...prefix, ...parts.filter(c => !nested(c)).flatMap(c => runs(c, ctx))],
      }),
    );
    for (const child of parts.filter(nested)) {
      const wrapper = el.ownerDocument.createElement("div");
      wrapper.appendChild(child.cloneNode(true));
      out.push(...blocks(wrapper, ctx, depth + 1));
    }
  }
  return out;
}

function buildParagraphBlock(node: Node, el: HTMLElement, name: string, ctx: ExportContext): Paragraph {
  const level = /^h[1-6]$/.test(name) ? +name[1] : 0;
  const alignment = el.style?.textAlign;
  const line = Number(el.style?.lineHeight);
  const before = parseFloat(el.style?.marginTop);
  const gap = parseFloat(el.style?.marginBottom);
  const indent = Math.min(108, Math.max(0, parseFloat(el.style?.marginLeft) || 0));
  const firstLine = parseFloat(el.style?.textIndent) || 0;
  const hasIndent = indent > 0 || (firstLine > 0 && firstLineOptions.includes(firstLine));
  return new Paragraph({
    ...(level > 0 && { heading: headings[level - 1], keepNext: true }),
    alignment: WORD_ALIGN_MAP[alignment as keyof typeof WORD_ALIGN_MAP] ?? AlignmentType.LEFT,
    spacing: {
      ...(gapOptions.includes(before) && { before: before * 20 }),
      after: gapOptions.includes(gap) ? gap * 20 : 140,
      line: lineOptions.includes(line) ? Math.round(line * 240) : 340,
    },
    ...(hasIndent && {
      indent: {
        ...(indent > 0 && { left: Math.round(indent * 20) }),
        ...(firstLine > 0 && firstLineOptions.includes(firstLine) && { firstLine: Math.round(firstLine * 20) }),
      },
    }),
    ...(name === "blockquote" && { indent: { left: 480 } }),
    ...(name === "pre" && { shading: { fill: "F1F5F9" } }),
    children:
      name === "hr"
        ? [new TextRun({ text: "─".repeat(42), color: "B2BBCA" })]
        : name === "pre"
          ? (node.textContent ?? "").split("\n").map((text, i) => new TextRun({ text, font: "Courier New", break: i ? 1 : 0 }))
          : runs(node, ctx, level ? { bold: true, color: "173F70", size: [52, 36, 28, 24, 22, 22][level - 1] } : {}),
  });
}

function nodeToBlocks(node: Node, ctx: ExportContext, depth: number): (Paragraph | Table)[] {
  const name = tag(node);
  const el = node as HTMLElement;
  if (name === "div" && el.hasAttribute("data-page-break")) {
    return [new Paragraph({ children: [new PageBreak()] })];
  }
  if (name === "div" && el.getAttribute("data-word-math") === "block") {
    const latex = el.getAttribute("data-latex") || el.textContent || "";
    return [
      new Paragraph({
        alignment: AlignmentType.CENTER,
        spacing: { before: 120, after: 120 },
        children: [new TextRun({ text: latex, font: "Cambria Math", italics: true, size: 24 })],
      }),
    ];
  }
  if (name === "div" && el.hasAttribute("data-word-callout")) return [buildCalloutBlock(el, ctx, depth)];
  if (name === "div" && el.hasAttribute("data-word-toc")) return buildTocBlocks(ctx);
  if (name === "figure" && el.hasAttribute("data-word-image")) return buildImageParagraphs(el, ctx.maxWidthPx);
  if (["div", "article", "section"].includes(name)) return blocks(el, ctx, depth);
  if (name === "table") {
    const tbl = buildTableBlock(el, ctx, depth);
    return tbl ? [tbl] : [];
  }
  if (name === "ol" || name === "ul") return buildListBlocks(el, name, ctx, depth);
  return [buildParagraphBlock(node, el, name, ctx)];
}

function blocks(root: Element, ctx: ExportContext, depth = 0): (Paragraph | Table)[] {
  const out: (Paragraph | Table)[] = [];
  for (const node of children(root)) {
    if (node.nodeType === 3 && !node.textContent?.trim()) continue;
    out.push(...nodeToBlocks(node, ctx, depth));
  }
  return out;
}

export async function exportWord(title: string, source: string) {
  const html = sanitizeHtml(wordHtml(source), {
    allowedTags: [
      ...sanitizeHtml.defaults.allowedTags,
      "mark", "s", "u", "sup", "sub", "figure", "figcaption", "img",
    ],
    allowedAttributes: {
      "*": ["style"],
      a: ["href"],
      img: ["src", "alt"],
      figure: ["data-office", "data-word-image", "data-align", "data-width"],
      div: ["data-page-break", "data-word-math", "data-latex", "data-word-callout", "data-word-toc"],
      span: ["data-word-math", "data-latex"],
      sup: ["data-word-footnote", "data-note"],
      mark: ["data-color", "style"],
      ul: ["data-type"],
      li: ["data-type", "data-checked"],
      table: ["data-border"],
      td: ["colspan", "rowspan", "style"],
      th: ["colspan", "rowspan", "style"],
      ol: ["start"],
    },
    allowedSchemes: ["http", "https", "mailto", "data"],
  });

  const { document } = parseHTML("<html><body>" + html + "</body></html>");
  const page = pageSetup(source);
  const margins = resolvedMargins(page);
  const toTwips = (mm: number) => Math.round((mm * 1440) / 25.4);
  const [paperWmm, paperHmm] = PAPER_SIZES[page.paper] ?? PAPER_SIZES.A4;
  const maxWidthPx = ((pageSize(page)[0] - margins.left - margins.right) * 96) / 25.4;

  const headingNodes = Array.from(document.body.querySelectorAll("h1,h2,h3,h4,h5,h6")).map(h => ({
    level: Number(h.tagName.slice(1)) || 1,
    text: h.textContent?.trim() || "",
  }));

  const embed = extractFigures(document);
  const ctx: ExportContext = { footnotes: {}, nextFootnoteId: 1, headings: headingNodes, maxWidthPx };
  const bodyBlocks = blocks(document.body, ctx);
  const hasHeader = !!(page.header || page.headerCenter || page.headerRight);
  const hasFooter = !!(page.footer || page.footerCenter || page.footerRight || page.numbered);

  const buffer = await Packer.toBuffer(
    new Document({
      title,
      ...(Object.keys(ctx.footnotes).length > 0 && { footnotes: ctx.footnotes }),
      styles: { default: { document: { run: { font: "Arial", size: 22 } } } },
      sections: [
        {
          properties: {
            ...(page.differentFirstPage && { titlePage: true }),
            ...(page.columns && page.columns > 1 && { column: { count: page.columns, space: 480 } }),
            page: {
              size: {
                width: toTwips(paperWmm),
                height: toTwips(paperHmm),
                orientation: page.landscape ? PageOrientation.LANDSCAPE : PageOrientation.PORTRAIT,
              },
              margin: {
                top: toTwips(margins.top),
                bottom: toTwips(margins.bottom),
                left: toTwips(margins.left),
                right: toTwips(margins.right),
                header: Math.round(toTwips(margins.top) / 2),
                footer: Math.round(toTwips(margins.bottom) / 2),
              },
            },
          },
          ...(hasHeader && {
            headers: {
              default: new Header({
                children: buildHeaderFooterZone(page.header, page.headerCenter, page.headerRight, false, undefined),
              }),
            },
          }),
          ...(hasFooter && {
            footers: {
              default: new Footer({
                children: buildHeaderFooterZone(page.footer, page.footerCenter, page.footerRight, page.numbered, page.numberFormat),
              }),
            },
          }),
          children: bodyBlocks,
        },
      ],
    }),
  );
  return embed(buffer, maxWidthPx);
}
