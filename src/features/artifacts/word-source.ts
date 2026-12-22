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

export type PageSetup = {
  paper: "A4" | "Letter"; landscape: boolean; margin: number;
  header: string; footer: string; numbered: boolean;
};

export function pageSetup(source: string): PageSetup {
  let data: Partial<PageSetup> = {};
  const encoded = /^\s*<article data-page="([^"]+)"/.exec(source)?.[1];
  if (encoded) {
    try { data=JSON.parse(decodeURIComponent(encoded)) ?? {}; } catch { /* legacy markup */ }
  }
  return {
    paper:data.paper==="Letter" ? "Letter" : "A4", landscape:data.landscape===true,
    margin:[12,20,25,32].includes(Number(data.margin)) ? Number(data.margin) : 20,
    header:typeof data.header==="string" ? data.header.slice(0,160) : "",
    footer:typeof data.footer==="string" ? data.footer.slice(0,160) : "",
    numbered:data.numbered===true,
  };
}

export function wordArticle(body:string, page:PageSetup) {
  const defaults=pageSetup("");
  const custom=(Object.keys(defaults) as (keyof PageSetup)[]).some(k=>page[k]!==defaults[k]);
  return (custom ? '<article data-page="'+encodeURIComponent(JSON.stringify(page))+'">' : "<article>")+body+"</article>";
}

export function pageSize(page:PageSetup) {
  const [w,h]=page.paper==="Letter" ? [215.9,279.4] : [210,297];
  return page.landscape ? [h,w] : [w,h];
}

export const lineOptions=[1,1.15,1.5,2,2.5,3];
export const gapOptions=[0,4,6,8,12,18,24];
