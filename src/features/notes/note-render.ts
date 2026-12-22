import DOMPurify from "dompurify";
import { marked, Renderer } from "marked";
import type { Locale } from "@/lib/i18n/translations";
import type { DownloadableNote } from "./note-markdown";

const assetPath = /^\/api\/notes\/assets\/[\w-]{4,120}\.(?:png|jpe?g|webp|gif)$/i;

async function inlineAsset(path: string) {
  const response = await fetch(path, { redirect: "error" });
  if (!response.ok) return null;
  const blob = await response.blob();
  if (!/^image\/(?:png|jpeg|webp|gif)$/i.test(blob.type)) return null;
  return new Promise<string | null>((resolve) => {
    const reader = new FileReader();
    reader.onload = () => resolve(String(reader.result));
    reader.onerror = () => resolve(null);
    reader.readAsDataURL(blob);
  });
}

export async function renderNote(note: DownloadableNote, includeImages: boolean) {
  const renderer = new Renderer();
  renderer.checkbox = ({ checked }) => checked ? "☑ " : "☐ ";
  // Never fetch arbitrary URLs when preparing a download.
  renderer.image = ({ href, text }) => {
    const image = document.createElement("img");
    image.alt = text || href;
    if (includeImages && assetPath.test(href)) image.setAttribute("data-asset", href);
    return image.outerHTML;
  };
  const html = marked.parse(note.content, { async: false, renderer, gfm: true, breaks: true });
  const article = document.createElement("article");
  const fragment = DOMPurify.sanitize(html, {
    RETURN_DOM_FRAGMENT: true,
    ALLOWED_TAGS: [
      "p", "br", "hr", "strong", "b", "em", "i", "u", "del", "s", "mark", "sub", "sup",
      "h1", "h2", "h3", "h4", "h5", "h6", "ol", "ul", "li", "blockquote", "pre", "code",
      "table", "thead", "tbody", "tr", "th", "td", "a", "img", "div", "span",
    ],
    ALLOWED_ATTR: ["href", "alt", "data-asset", "start", "colspan", "rowspan"],
    ADD_URI_SAFE_ATTR: ["start", "colspan", "rowspan"],
    ALLOW_DATA_ATTR: false,
    ALLOWED_URI_REGEXP: /^(?:https?:\/\/|mailto:|#|\/api\/notes\/assets\/)/i,
  });
  if (!fragment) throw new Error("Could not sanitize note");
  article.append(fragment);
  if (article.firstElementChild?.tagName !== "H1" ||
      article.firstElementChild.textContent?.trim() !== note.title) {
    const heading = document.createElement("h1");
    heading.textContent = note.title;
    article.prepend(heading);
  }
  const assets = new Map<string, string | null>();
  for (const image of article.querySelectorAll("img")) {
    const path = image.getAttribute("data-asset") || "";
    image.removeAttribute("data-asset");
    if (includeImages && assetPath.test(path) && !assets.has(path)) {
      assets.set(path, await inlineAsset(path).catch(() => null));
    }
    const data = assets.get(path);
    if (data) image.src = data;
    else image.replaceWith("[" + (image.alt || "image") + "]");
  }
  return article;
}

export function plainText(article: HTMLElement): string {
  // Markdown renderers indent cell and list markup with whitespace text nodes.
  // Only trim those structural gaps, preserving literal whitespace inside code.
  for (const group of article.querySelectorAll("table,thead,tbody,tr,ol,ul")) {
    for (const child of group.childNodes) {
      if (child.nodeType === Node.TEXT_NODE && !child.textContent?.trim()) child.remove();
    }
  }
  for (const link of article.querySelectorAll("a[href]")) {
    const href = link.getAttribute("href");
    if (link.textContent !== href) link.append(" (" + href + ")");
  }
  for (const list of article.querySelectorAll("ol,ul")) {
    const start = Number(list.getAttribute("start") ?? 1);
    Array.from(list.children).forEach((item, i) => {
      if (list.tagName === "OL") item.prepend((start + i) + ". ");
      else if (!/^[☑☐]/.test(item.textContent ?? "")) item.prepend("• ");
    });
    if (list.parentElement?.tagName === "LI") list.prepend("\n");
  }
  for (const cell of article.querySelectorAll("th,td")) {
    if (cell.nextElementSibling) cell.append("\t");
  }
  for (const el of article.querySelectorAll("br,hr,p,h1,h2,h3,h4,h5,h6,li,pre,tr,div")) {
    el.after("\n");
  }
  return (article.textContent ?? "").replace(/\n{3,}/g, "\n\n").trimEnd() + "\n";
}

export function htmlDocument(article: HTMLElement, title: string, locale: Locale): string {
  const heading = document.createElement("title");
  heading.textContent = title;
  return [
    '<!doctype html><html lang="' + locale + '"><head><meta charset="utf-8">',
    '<meta name="viewport" content="width=device-width, initial-scale=1">',
    '<meta http-equiv="Content-Security-Policy" content="default-src \'none\'; img-src data:; style-src \'unsafe-inline\'">',
    heading.outerHTML,
    "<style>",
    "body{max-width:48rem;margin:2rem auto;padding:0 1.25rem;font:16px/1.65 system-ui,sans-serif;color:#1e293b;overflow-wrap:anywhere}",
    "h1,h2,h3{line-height:1.25;break-after:avoid}a{color:#1d4ed8}img{max-width:100%;height:auto}",
    "table{border-collapse:collapse;width:100%}td,th{border:1px solid #cbd5e1;padding:.4em;text-align:left}",
    "th,code,pre{background:#f1f5f9}pre{white-space:pre-wrap;padding:1em}blockquote{margin-left:0;padding-left:1em;border-left:3px solid #94a3b8}",
    "@page{margin:18mm}@media print{body{margin:0;padding:0;font-size:11pt}img,tr{break-inside:avoid}}",
    "</style></head><body>", article.outerHTML, "</body></html>",
  ].join("\n");
}
