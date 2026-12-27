"use client";

import type React from "react";
import { EditorContent, type Editor } from "@tiptap/react";
import type { Locale, translations } from "@/lib/i18n/translations";
import { collectFootnotes } from "./WordRichNodes";
import { WordOutlineSidebar, type WordHeadingItem } from "./WordOutlineSidebar";
import { WordCommentsSidebar } from "./WordCommentsSidebar";
import { WordRuler } from "./WordRuler";
import { WordBubbleMenu } from "./WordBubbleMenu";
import { WordPageSheets } from "./WordPageSheets";
import { pageAtPosition, type WordPageMetrics, type WordPaginationPlan } from "../word-pagination";
import type { PageSetup } from "../word-source";
import { exportArtifactBinaryApi } from "../api";
import type { WordPaperTheme, WordViewMode, WordZoomMode } from "./ArtifactWordRibbon";
import styles from "./word.module.css";

type TranslationStrings = (typeof translations)[keyof typeof translations];

export function computeWordZoom(
  zoomMode: WordZoomMode,
  customZoom: number,
  width: number,
  height: number,
  viewport: { w: number; h: number }
): number {
  if (zoomMode === "custom") return customZoom;
  const pagePxW = (width * 96) / 25.4;
  const pagePxH = (height * 96) / 25.4;
  if (zoomMode === "fit-width" && viewport.w > 48) {
    return Math.max(50, Math.min(200, Math.floor(((viewport.w - 40) / pagePxW) * 100)));
  }
  if (zoomMode === "fit-page" && viewport.w > 48 && viewport.h > 48) {
    const zw = ((viewport.w - 40) / pagePxW) * 100;
    const zh = ((viewport.h - 60) / pagePxH) * 100;
    return Math.max(50, Math.min(200, Math.floor(Math.min(zw, zh))));
  }
  return customZoom;
}

export function collectWordHeadings(
  editor: Editor,
  plan: WordPaginationPlan
): WordHeadingItem[] {
  const headings: WordHeadingItem[] = [];
  editor.state.doc.descendants((node, pos) => {
    if (node.type.name === "heading") {
      headings.push({
        name: node.textContent,
        level: Number(node.attrs.level) || 1,
        pos: pos + 1,
        page: pageAtPosition(plan, pos + 1),
      });
    }
  });
  return headings;
}

export function locateWordMatches(
  editor: Editor,
  find: string,
  replace: string,
  matchCase: boolean,
  mode: "next" | "one" | "all"
): number | undefined {
  if (!find) return undefined;
  const { doc, selection, tr } = editor.state;
  const hits: { from: number; to: number }[] = [];
  doc.descendants((node, pos) => {
    if (!node.isTextblock) return;
    const content = node.textBetween(0, node.content.size, "", "\n");
    const pattern = new RegExp(
      find.replace(/[.*+?^$(){}|[\]\\]/g, "\\$&"),
      matchCase ? "g" : "gi"
    );
    for (const match of content.matchAll(pattern)) {
      const from = pos + 1 + match.index;
      hits.push({ from, to: from + match[0].length });
    }
    return false;
  });
  const current = hits.find(h => h.from === selection.from && h.to === selection.to);
  if (mode === "one" && current) {
    editor.view.dispatch(tr.insertText(replace, current.from, current.to));
    editor.commands.focus();
    return hits.length - 1;
  }
  if (hits.length && mode === "all") {
    for (const { from, to } of hits.reverse()) tr.insertText(replace, from, to);
    editor.view.dispatch(tr);
    return 0;
  }
  if (hits.length) {
    const target = hits.find(h => h.from >= selection.to) ?? hits[0];
    editor.chain().focus().setTextSelection(target).scrollIntoView().run();
  }
  return hits.length;
}

export async function exportWordDocx(code: string, title: string): Promise<void> {
  const blob = await exportArtifactBinaryApi({
    format: "docx",
    title: title.slice(0, 180),
    content: code,
  });
  const a = document.createElement("a");
  a.href = URL.createObjectURL(blob);
  a.download = title.replace(/\.docx$/i, "") + ".docx";
  a.click();
  setTimeout(() => URL.revokeObjectURL(a.href), 1500);
}

export function handleWordRootKeyDown(
  e: React.KeyboardEvent<HTMLDivElement>,
  opts: {
    editor: Editor;
    editingZone: "header" | "footer" | null;
    search: boolean;
    onOpenSearch: (initialFind?: string) => void;
    onCloseEditingZone: () => void;
    onCloseSearch: () => void;
  }
): void {
  if ((e.ctrlKey || e.metaKey) && ["f", "h"].includes(e.key.toLowerCase())) {
    e.preventDefault();
    e.stopPropagation();
    const { from, to } = opts.editor.state.selection;
    const selected = from !== to ? opts.editor.state.doc.textBetween(from, to, " ") : undefined;
    opts.onOpenSearch(selected);
    const root = e.currentTarget;
    requestAnimationFrame(() => root.querySelector<HTMLInputElement>('input[type="search"]')?.select());
  }
  if (e.key === "Escape") {
    if (opts.editingZone) opts.onCloseEditingZone();
    else if (opts.search) {
      e.stopPropagation();
      opts.onCloseSearch();
      opts.editor.commands.focus();
    }
  }
}

