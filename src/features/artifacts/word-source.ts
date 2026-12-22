import { marked } from "marked";

export const wordFonts = ["Arial", "Calibri", "Georgia", "Times New Roman", "Verdana", "Courier New"];
export const wordSizes = [9,10,11,12,14,16,18,20,24,28,32,36,44,48,60,72];

export function isWordHtml(source: string) {
  return /^\s*<(?:article|p|div|h[1-6]|ul|ol|blockquote|table|html)(?:\s|>)/i.test(source);
}

// The caller sanitizes before passing markup to its DOM parser.
export function wordHtml(source: string) {
  if (isWordHtml(source)) return source;
  return marked.parse(source, { async: false, gfm: true }).replace(/<input\b[^>]*>/gi, tag =>
    tag.includes("checked") ? "☑ " : "☐ ");
}

export function wordColor(css: string) {
  if (/^#[a-f\d]{6}$/i.test(css)) return css;
  const match = /^rgb\(\s*(\d+),\s*(\d+),\s*(\d+)\s*\)$/i.exec(css);
  return match ? "#" + match.slice(1).map(c => Math.min(+c,255).toString(16).padStart(2,"0")).join("") : undefined;
}
