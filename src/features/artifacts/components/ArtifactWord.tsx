"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import { EditorContent, useEditor } from "@tiptap/react";
import { StarterKit } from "@tiptap/starter-kit";
import { TextStyleKit } from "@tiptap/extension-text-style";
import { Highlight } from "@tiptap/extension-highlight";
import { TextAlign } from "@tiptap/extension-text-align";
import { TableKit } from "@tiptap/extension-table";
import DOMPurify from "dompurify";
import { Download, FileText, Globe, ListTree, Printer, Search } from "lucide-react";
import { translations, type Locale } from "@/lib/i18n/translations";
import { WordGraphic, baselineMarks, CellShade } from "./WordGraphic";
import { PageBreak, ParagraphLayout } from "./WordLayout";
import { WordPagination, refreshWordPagination } from "./WordPagination";
import { WordCallout, WordFootnote, WordMathBlock, WordMathInline, WordToc, collectFootnotes } from "./WordRichNodes";
import { WordCodeHighlight, WordImage, WordTaskItem, WordTaskList } from "./WordMediaNodes";
import { WordOutlineSidebar, type WordHeadingItem } from "./WordOutlineSidebar";
import { WordCommentsSidebar } from "./WordCommentsSidebar";
import { WordRuler } from "./WordRuler";
import { WordBubbleMenu } from "./WordBubbleMenu";
import { WordPageSheets } from "./WordPageSheets";
import { printWordDocument } from "./WordPrint";
import { pageAtPosition, wordPageMetrics, type WordPaginationPlan } from "../word-pagination";
import { pageSetup, pageSize, resolvedMargins, wordArticle, wordHtml, type PageSetup } from "../word-source";
import { exportArtifactBinaryApi } from "../api";
import { Tool, ToolRow, fieldStyle } from "./ArtifactControls";
import { ArtifactWordRibbon, type WordPaperTheme, type WordViewMode, type WordZoomMode } from "./ArtifactWordRibbon";
import styles from "./word.module.css";

