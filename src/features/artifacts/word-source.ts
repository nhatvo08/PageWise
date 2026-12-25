import { marked } from "marked";

export const wordFonts = [
  "Inter",
  "Newsreader",
  "Arial",
  "Calibri",
  "Georgia",
  "Times New Roman",
  "Verdana",
  "Courier New",
  "JetBrains Mono",
];

export const wordSizes = [8, 9, 10, 11, 12, 14, 16, 18, 20, 24, 28, 32, 36, 44, 48, 60, 72];

export const wordHighlightColors = [
  "#fde68a",
  "#bbf7d0",
  "#bfdbfe",
  "#fbcfe8",
  "#fed7aa",
  "#ddd6fe",
  "#a5f3fc",
  "#e2e8f0",
] as const;

export type PaperSize = "A4" | "Letter" | "A5" | "Legal";

export const PAPER_SIZES: Record<PaperSize, [number, number]> = {
  A4: [210, 297],
  Letter: [215.9, 279.4],
  A5: [148, 210],
  Legal: [215.9, 355.6],
};

export interface PageMargins {
  top: number;
  bottom: number;
  left: number;
  right: number;
}

export const MARGIN_PRESETS: Record<"normal" | "narrow" | "moderate" | "wide", PageMargins> = {
  normal: { top: 25, bottom: 25, left: 25, right: 25 },
  narrow: { top: 12, bottom: 12, left: 12, right: 12 },
  moderate: { top: 25, bottom: 25, left: 19, right: 19 },
  wide: { top: 25, bottom: 25, left: 38, right: 38 },
};

export type PageNumberFormat = "page" | "page-of-total";

export interface WordComment {
  id: string;
  author: string;
  quote?: string;
  text: string;
  resolved?: boolean;
  createdAt: number;
}

export type PageSetup = {
  paper: PaperSize;
  landscape: boolean;
  margin: number;
  header: string;
  footer: string;
  numbered: boolean;
  marginTop?: number;
  marginBottom?: number;
  marginLeft?: number;
  marginRight?: number;
  headerCenter?: string;
  headerRight?: string;
  footerCenter?: string;
  footerRight?: string;
  numberFormat?: PageNumberFormat;
  differentFirstPage?: boolean;
  columns?: 1 | 2 | 3;
  watermark?: string;
  comments?: WordComment[];
};

export function clampMargin(value: unknown, fallback: number): number {
  const n = Number(value);
  if (!Number.isFinite(n)) return fallback;
  return Math.max(8, Math.min(60, Math.round(n)));
}

export function resolvedMargins(page: PageSetup): PageMargins {
  const base = clampMargin(page.margin, 20);
  return {
    top: page.marginTop != null ? clampMargin(page.marginTop, base) : base,
    bottom: page.marginBottom != null ? clampMargin(page.marginBottom, base) : base,
    left: page.marginLeft != null ? clampMargin(page.marginLeft, base) : base,
    right: page.marginRight != null ? clampMargin(page.marginRight, base) : base,
  };
}

export function isWordHtml(source: string) {
  return /^\s*<(?:article|p|div|h[1-6]|ul|ol|blockquote|table|html|figure)(?:\s|>)/i.test(source);
}

function escapeAttr(value: string): string {
  return value
    .replaceAll("&", "&amp;")
    .replaceAll('"', "&quot;")
    .replaceAll("<", "&lt;")
    .replaceAll(">", "&gt;");
}

