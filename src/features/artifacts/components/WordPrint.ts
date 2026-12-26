"use client";

import katex from "katex";
import { loadHighlightJs } from "@/lib/highlight-loader";
import { pageSize, resolvedMargins, type PageSetup } from "../word-source";
import { printGraphics } from "./WordGraphic";

function cssString(value: string): string {
  return '"' + Array.from(value, c => "\\" + c.codePointAt(0)!.toString(16) + " ").join("") + '"';
}

async function hydratePrintNodes(doc: Document) {
  printGraphics(doc);

  // Render KaTeX math nodes
  for (const el of doc.querySelectorAll("[data-word-math]")) {
    const displayMode = el.getAttribute("data-word-math") === "block";
    const latex = el.getAttribute("data-latex") || el.textContent || "";
    try {
      el.innerHTML = katex.renderToString(latex, {
        displayMode,
        throwOnError: false,
        strict: false,
      });
    } catch {
      el.textContent = latex;
    }
  }

  // Highlight code blocks (lazily loads highlight.js/lib/common only when needed)
  const codeBlocks = doc.querySelectorAll("pre code");
  if (codeBlocks.length > 0) {
    const hljs = await loadHighlightJs();
    for (const pre of codeBlocks) {
      const langMatch = /language-([\w-]+)/.exec(pre.className);
      const code = pre.textContent ?? "";
      try {
        pre.innerHTML =
          langMatch && hljs.getLanguage(langMatch[1])
            ? hljs.highlight(code, { language: langMatch[1], ignoreIllegals: true }).value
            : hljs.highlightAuto(code).value;
      } catch {
        /* keep plain text */
      }
    }
  }

  // Populate TOC blocks from document headings
  const headings = Array.from(doc.querySelectorAll("h1,h2,h3,h4,h5,h6"));
  for (const toc of doc.querySelectorAll("[data-word-toc]")) {
    toc.innerHTML = "";
    const title = doc.createElement("div");
    title.className = "toc-title";
    title.textContent = "Table of Contents";
    toc.appendChild(title);
    const ul = doc.createElement("ul");
    for (const h of headings) {
      const level = Number(h.tagName.slice(1)) || 1;
      const li = doc.createElement("li");
      li.style.paddingLeft = `${(level - 1) * 14}px`;
      li.textContent = h.textContent?.trim() || "";
      ul.appendChild(li);
    }
    toc.appendChild(ul);
  }

  // Convert task items to visible checkboxes
  for (const li of doc.querySelectorAll('li[data-type="taskItem"]')) {
    const checked = li.getAttribute("data-checked") === "true";
    const box = doc.createElement("span");
    box.className = "task-box";
    box.textContent = checked ? "☑ " : "☐ ";
    li.prepend(box);
  }

  // Render footnotes inline numbers + bottom list
  const notes: { index: number; note: string }[] = [];
  for (const fn of doc.querySelectorAll("sup[data-word-footnote]")) {
    const idx = notes.length + 1;
    notes.push({ index: idx, note: fn.getAttribute("data-note") || "" });
    fn.textContent = `[${idx}]`;
  }
  if (notes.length > 0) {
    const section = doc.createElement("section");
    section.className = "word-footnotes";
    const ol = doc.createElement("ol");
    for (const item of notes) {
      const li = doc.createElement("li");
      li.textContent = item.note;
      ol.appendChild(li);
    }
    section.appendChild(ol);
    doc.body.appendChild(section);
  }
}

