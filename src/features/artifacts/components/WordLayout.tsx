"use client";

import { Extension, Node, type Editor } from "@tiptap/core";
import type { Locale } from "@/lib/i18n/translations";
import {
  firstLineOptions,
  gapOptions,
  lineOptions,
  type PageSetup,
} from "../word-source";
import { WordHeaderFooterRows, WordPageSetupRow, WordParagraphRow } from "./WordLayoutParts";

export function insertPageBreak(editor: Editor) {
  const { $to } = editor.state.selection;
  const atDocEnd = $to.pos >= editor.state.doc.content.size - 1;
  const content = atDocEnd ? [{ type: "pageBreak" }, { type: "paragraph" }] : { type: "pageBreak" };
  return editor.chain().focus().insertContent(content).scrollIntoView().run();
}

export const PageBreak = Node.create({
  name: "pageBreak",
  group: "block",
  atom: true,
  selectable: true,
  parseHTML: () => [{ tag: "div[data-page-break]" }],
  renderHTML: () => ["div", { "data-page-break": "true" }],
  addKeyboardShortcuts() {
    return { "Mod-Enter": () => insertPageBreak(this.editor) };
  },
});

export const ParagraphLayout = Extension.create({
  name: "paragraphLayout",
  addGlobalAttributes() {
    return [
      {
        types: ["paragraph", "heading"],
        attributes: {
          leading: {
            default: null,
            parseHTML: el => (lineOptions.includes(+el.style.lineHeight) ? +el.style.lineHeight : null),
            renderHTML: a => (a.leading ? { style: "line-height: " + a.leading } : {}),
          },
          before: {
            default: null,
            parseHTML: el =>
              gapOptions.includes(parseFloat(el.style.marginTop)) ? parseFloat(el.style.marginTop) : null,
            renderHTML: a => (a.before != null ? { style: "margin-top: " + a.before + "pt" } : {}),
          },
          after: {
            default: null,
            parseHTML: el =>
              gapOptions.includes(parseFloat(el.style.marginBottom)) ? parseFloat(el.style.marginBottom) : null,
            renderHTML: a => (a.after != null ? { style: "margin-bottom: " + a.after + "pt" } : {}),
          },
          indent: {
            default: 0,
            parseHTML: el => Math.max(0, Math.min(6, Math.round((parseFloat(el.style.marginLeft) || 0) / 18))),
            renderHTML: a => (a.indent ? { style: "margin-left: " + a.indent * 18 + "pt" } : {}),
          },
          firstLine: {
            default: 0,
            parseHTML: el => {
              const v = parseFloat(el.style.textIndent) || 0;
              return firstLineOptions.includes(v) ? v : 0;
            },
            renderHTML: a => (a.firstLine ? { style: "text-indent: " + a.firstLine + "pt" } : {}),
          },
        },
      },
    ];
  },
});

export function WordLayout({
  editor,
  locale,
  page,
  update,
}: {
  editor: Editor;
  locale: Locale;
  page: PageSetup;
  update: (value: Partial<PageSetup>) => void;
}) {
  return (
    <>
      <WordPageSetupRow locale={locale} page={page} update={update} />
      <WordParagraphRow editor={editor} locale={locale} onInsertPageBreak={insertPageBreak} />
      <WordHeaderFooterRows locale={locale} page={page} update={update} />
    </>
  );
}
