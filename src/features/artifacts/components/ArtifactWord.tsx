"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import { useEditor } from "@tiptap/react";
import { StarterKit } from "@tiptap/starter-kit";
import { TextStyleKit } from "@tiptap/extension-text-style";
import { Highlight } from "@tiptap/extension-highlight";
import { TextAlign } from "@tiptap/extension-text-align";
import { TableKit } from "@tiptap/extension-table";
import { translations, type Locale } from "@/lib/i18n/translations";
import { WordGraphic, baselineMarks, CellShade } from "./WordGraphic";
import { PageBreak, ParagraphLayout } from "./WordLayout";
import { WordPagination, refreshWordPagination } from "./WordPagination";
import { WordCallout, WordFootnote, WordMathBlock, WordMathInline, WordToc } from "./WordRichNodes";
import { WordCodeHighlight, WordImage, WordTaskItem, WordTaskList } from "./WordMediaNodes";
import { printWordDocument } from "./WordPrint";
import { pageAtPosition, wordPageMetrics, type WordPaginationPlan } from "../word-pagination";
import { pageSetup, pageSize, resolvedMargins, wordArticle, wordHtml, type PageSetup } from "../word-source";
import { ArtifactWordRibbon, type WordPaperTheme, type WordViewMode, type WordZoomMode } from "./ArtifactWordRibbon";
import { cleanWordHtml as clean, WordSearchBar, WordStatusBar, WordZoneBar } from "./WordToolBars";
import {
  WordWorkspaceBody,
  collectWordHeadings,
  computeWordZoom,
  exportWordDocx,
  handleWordRootKeyDown,
  locateWordMatches,
} from "./ArtifactWordParts";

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

  const zoom = useMemo(
    () => computeWordZoom(zoomMode, customZoom, width, height, viewport),
    [zoomMode, customZoom, width, height, viewport],
  );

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

  const headings = collectWordHeadings(editor, plan);
  const words = editor.getText().match(/\S+/g)?.length ?? 0;
  const currentPage = pageAtPosition(plan, editor.state.selection.from);
  const totalHeight = plan.pageCount * metrics.pageHeight + (plan.pageCount - 1) * metrics.gap;

  function updatePage(patch: Partial<PageSetup>) {
    last.current = wordArticle(editor!.getHTML(), { ...page, ...patch });
    onChangeCode(last.current);
  }

  async function download() {
    setBusy(true);
    setFailed(false);
    try {
      await exportWordDocx(code, title);
    } catch {
      setFailed(true);
    } finally {
      setBusy(false);
    }
  }

  return (
    <div
      className="flex h-full flex-col"
      onKeyDown={e =>
        handleWordRootKeyDown(e, {
          editor,
          editingZone,
          search,
          onOpenSearch: initialFind => {
            if (initialFind !== undefined) setFind(initialFind);
            setSearch(true);
            setMatches(undefined);
          },
          onCloseEditingZone: () => setEditingZone(null),
          onCloseSearch: () => setSearch(false),
        })
      }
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
        <WordSearchBar
          locale={locale}
          find={find}
          replace={replace}
          matchCase={matchCase}
          matches={matches}
          onFindChange={v => { setFind(v); setMatches(undefined); }}
          onReplaceChange={setReplace}
          onToggleMatchCase={() => { setMatchCase(!matchCase); setMatches(undefined); }}
          onLocate={mode => setMatches(locateWordMatches(editor, find, replace, matchCase, mode))}
        />
      )}

      {editingZone && (
        <WordZoneBar
          locale={locale}
          zone={editingZone}
          page={page}
          onUpdatePage={updatePage}
          onClose={() => setEditingZone(null)}
        />
      )}

      <WordWorkspaceBody
        editor={editor}
        locale={locale}
        t={t}
        page={page}
        width={width}
        margins={margins}
        metrics={metrics}
        plan={plan}
        totalHeight={totalHeight}
        zoom={zoom}
        viewMode={viewMode}
        paperTheme={paperTheme}
        showOutline={showOutline}
        showRuler={showRuler}
        showComments={showComments}
        headings={headings}
        scrollRef={scrollRef}
        stageRef={stageRef}
        onCloseOutline={() => setShowOutline(false)}
        onCloseComments={() => setShowComments(false)}
        onEditZone={setEditingZone}
        onOpenLink={() => setLinkOpen(true)}
        onUpdatePage={updatePage}
      />

      <WordStatusBar
        locale={locale}
        search={search}
        showOutline={showOutline}
        headings={headings}
        viewMode={viewMode}
        currentPage={currentPage}
        pageCount={plan.pageCount}
        words={words}
        zoomMode={zoomMode}
        customZoom={customZoom}
        busy={busy}
        failed={failed}
        onToggleSearch={() => setSearch(!search)}
        onToggleOutline={() => setShowOutline(v => !v)}
        onSelectHeading={pos => editor.chain().focus().setTextSelection(pos).scrollIntoView().run()}
        onViewModeChange={setViewMode}
        onZoomChange={(mode, custom) => {
          setZoomMode(mode);
          if (custom !== undefined) setCustomZoom(custom);
        }}
        onPrint={() => printWordDocument(clean(editor.getHTML()), page)}
        onDownload={download}
      />
    </div>
  );
}