function clean(html: string) {
  return DOMPurify.sanitize(html, {
    ALLOWED_TAGS: [
      "figure", "figcaption", "img", "sup", "sub", "p", "div", "h1", "h2", "h3", "h4", "h5", "h6",
      "ul", "ol", "li", "strong", "em", "b", "i", "u", "s", "del", "a", "blockquote", "code", "pre",
      "span", "mark", "br", "hr", "table", "tbody", "thead", "tfoot", "tr", "td", "th", "col", "colgroup",
    ],
    ALLOWED_ATTR: [
      "data-office", "data-word-math", "data-latex", "data-word-callout", "data-word-toc",
      "data-word-footnote", "data-note", "data-word-image", "data-align", "data-width", "data-border",
      "data-type", "data-checked", "href", "src", "alt", "class", "style", "start",
      "colspan", "rowspan", "colwidth", "data-color", "data-page-break",
    ],
    ALLOW_DATA_ATTR: false,
  }).replace(/style="[^"]*(?:url\s*\(|@import)[^"]*"/gi, "");
}

interface Props {
  code: string;
  locale: Locale;
  title: string;
  onChangeCode: (code: string) => void;
}

export function ArtifactWord({ code, title, locale, onChangeCode }: Props) {
  const t = translations[locale];
  const last = useRef(code);
  const scrollRef = useRef<HTMLDivElement>(null);
  const stageRef = useRef<HTMLDivElement>(null);
  const page = pageSetup(code);
  const [width, height] = pageSize(page);
  const margins = resolvedMargins(page);

  const [paperWidth, setPaperWidth] = useState(0);
  const [viewport, setViewport] = useState({ w: 0, h: 0 });
  const [viewMode, setViewMode] = useState<WordViewMode>("print");
  const [paperTheme, setPaperTheme] = useState<WordPaperTheme>("light");
  const [showOutline, setShowOutline] = useState(false);
  const [showRuler, setShowRuler] = useState(true);
  const [zoomMode, setZoomMode] = useState<WordZoomMode>("custom");
  const [customZoom, setCustomZoom] = useState(100);
  const [linkOpen, setLinkOpen] = useState(false);
  const [showComments, setShowComments] = useState(false);
  const [editingZone, setEditingZone] = useState<"header" | "footer" | null>(null);

  const metrics = useMemo(
    () => wordPageMetrics(paperWidth, width, height, margins),
    [paperWidth, width, height, margins],
  );
  const metricsRef = useRef(metrics);
  metricsRef.current = metrics;
  const viewModeRef = useRef(viewMode);
  viewModeRef.current = viewMode;

  const zoom = useMemo(() => {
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
  }, [zoomMode, customZoom, width, height, viewport]);

  const [plan, setPlan] = useState<WordPaginationPlan>({ pageCount: 1, spacers: [], breaks: [], blockPages: [] });
  const [initial] = useState(() => clean(wordHtml(code)));
  const [busy, setBusy] = useState(false);
  const [failed, setFailed] = useState(false);
  const [search, setSearch] = useState(false);
  const [matchCase, setMatchCase] = useState(false);
  const [find, setFind] = useState("");
  const [replace, setReplace] = useState("");
  const [matches, setMatches] = useState<number>();

  const editor = useEditor({
    extensions: [
      StarterKit.configure({ link: { openOnClick: false, autolink: false }, undoRedo: false }),
      WordGraphic,
      CellShade,
      ...baselineMarks,
      PageBreak,
      ParagraphLayout,
      WordMathInline,
      WordMathBlock,
      WordCallout,
      WordToc,
      WordFootnote,
      WordImage,
      WordTaskList,
      WordTaskItem,
      WordCodeHighlight,
      WordPagination.configure({
        getMetrics: () => metricsRef.current,
        isEnabled: () => viewModeRef.current === "print",
        onPlan: setPlan,
      }),
      TextStyleKit,
      Highlight.configure({ multicolor: true }),
      TextAlign.configure({ types: ["heading", "paragraph"] }),
      TableKit.configure({ table: { resizable: true, allowTableNodeSelection: true } }),
    ],
    content: initial,
    immediatelyRender: false,
    shouldRerenderOnTransaction: true,
    editorProps: { transformPastedHTML: clean, attributes: { "aria-label": t.studioDocs, role: "textbox" } },
    onUpdate: ({ editor }) => {
      last.current = wordArticle(editor.getHTML(), pageSetup(last.current));
      onChangeCode(last.current);
      setMatches(undefined);
    },
  });

  useEffect(() => {
    if (!editor || editor.isDestroyed || last.current === code) return;
    const pos = editor.state.selection.from;
    last.current = code;
    editor.commands.setContent(clean(wordHtml(code)), { emitUpdate: false });
    editor.commands.setTextSelection(Math.min(pos, editor.state.doc.content.size));
    setMatches(undefined);
  }, [editor, code]);

  useEffect(() => {
    const el = stageRef.current;
    if (!el) return;
    const sync = () => {
      const next = Math.round(el.clientWidth);
      if (next > 0) setPaperWidth(prev => (prev === next ? prev : next));
    };
    sync();
    if (typeof ResizeObserver === "undefined") return;
    const observer = new ResizeObserver(sync);
    observer.observe(el);
    return () => observer.disconnect();
  }, [width, height, viewMode]);

  useEffect(() => {
    const el = scrollRef.current;
    if (!el) return;
    const sync = () => setViewport({ w: el.clientWidth, h: el.clientHeight });
    sync();
    if (typeof ResizeObserver === "undefined") return;
    const observer = new ResizeObserver(sync);
    observer.observe(el);
    return () => observer.disconnect();
  }, []);

  useEffect(() => {
    if (!editor || editor.isDestroyed) return;
    const frame = requestAnimationFrame(() =>
      refreshWordPagination(editor.view, metrics, setPlan, viewMode === "print"),
    );
    return () => cancelAnimationFrame(frame);
  }, [editor, metrics, viewMode, page.columns]);

  if (!editor) return null;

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
  const footnotes = collectFootnotes(editor.state.doc);
  const words = editor.getText().match(/\S+/g)?.length ?? 0;
  const currentPage = pageAtPosition(plan, editor.state.selection.from);
  const totalHeight = plan.pageCount * metrics.pageHeight + (plan.pageCount - 1) * metrics.gap;

  function updatePage(patch: Partial<PageSetup>) {
    last.current = wordArticle(editor!.getHTML(), { ...page, ...patch });
    onChangeCode(last.current);
  }

  function locate(mode: "next" | "one" | "all") {
    if (!find || !editor) return;
    const { doc, selection, tr } = editor.state;
    const hits: { from: number; to: number }[] = [];
    doc.descendants((node, pos) => {
      if (!node.isTextblock) return;
      const content = node.textBetween(0, node.content.size, "", "\n");
      const pattern = new RegExp(find.replace(/[.*+?^$(){}|[\]\\]/g, "\\$&"), matchCase ? "g" : "gi");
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
      setMatches(hits.length - 1);
      return;
    }
    if (hits.length && mode === "all") {
      for (const { from, to } of hits.reverse()) tr.insertText(replace, from, to);
      editor.view.dispatch(tr);
      setMatches(0);
      return;
    } else if (hits.length) {
      const target = hits.find(h => h.from >= selection.to) ?? hits[0];
      editor.chain().focus().setTextSelection(target).scrollIntoView().run();
    }
    setMatches(hits.length);
  }

  async function download() {
    setBusy(true);
    setFailed(false);
    try {
      const blob = await exportArtifactBinaryApi({ format: "docx", title: title.slice(0, 180), content: code });
      const a = document.createElement("a");
      a.href = URL.createObjectURL(blob);
      a.download = title.replace(/\.docx$/i, "") + ".docx";
      a.click();
      setTimeout(() => URL.revokeObjectURL(a.href), 1500);
    } catch {
      setFailed(true);
    } finally {
      setBusy(false);
    }
  }

  const themeAttr = paperTheme === "light" ? undefined : paperTheme;
  const zoneKeys =
    editingZone === "header"
      ? ([["header", t.officeLeft], ["headerCenter", t.officeCenter], ["headerRight", t.officeRight]] as const)
      : ([["footer", t.officeLeft], ["footerCenter", t.officeCenter], ["footerRight", t.officeRight]] as const);

  return (
    <div
      className="flex h-full flex-col"
      onKeyDown={e => {
        if ((e.ctrlKey || e.metaKey) && ["f", "h"].includes(e.key.toLowerCase())) {
          e.preventDefault();
          e.stopPropagation();
          const { from, to } = editor.state.selection;
          if (from !== to) setFind(editor.state.doc.textBetween(from, to, " "));
          setSearch(true);
          setMatches(undefined);
          const root = e.currentTarget;
          requestAnimationFrame(() => root.querySelector<HTMLInputElement>('input[type="search"]')?.select());
        }
        if (e.key === "Escape") {
          if (editingZone) setEditingZone(null);
          else if (search) {
            e.stopPropagation();
            setSearch(false);
            editor.commands.focus();
          }
        }
      }}
    >
      <ArtifactWordRibbon
        budget={6000000 - code.length}
        editor={editor}
        locale={locale}
        page={page}
        update={updatePage}
        viewMode={viewMode}
        onViewModeChange={setViewMode}
        paperTheme={paperTheme}
        onPaperThemeChange={setPaperTheme}
        showOutline={showOutline}
        onToggleOutline={() => setShowOutline(v => !v)}
        showRuler={showRuler}
        onToggleRuler={() => setShowRuler(v => !v)}
        zoomMode={zoomMode}
        onZoomModeChange={setZoomMode}
        linkOpen={linkOpen}
        onToggleLink={setLinkOpen}
        showComments={showComments}
        onToggleComments={() => setShowComments(v => !v)}
        commentCount={(page.comments ?? []).filter(c => !c.resolved).length}
        onToggleFind={() => setSearch(v => !v)}
      />

      {search && (
        <ToolRow>
          <input
            autoFocus
            type="search"
            className={fieldStyle + " w-24 flex-1"}
            placeholder={t.studioSearch}
            value={find}
            onChange={e => {
              setFind(e.target.value);
              setMatches(undefined);
            }}
            onKeyDown={e => {
              if (e.key === "Enter") locate("next");
            }}
          />
          <input
            className={fieldStyle + " w-24 flex-1"}
            placeholder={t.officeReplace}
            value={replace}
            onChange={e => setReplace(e.target.value)}
          />
          <Tool title={t.officeMatchCase} aria-pressed={matchCase} onClick={() => { setMatchCase(!matchCase); setMatches(undefined); }}>
            Aa
          </Tool>
          <span aria-live="polite">{matches}</span>
          <Tool title={t.studioNextItem} onClick={() => locate("next")}>{t.studioNextItem}</Tool>
          <Tool title={t.officeReplaceOne} onClick={() => locate("one")}>{t.officeReplaceOne}</Tool>
          <Tool title={t.officeReplaceAll} onClick={() => locate("all")}>{t.officeReplaceAll}</Tool>
        </ToolRow>
      )}

      {editingZone && (
        <ToolRow>
          <span className="font-semibold text-[var(--accent)]">
            {editingZone === "header" ? t.officeHeader : t.officeFooter}:
          </span>
          {zoneKeys.map(([key, placeholder], idx) => (
            <input
              key={key}
              autoFocus={idx === 0}
              placeholder={placeholder}
              className={fieldStyle + " flex-1"}
              value={(page[key] as string | undefined) ?? ""}
              onChange={e => updatePage({ [key]: e.target.value || (idx === 0 ? "" : undefined) })}
            />
          ))}
          <Tool title={t.studioClose} onClick={() => setEditingZone(null)}>{t.studioClose}</Tool>
        </ToolRow>
      )}

      <div className="flex min-h-0 flex-1 overflow-hidden">
        {showOutline && (
          <WordOutlineSidebar
            headings={headings}
            activePos={editor.state.selection.from}
            locale={locale}
            showPages={viewMode === "print"}
            onSelect={pos => editor.chain().focus().setTextSelection(pos).scrollIntoView().run()}
            onClose={() => setShowOutline(false)}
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
            onInsertLink={() => setLinkOpen(true)}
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
            style={
              viewMode === "print"
                ? { zoom: zoom / 100, width: `min(100%, ${width}mm)`, minHeight: totalHeight + "px" }
                : { zoom: zoom / 100, width: "100%", maxWidth: "960px" }
            }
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
                onEditZone={setEditingZone}
              />
            )}

            <div
              className={styles.paper}
              data-columns={page.columns && page.columns > 1 ? String(page.columns) : undefined}
              style={
                viewMode === "print"
                  ? {
                      paddingTop: metrics.marginTop + "px",
                      paddingBottom: metrics.marginBottom + "px",
                      paddingLeft: metrics.marginLeft + "px",
                      paddingRight: metrics.marginRight + "px",
                      ["--pw-body-max-h" as string]: Math.max(120, metrics.pageHeight - metrics.marginTop - metrics.marginBottom - 24) + "px",
                    }
                  : { padding: "24px 32px" }
              }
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
              updatePage({ comments: next });
            }}
            onToggleResolve={id =>
              updatePage({
                comments: (page.comments ?? []).map(c => (c.id === id ? { ...c, resolved: !c.resolved } : c)),
              })
            }
            onDelete={id => updatePage({ comments: (page.comments ?? []).filter(c => c.id !== id) })}
            onClose={() => setShowComments(false)}
          />
        )}
      </div>

      <ToolRow>
        <Tool title={t.studioSearch} aria-pressed={search} onClick={() => setSearch(!search)}><Search /></Tool>
        <Tool title={t.studioOutline} aria-pressed={showOutline} onClick={() => setShowOutline(v => !v)}><ListTree /></Tool>
        <select
          aria-label={t.studioOutline}
          className={fieldStyle + " max-w-32"}
          value=""
          onChange={e => editor.chain().focus().setTextSelection(+e.target.value).scrollIntoView().run()}
        >
          <option value="" disabled>{t.studioOutline}</option>
          {headings.map(h => <option key={h.pos} value={h.pos}>{h.name}</option>)}
        </select>
        <span className="text-[11px] text-[var(--text-secondary)]">
          {viewMode === "print" ? `${t.studioPage} ${currentPage}/${plan.pageCount} · ` : ""}
          {words} {t.studioWords} · {Math.max(1, Math.ceil(words / 220))} {t.studioMinutes.toLowerCase()}
        </span>
        <div className="ml-auto flex items-center gap-1">
          <Tool title={t.officePrintLayout} aria-pressed={viewMode === "print"} onClick={() => setViewMode("print")}><FileText /></Tool>
          <Tool title={t.officeWebLayout} aria-pressed={viewMode === "web"} onClick={() => setViewMode("web")}><Globe /></Tool>
          <select
            aria-label={t.studioZoom}
            value={zoomMode === "custom" ? String(customZoom) : zoomMode}
            onChange={e => {
              const val = e.target.value;
              if (val === "fit-width" || val === "fit-page") setZoomMode(val);
              else { setZoomMode("custom"); setCustomZoom(+val); }
            }}
            className={fieldStyle}
          >
            <option value="fit-width">{t.officeFitWidth}</option>
            <option value="fit-page">{t.officeFitPage}</option>
            {[60, 75, 90, 100, 125, 150, 200].map(z => <option key={z} value={String(z)}>{z}%</option>)}
          </select>
          <Tool title={t.officePrint} onClick={() => printWordDocument(clean(editor.getHTML()), page)}><Printer />PDF</Tool>
          <Tool title="DOCX" disabled={busy} onClick={download}><Download />DOCX</Tool>
        </div>
        {failed && <span role="alert">{t.studioDownloadError}</span>}
      </ToolRow>
    </div>
  );
}