function preprocessMarkdownForWord(source: string): {
  md: string;
  restore: (html: string) => string;
} {
  const tokens = new Map<string, string>();
  let seq = 0;
  const put = (html: string) => {
    const key = `PWWORDTOKEN${seq++}X`;
    tokens.set(key, html);
    return key;
  };

  // Protect fenced code blocks first so math/footnotes inside code are untouched.
  const codeBlocks: string[] = [];
  let text = source.replace(/(^|\n)(```[\s\S]*?```|~~~[\s\S]*?~~~)/g, (_, lead, block) => {
    const idx = codeBlocks.push(block) - 1;
    return `${lead}PWCODEBLOCK${idx}X`;
  });

  // Extract footnote definitions: [^id]: content
  const footnotes = new Map<string, string>();
  text = text.replace(/^\[\^([^\]]+)\]:\s*(.+)$/gm, (_, id: string, note: string) => {
    footnotes.set(id.trim(), note.trim());
    return "";
  });

  // Extract [TOC] markers
  text = text.replace(/^\s*\[TOC\]\s*$/gim, () => `\n\n${put('<div data-word-toc="true"></div>')}\n\n`);

  // Extract GitHub/Obsidian callouts: > [!NOTE|INFO|TIP|WARNING|IMPORTANT]
  text = text.replace(
    /(?:^|\n)(>\s*\[!(NOTE|INFO|TIP|WARNING|IMPORTANT|CAUTION)\][ \t]*\r?\n(?:>.*\r?\n?)*)/gi,
    (match, block: string, rawKind: string) => {
      const lead = match.startsWith("\n") ? "\n" : "";
      const kindMap: Record<string, string> = {
        note: "note",
        info: "info",
        tip: "tip",
        warning: "warning",
        important: "info",
        caution: "warning",
      };
      const kind = kindMap[rawKind.toLowerCase()] ?? "note";
      const lines = block.split(/\r?\n/).slice(1).map(line => line.replace(/^>\s?/, ""));
      const inner = marked.parse(lines.join("\n").trim() || " ", { async: false, gfm: true }) as string;
      return `${lead}\n${put(`<div data-word-callout="${kind}">${inner}</div>`)}\n`;
    },
  );

  // Extract display math blocks $$...$$
  text = text.replace(/\$\$([\s\S]+?)\$\$/g, (_, latex: string) => {
    const cleanLatex = latex.trim();
    if (!cleanLatex) return "";
    return `\n\n${put(`<div data-word-math="block" data-latex="${escapeAttr(cleanLatex)}"></div>`)}\n\n`;
  });

  // Protect inline code spans before matching inline math or footnotes
  const inlineCodes: string[] = [];
  text = text.replace(/`[^`\n]+`/g, span => {
    const idx = inlineCodes.push(span) - 1;
    return `PWINLINECODE${idx}X`;
  });

  // Inline math $...$ (must not start/end with space, not pure currency like $100)
  text = text.replace(/(?<!\\)\$(?!\s)([^$\n]+?)(?<!\s)\$/g, (full, latex: string) => {
    if (/^\d[\d,.\s]*$/.test(latex)) return full;
    return put(`<span data-word-math="inline" data-latex="${escapeAttr(latex.trim())}"></span>`);
  });

  // Inline footnote references [^id]
  if (footnotes.size > 0) {
    text = text.replace(/\[\^([^\]]+)\]/g, (full, id: string) => {
      const note = footnotes.get(id.trim());
      if (!note) return full;
      return put(`<sup data-word-footnote="${escapeAttr(id.trim())}" data-note="${escapeAttr(note)}"></sup>`);
    });
  }

  // Restore inline code and fenced code blocks
  text = text.replace(/PWINLINECODE(\d+)X/g, (_, i) => inlineCodes[Number(i)] ?? "");
  text = text.replace(/PWCODEBLOCK(\d+)X/g, (_, i) => codeBlocks[Number(i)] ?? "");

  return {
    md: text,
    restore(html: string) {
      let out = html;
      for (const [key, value] of tokens) {
        out = out.replace(new RegExp(`<p>${key}</p>|${key}`, "g"), value);
      }
      return out;
    },
  };
}

function upgradeMarkdownHtml(html: string): string {
  // Convert GFM task list items into TipTap-compatible taskList / taskItem markup
  let out = html.replace(/<ul>([\s\S]*?)<\/ul>/gi, (full, inner: string) => {
    if (!/<input\b[^>]*type="checkbox"/i.test(inner)) return full;
    const upgraded = inner.replace(
      /<li>\s*(?:<p>)?\s*<input\b([^>]*type="checkbox"[^>]*)>\s*([\s\S]*?)(?:<\/p>)?\s*<\/li>/gi,
      (_, attrs: string, body: string) => {
        const checked = /\bchecked\b/i.test(attrs) ? "true" : "false";
        const content = body.trim().startsWith("<p>") ? body.trim() : `<p>${body.trim()}</p>`;
        return `<li data-type="taskItem" data-checked="${checked}">${content}</li>`;
      },
    );
    return `<ul data-type="taskList">${upgraded}</ul>`;
  });

  // Convert standalone Markdown images <p><img src="..." alt="..."></p> into word image figures
  out = out.replace(
    /<p>\s*<img\s+([^>]+?)\s*\/?>\s*<\/p>/gi,
    (full, attrs: string) => {
      const src = /\bsrc="([^"]+)"/i.exec(attrs)?.[1] ?? "";
      if (!/^(?:https?:\/\/|data:image\/(?:png|jpeg|jpg|webp|gif);base64,)/i.test(src)) return full;
      const alt = /\balt="([^"]*)"/i.exec(attrs)?.[1] ?? "";
      return `<figure data-word-image="true" data-align="center" data-width="80"><img src="${src}" alt="${alt}" />${
        alt ? `<figcaption>${alt}</figcaption>` : ""
      }</figure>`;
    },
  );

  // Any stray checkboxes outside task lists
  out = out.replace(/<input\b[^>]*>/gi, tag => (tag.includes("checked") ? "☑ " : "☐ "));
  return out;
}

// The caller sanitizes before passing markup to its DOM parser.
export function wordHtml(source: string) {
  if (isWordHtml(source)) return source;
  const { md, restore } = preprocessMarkdownForWord(source);
  const parsed = marked.parse(md, { async: false, gfm: true }) as string;
  return upgradeMarkdownHtml(restore(parsed));
}

export function wordColor(css: string) {
  if (/^#[a-f\d]{6}$/i.test(css)) return css;
  const match = /^rgb\(\s*(\d+),\s*(\d+),\s*(\d+)\s*\)$/i.exec(css);
  return match
    ? "#" + match.slice(1).map(c => Math.min(+c, 255).toString(16).padStart(2, "0")).join("")
    : undefined;
}

function isPaperSize(value: unknown): value is PaperSize {
  return value === "A4" || value === "Letter" || value === "A5" || value === "Legal";
}

export function pageSetup(source: string): PageSetup {
  let data: Partial<PageSetup> = {};
  const encoded = /^\s*<article data-page="([^"]+)"/.exec(source)?.[1];
  if (encoded) {
    try {
      data = JSON.parse(decodeURIComponent(encoded)) ?? {};
    } catch {
      /* legacy markup */
    }
  }
  const margin = data.margin != null ? clampMargin(data.margin, 20) : 20;
  const setup: PageSetup = {
    paper: isPaperSize(data.paper) ? data.paper : "A4",
    landscape: data.landscape === true,
    margin,
    header: typeof data.header === "string" ? data.header.slice(0, 160) : "",
    footer: typeof data.footer === "string" ? data.footer.slice(0, 160) : "",
    numbered: data.numbered === true,
  };
  if (data.marginTop != null) setup.marginTop = clampMargin(data.marginTop, margin);
  if (data.marginBottom != null) setup.marginBottom = clampMargin(data.marginBottom, margin);
  if (data.marginLeft != null) setup.marginLeft = clampMargin(data.marginLeft, margin);
  if (data.marginRight != null) setup.marginRight = clampMargin(data.marginRight, margin);
  if (typeof data.headerCenter === "string" && data.headerCenter) setup.headerCenter = data.headerCenter.slice(0, 160);
  if (typeof data.headerRight === "string" && data.headerRight) setup.headerRight = data.headerRight.slice(0, 160);
  if (typeof data.footerCenter === "string" && data.footerCenter) setup.footerCenter = data.footerCenter.slice(0, 160);
  if (typeof data.footerRight === "string" && data.footerRight) setup.footerRight = data.footerRight.slice(0, 160);
  if (data.numberFormat === "page-of-total") setup.numberFormat = "page-of-total";
  if (data.differentFirstPage === true) setup.differentFirstPage = true;
  if (data.columns === 2 || data.columns === 3) setup.columns = data.columns;
  if (typeof data.watermark === "string" && data.watermark.trim()) setup.watermark = data.watermark.slice(0, 60);
  return setup;
}

export function normalizePageSetup(page: PageSetup): PageSetup {
  const clean: PageSetup = {
    paper: isPaperSize(page.paper) ? page.paper : "A4",
    landscape: page.landscape === true,
    margin: clampMargin(page.margin, 20),
    header: (page.header ?? "").slice(0, 160),
    footer: (page.footer ?? "").slice(0, 160),
    numbered: page.numbered === true,
  };
  const m = resolvedMargins(page);
  const uniform = m.top === clean.margin && m.bottom === clean.margin && m.left === clean.margin && m.right === clean.margin;
  if (!uniform) {
    clean.marginTop = m.top;
    clean.marginBottom = m.bottom;
    clean.marginLeft = m.left;
    clean.marginRight = m.right;
  }
  if (page.headerCenter) clean.headerCenter = page.headerCenter.slice(0, 160);
  if (page.headerRight) clean.headerRight = page.headerRight.slice(0, 160);
  if (page.footerCenter) clean.footerCenter = page.footerCenter.slice(0, 160);
  if (page.footerRight) clean.footerRight = page.footerRight.slice(0, 160);
  if (page.numberFormat === "page-of-total") clean.numberFormat = "page-of-total";
  if (page.differentFirstPage) clean.differentFirstPage = true;
  if (page.columns === 2 || page.columns === 3) clean.columns = page.columns;
  if (page.watermark?.trim()) clean.watermark = page.watermark.slice(0, 60);
  return clean;
}

export function wordArticle(body: string, page: PageSetup) {
  const normalized = normalizePageSetup(page);
  const defaults = pageSetup("");
  const keys = new Set([...Object.keys(defaults), ...Object.keys(normalized)]) as Set<keyof PageSetup>;
  const custom = Array.from(keys).some(k => normalized[k] !== defaults[k]);
  return (
    (custom ? '<article data-page="' + encodeURIComponent(JSON.stringify(normalized)) + '">' : "<article>") +
    body +
    "</article>"
  );
}

export function pageSize(page: PageSetup): [number, number] {
  const [w, h] = PAPER_SIZES[page.paper] ?? PAPER_SIZES.A4;
  return page.landscape ? [h, w] : [w, h];
}

export const lineOptions = [1, 1.15, 1.5, 2, 2.5, 3];
export const gapOptions = [0, 4, 6, 8, 12, 18, 24];
export const firstLineOptions = [0, 18, 24, 36];