export function printWordDocument(sanitizedHtml: string, page: PageSetup) {
  const [width, height] = pageSize(page);
  const margins = resolvedMargins(page);

  const frame = document.createElement("iframe");
  frame.style.cssText = "position:fixed;left:-200vw;width:794px;height:1123px;border:0";
  document.body.appendChild(frame);
  const doc = frame.contentDocument!;

  // Copy KaTeX stylesheet links from parent document if present
  for (const sheet of Array.from(document.querySelectorAll('link[rel="stylesheet"], style'))) {
    if (sheet.tagName === "LINK" && (sheet as HTMLLinkElement).href.includes("katex")) {
      doc.head.appendChild(sheet.cloneNode(true));
    }
  }

  const pageNumContent =
    page.numberFormat === "page-of-total"
      ? 'counter(page) " / " counter(pages)'
      : "counter(page)";
  const footerRight = page.footerRight
    ? page.numbered
      ? `${cssString(page.footerRight + "  ")} ${pageNumContent}`
      : cssString(page.footerRight)
    : page.numbered
      ? pageNumContent
      : '""';

  const firstPageRule = page.differentFirstPage
    ? `@page :first { @top-left{content:""} @top-center{content:""} @top-right{content:""} @bottom-left{content:""} @bottom-center{content:""} @bottom-right{content:""} }`
    : "";

  const colsRule =
    page.columns && page.columns > 1
      ? `body { column-count: ${page.columns}; column-gap: 24px; }`
      : "";

  const style = doc.createElement("style");
  style.textContent = `
    @page {
      size: ${width}mm ${height}mm;
      margin: ${margins.top}mm ${margins.right}mm ${margins.bottom}mm ${margins.left}mm;
      @top-left { content: ${cssString(page.header)}; font: 9pt Arial, sans-serif; color: #64748b; }
      @top-center { content: ${cssString(page.headerCenter ?? "")}; font: 9pt Arial, sans-serif; color: #64748b; }
      @top-right { content: ${cssString(page.headerRight ?? "")}; font: 9pt Arial, sans-serif; color: #64748b; }
      @bottom-left { content: ${cssString(page.footer)}; font: 9pt Arial, sans-serif; color: #64748b; }
      @bottom-center { content: ${cssString(page.footerCenter ?? "")}; font: 9pt Arial, sans-serif; color: #64748b; }
      @bottom-right { content: ${footerRight}; font: 9pt Arial, sans-serif; color: #64748b; }
    }
    ${firstPageRule}
    body { font: 11pt/1.55 Inter, Arial, sans-serif; color: #202a3b; position: relative; }
    ${colsRule}
    h1,h2,h3,h4 { color: #173f70; break-after: avoid; }
    h1 { font-size: 24pt; } h2 { font-size: 17pt; } h3 { font-size: 13.5pt; }
    div[data-page-break] { page-break-after: always; break-after: page; height: 1px; margin: 0; padding: 0; }
    table { border-collapse: collapse; width: 100%; margin: 1em 0; }
    td, th { padding: 6px 8px; border: 1px solid #aab5c5; vertical-align: top; }
    th { background: #e7effb; text-align: left; }
    table[data-border="none"] td, table[data-border="none"] th { border: none; }
    table[data-border="minimal"] td, table[data-border="minimal"] th { border: none; border-bottom: 1px solid #cbd5e1; }
    tr { break-inside: avoid; }
    pre { background: #f1f5f9; padding: 10px 12px; border-radius: 6px; white-space: pre-wrap; font-family: "JetBrains Mono", "Courier New", monospace; font-size: 9.5pt; }
    blockquote { border-left: 3px solid #4878ba; padding: 4px 12px; margin: 10px 0; color: #475569; }
    [data-word-callout] { border-left: 4px solid #3b82f6; background: #eff6ff; padding: 10px 14px; border-radius: 6px; margin: 12px 0; break-inside: avoid; }
    [data-word-callout="tip"] { border-left-color: #16a34a; background: #f0fdf4; }
    [data-word-callout="warning"] { border-left-color: #d97706; background: #fffbeb; }
    [data-word-callout="note"] { border-left-color: #6366f1; background: #eef2ff; }
    [data-word-toc] { border: 1px solid #cbd5e1; background: #f8fafc; padding: 12px 16px; border-radius: 6px; margin: 12px 0; }
    .toc-title { font-weight: 700; margin-bottom: 6px; color: #173f70; }
    [data-word-toc] ul { list-style: none; padding-left: 0; margin: 0; }
    [data-word-toc] li { margin: 2px 0; font-size: 10pt; }
    figure[data-word-image] { margin: 12px 0; break-inside: avoid; }
    figure[data-word-image][data-align="center"] { text-align: center; }
    figure[data-word-image][data-align="right"] { text-align: right; }
    figure[data-word-image] img { max-width: 100%; height: auto; border-radius: 4px; }
    figure[data-word-image] figcaption { font-size: 9pt; color: #64748b; margin-top: 4px; }
    ul[data-type="taskList"] { list-style: none; padding-left: 4px; }
    ul[data-type="taskList"] li { display: flex; gap: 6px; align-items: baseline; }
    ul[data-type="taskList"] li p { margin: 0; }
    [data-word-math="block"] { text-align: center; margin: 12px 0; }
    .word-footnotes { margin-top: 24px; padding-top: 10px; border-top: 1px solid #cbd5e1; font-size: 9pt; color: #475569; }
    .word-watermark { position: fixed; inset: 0; display: flex; align-items: center; justify-content: center; pointer-events: none; font: 700 56pt Arial, sans-serif; color: rgba(100,116,139,0.12); transform: rotate(-35deg); z-index: 0; }
    .hljs-keyword { color: #9b2c6f; font-weight: 500; }
    .hljs-string { color: #166534; }
    .hljs-number { color: #b45309; }
    .hljs-title { color: #1d4ed8; font-weight: 600; }
    .hljs-comment { color: #64748b; font-style: italic; }
  `;
  doc.head.append(style);
  doc.body.innerHTML = sanitizedHtml;

  if (page.watermark?.trim()) {
    const wm = doc.createElement("div");
    wm.className = "word-watermark";
    wm.textContent = page.watermark.trim();
    doc.body.prepend(wm);
  }

  void hydratePrintNodes(doc)
    .then(() => Promise.allSettled(Array.from(doc.images, img => img.decode())))
    .then(() => frame.contentWindow?.print());
  setTimeout(() => frame.remove(), 30000);
}
