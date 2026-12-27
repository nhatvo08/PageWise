"use client";

import { useState } from "react";
import type { Editor } from "@tiptap/core";
import type { Locale } from "@/lib/i18n/translations";
import { WordLayout } from "./WordLayout";
import { WordInsertTab } from "./WordInsertTab";
import { WordTableBar } from "./WordTableBar";
import type { PageSetup } from "../word-source";
import { OfficeRibbon } from "./office-ui/OfficeShell";
import {
  WordDesignTabContent,
  WordHighlightBar,
  WordHomeTabContent,
  WordLinkBar,
  WordReferencesTabContent,
  WordReviewTabContent,
  WordViewTabContent,
  type CopiedFormat,
  type WordPaperTheme,
  type WordViewMode,
  type WordZoomMode,
} from "./ArtifactWordRibbonParts";

export type { WordPaperTheme, WordViewMode, WordZoomMode };
type RibbonTab = "home" | "insert" | "design" | "layout" | "references" | "review" | "view";

interface Props {
  budget: number;
  editor: Editor;
  locale: Locale;
  page: PageSetup;
  update: (patch: Partial<PageSetup>) => void;
  viewMode: WordViewMode;
  onViewModeChange: (mode: WordViewMode) => void;
  paperTheme: WordPaperTheme;
  onPaperThemeChange: (theme: WordPaperTheme) => void;
  showOutline: boolean;
  onToggleOutline: () => void;
  showRuler: boolean;
  onToggleRuler: () => void;
  zoomMode: WordZoomMode;
  onZoomModeChange: (mode: WordZoomMode) => void;
  linkOpen: boolean;
  onToggleLink: (open: boolean) => void;
  showComments?: boolean;
  onToggleComments?: () => void;
  commentCount?: number;
  onToggleFind?: () => void;
}

function applyOrCopyWordFormat(
  editor: Editor,
  painter: CopiedFormat | null,
  setPainter: (next: CopiedFormat | null) => void,
) {
  if (painter) {
    const chain = editor.chain().focus();
    if (painter.bold) chain.setBold(); else chain.unsetBold();
    if (painter.italic) chain.setItalic(); else chain.unsetItalic();
    if (painter.underline) chain.setUnderline(); else chain.unsetUnderline();
    if (painter.color) chain.setColor(painter.color);
    if (painter.fontFamily) chain.setFontFamily(painter.fontFamily);
    if (painter.fontSize) chain.setFontSize(painter.fontSize);
    chain.run();
    setPainter(null);
    return;
  }
  const text = editor.getAttributes("textStyle");
  setPainter({
    bold: editor.isActive("bold"),
    italic: editor.isActive("italic"),
    underline: editor.isActive("underline"),
    color: text.color,
    fontFamily: text.fontFamily,
    fontSize: text.fontSize,
  });
}

export function ArtifactWordRibbon({
  editor, locale, page, update, budget, viewMode, onViewModeChange,
  paperTheme, onPaperThemeChange, showOutline, onToggleOutline, showRuler, onToggleRuler,
  zoomMode, onZoomModeChange, linkOpen, onToggleLink,
  showComments, onToggleComments, commentCount = 0, onToggleFind,
}: Props) {
  const vi = locale === "vi";
  const [tab, setTab] = useState<RibbonTab>("home");
  const [collapsed, setCollapsed] = useState(false);
  const [linkVal, setLinkVal] = useState("");
  const [hlOpen, setHlOpen] = useState(false);
  const [painter, setPainter] = useState<CopiedFormat | null>(null);
  const table = editor.isActive("table");

  function openLinkBar() {
    if (linkOpen) { onToggleLink(false); return; }
    setLinkVal(editor.getAttributes("link").href ?? "");
    onToggleLink(true);
  }

  const tabs = [
    { id: "home", label: vi ? "Trang chủ" : "Home" },
    { id: "insert", label: vi ? "Chèn" : "Insert" },
    { id: "design", label: vi ? "Thiết kế" : "Design" },
    { id: "layout", label: vi ? "Bố cục" : "Layout" },
    { id: "references", label: vi ? "Tham khảo" : "References" },
    { id: "review", label: vi ? "Đánh giá" : "Review", badge: commentCount > 0 ? String(commentCount) : undefined },
    { id: "view", label: vi ? "Xem" : "View" },
  ];

  return (
    <>
      <OfficeRibbon
        brand="word"
        tabs={tabs}
        activeTab={tab}
        onTabChange={id => setTab(id as RibbonTab)}
        collapsed={collapsed}
        onToggleCollapse={() => setCollapsed(c => !c)}
      >
        {tab === "home" && (
          <WordHomeTabContent
            editor={editor}
            locale={locale}
            painter={painter}
            onTogglePainter={() => applyOrCopyWordFormat(editor, painter, setPainter)}
            hlOpen={hlOpen}
            onToggleHl={() => setHlOpen(v => !v)}
            linkOpen={linkOpen}
            onOpenLink={openLinkBar}
          />
        )}
        {tab === "insert" && <WordInsertTab editor={editor} locale={locale} budget={budget} table={table} />}
        {tab === "design" && (
          <WordDesignTabContent
            vi={vi}
            page={page}
            update={update}
            paperTheme={paperTheme}
            onPaperThemeChange={onPaperThemeChange}
          />
        )}
        {tab === "layout" && <WordLayout editor={editor} locale={locale} page={page} update={update} />}
        {tab === "references" && (
          <WordReferencesTabContent
            editor={editor}
            locale={locale}
            showOutline={showOutline}
            onToggleOutline={onToggleOutline}
          />
        )}
        {tab === "review" && (
          <WordReviewTabContent
            vi={vi}
            showComments={showComments}
            onToggleComments={onToggleComments}
            commentCount={commentCount}
            onToggleFind={onToggleFind}
          />
        )}
        {tab === "view" && (
          <WordViewTabContent
            locale={locale}
            viewMode={viewMode}
            onViewModeChange={onViewModeChange}
            showOutline={showOutline}
            onToggleOutline={onToggleOutline}
            showRuler={showRuler}
            onToggleRuler={onToggleRuler}
            zoomMode={zoomMode}
            onZoomModeChange={onZoomModeChange}
          />
        )}
      </OfficeRibbon>

      {hlOpen && <WordHighlightBar editor={editor} locale={locale} onClose={() => setHlOpen(false)} />}
      {linkOpen && (
        <WordLinkBar
          editor={editor}
          locale={locale}
          linkVal={linkVal}
          onLinkValChange={setLinkVal}
          onClose={() => onToggleLink(false)}
        />
      )}
      {table && <WordTableBar editor={editor} locale={locale} />}
    </>
  );
}