export function WordWorkspaceBody({
  editor,
  locale,
  t,
  page,
  width,
  margins,
  metrics,
  plan,
  totalHeight,
  zoom,
  viewMode,
  paperTheme,
  showOutline,
  showRuler,
  showComments,
  headings,
  scrollRef,
  stageRef,
  onCloseOutline,
  onCloseComments,
  onEditZone,
  onOpenLink,
  onUpdatePage,
}: {
  editor: Editor;
  locale: Locale;
  t: TranslationStrings;
  page: PageSetup;
  width: number;
  margins: { top: number; bottom: number; left: number; right: number };
  metrics: WordPageMetrics;
  plan: WordPaginationPlan;
  totalHeight: number;
  zoom: number;
  viewMode: WordViewMode;
  paperTheme: WordPaperTheme;
  showOutline: boolean;
  showRuler: boolean;
  showComments: boolean;
  headings: WordHeadingItem[];
  scrollRef: React.RefObject<HTMLDivElement | null>;
  stageRef: React.RefObject<HTMLDivElement | null>;
  onCloseOutline: () => void;
  onCloseComments: () => void;
  onEditZone: (zone: "header" | "footer" | null) => void;
  onOpenLink: () => void;
  onUpdatePage: (patch: Partial<PageSetup>) => void;
}) {
  const footnotes = collectFootnotes(editor.state.doc);
  const themeAttr = paperTheme === "light" ? undefined : paperTheme;
  const printStageStyle = { zoom: zoom / 100, width: `min(100%, ${width}mm)`, minHeight: totalHeight + "px" };
  const webStageStyle = { zoom: zoom / 100, width: "100%", maxWidth: "960px" };
  const paperStyle = viewMode === "print"
    ? {
        paddingTop: metrics.marginTop + "px",
        paddingBottom: metrics.marginBottom + "px",
        paddingLeft: metrics.marginLeft + "px",
        paddingRight: metrics.marginRight + "px",
        ["--pw-body-max-h" as string]: Math.max(120, metrics.pageHeight - metrics.marginTop - metrics.marginBottom - 24) + "px",
      }
    : { padding: "24px 32px" };

  return (
    <div className="flex min-h-0 flex-1 overflow-hidden">
      {showOutline && (
        <WordOutlineSidebar
          headings={headings}
          activePos={editor.state.selection.from}
          locale={locale}
          showPages={viewMode === "print"}
          onSelect={pos => editor.chain().focus().setTextSelection(pos).scrollIntoView().run()}
          onClose={onCloseOutline}
        />
      )}

      <div ref={scrollRef} className="relative min-h-0 flex-1 overflow-auto bg-[var(--bg-secondary)] p-3">
        {showRuler && viewMode === "print" && (
          <WordRuler editor={editor} pageWidthMm={width} margins={margins} zoom={zoom} />
        )}

        <WordBubbleMenu
          editor={editor}
          locale={locale}
          containerRef={scrollRef}
          onInsertLink={onOpenLink}
          onInsertMath={() => {
            const latex = window.prompt(t.officeInsertMathInline, "x^2");
            if (latex?.trim()) {
              editor.chain().focus().insertContent({ type: "wordMathInline", attrs: { latex: latex.trim() } }).run();
            }
          }}
          onInsertFootnote={() => {
            const note = window.prompt(t.officeInsertFootnote, "");
            if (note?.trim()) {
              editor
                .chain()
                .focus()
                .insertContent({ type: "wordFootnote", attrs: { id: "fn" + Date.now().toString(36).slice(-4), note: note.trim() } })
                .run();
            }
          }}
        />

        <div
          ref={stageRef}
          data-paper-theme={themeAttr}
          className={styles.stage + " mx-auto " + (viewMode === "web" ? styles.webStage : "")}
          style={viewMode === "print" ? printStageStyle : webStageStyle}
          onClick={e => {
            const target = e.target as HTMLElement;
            if (target === e.currentTarget || target.classList.contains(styles.paper)) {
              editor.commands.focus("end");
            }
          }}
        >
          {viewMode === "print" && (
            <WordPageSheets
              pageCount={plan.pageCount}
              page={page}
              metrics={metrics}
              locale={locale}
              onEditZone={onEditZone}
            />
          )}

          <div
            className={styles.paper}
            data-columns={page.columns && page.columns > 1 ? String(page.columns) : undefined}
            style={paperStyle}
          >
            <EditorContent editor={editor} />
            {footnotes.length > 0 && (
              <section className={styles.footnotesSection} aria-label={t.officeFootnote}>
                <ol>
                  {footnotes.map(fn => (
                    <li key={fn.pos}>
                      <button
                        type="button"
                        onClick={() => editor.chain().focus().setTextSelection(fn.pos + 1).scrollIntoView().run()}
                      >
                        [{fn.index}] {fn.note}
                      </button>
                    </li>
                  ))}
                </ol>
              </section>
            )}
          </div>
        </div>
      </div>

      {showComments && (
        <WordCommentsSidebar
          comments={page.comments ?? []}
          locale={locale}
          selectedQuote={editor.state.doc.textBetween(editor.state.selection.from, editor.state.selection.to, " ").slice(0, 120)}
          onAdd={(text, quote) => {
            const next = [
              ...(page.comments ?? []),
              { id: "c" + Date.now().toString(36), author: locale === "vi" ? "Người dùng" : "User", text, quote, createdAt: Date.now() },
            ];
            onUpdatePage({ comments: next });
          }}
          onToggleResolve={id =>
            onUpdatePage({
              comments: (page.comments ?? []).map(c => (c.id === id ? { ...c, resolved: !c.resolved } : c)),
            })
          }
          onDelete={id => onUpdatePage({ comments: (page.comments ?? []).filter(c => c.id !== id) })}
          onClose={onCloseComments}
        />
      )}
    </div>
  );
}
