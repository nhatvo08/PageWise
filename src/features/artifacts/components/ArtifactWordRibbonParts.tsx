"use client";

import type { Editor } from "@tiptap/core";
import {
  AlignCenter, AlignJustify, AlignLeft, AlignRight, Bold, BookOpen, CheckSquare,
  Eraser, FileText, Globe, Highlighter, IndentDecrease, IndentIncrease, Italic,
  Link2, List, ListOrdered, ListTree, MessageSquare, Paintbrush, Quote, Ruler,
  Search, Strikethrough, Underline,
} from "lucide-react";
import { translations, type Locale } from "@/lib/i18n/translations";
import {
  type PageSetup,
  wordColor,
  wordFonts,
  wordHighlightColors,
  wordSizes,
} from "../word-source";
import { Tool, ToolRow, fieldStyle } from "./ArtifactControls";
import { OfficeRibbonGroup } from "./office-ui/OfficeShell";

export type WordViewMode = "print" | "web";
export type WordPaperTheme = "light" | "sepia" | "dark";
export type WordZoomMode = "custom" | "fit-width" | "fit-page";

export interface CopiedFormat {
  bold: boolean;
  italic: boolean;
  underline: boolean;
  color?: string;
  fontFamily?: string;
  fontSize?: string;
}

export function WordHomeTabContent({
  editor, locale, painter, onTogglePainter, hlOpen, onToggleHl, linkOpen, onOpenLink,
}: {
  editor: Editor;
  locale: Locale;
  painter: CopiedFormat | null;
  onTogglePainter: () => void;
  hlOpen: boolean;
  onToggleHl: () => void;
  linkOpen: boolean;
  onOpenLink: () => void;
}) {
  const t = translations[locale];
  const vi = locale === "vi";
  const text = editor.getAttributes("textStyle");
  const heading = editor.getAttributes("heading").level ?? 0;
  const activeBlock = editor.getAttributes(editor.isActive("heading") ? "heading" : "paragraph");
  const focus = () => editor.chain().focus();

  const stylePresets: { id: string; label: string; active: boolean; className: string; apply: () => void }[] = [
    { id: "normal", label: vi ? "Thường" : "Normal", active: heading === 0 && !editor.isActive("blockquote"), className: "text-[11px] font-normal", apply: () => focus().setParagraph().run() },
    { id: "h1", label: "Heading 1", active: heading === 1, className: "text-xs font-bold text-[#2B579A]", apply: () => focus().toggleHeading({ level: 1 }).run() },
    { id: "h2", label: "Heading 2", active: heading === 2, className: "text-[11px] font-semibold text-[#2B579A]", apply: () => focus().toggleHeading({ level: 2 }).run() },
    { id: "h3", label: "Heading 3", active: heading === 3, className: "text-[11px] font-medium", apply: () => focus().toggleHeading({ level: 3 }).run() },
    { id: "quote", label: vi ? "Trích dẫn" : "Quote", active: editor.isActive("blockquote"), className: "text-[11px] italic text-[var(--text-muted)]", apply: () => focus().toggleBlockquote().run() },
  ];

  return (
    <>
      <OfficeRibbonGroup label={vi ? "Bảng tạm" : "Clipboard"}>
        <Tool
          title={painter ? (vi ? "Bấm để dán định dạng lên vùng chọn" : "Click to apply copied format") : (vi ? "Sao chép định dạng (Format Painter)" : "Format Painter")}
          aria-pressed={!!painter}
          onClick={onTogglePainter}
        >
          <Paintbrush />
        </Tool>
        <Tool title={t.officeClear} onClick={() => focus().unsetAllMarks().clearNodes().run()}>
          <Eraser />
        </Tool>
      </OfficeRibbonGroup>

      <OfficeRibbonGroup label={vi ? "Phông chữ" : "Font"}>
        <select
          className={fieldStyle + " max-w-28"}
          aria-label={t.officeFont}
          value={text.fontFamily ?? ""}
          onChange={e => (e.target.value ? focus().setFontFamily(e.target.value).run() : focus().unsetFontFamily().run())}
        >
          <option value="">{t.officeFont}</option>
          {wordFonts.map(font => <option key={font}>{font}</option>)}
        </select>
        <select
          className={fieldStyle}
          aria-label={t.officeSize}
          value={text.fontSize ? parseInt(text.fontSize, 10) : ""}
          onChange={e => (e.target.value ? focus().setFontSize(e.target.value + "pt").run() : focus().unsetFontSize().run())}
        >
          <option value="">pt</option>
          {wordSizes.map(n => <option key={n}>{n}</option>)}
        </select>
        <Tool title={t.studioBold} aria-pressed={editor.isActive("bold")} onClick={() => focus().toggleBold().run()}><Bold /></Tool>
        <Tool title={t.studioItalic} aria-pressed={editor.isActive("italic")} onClick={() => focus().toggleItalic().run()}><Italic /></Tool>
        <Tool title={t.officeUnderline} aria-pressed={editor.isActive("underline")} onClick={() => focus().toggleUnderline().run()}><Underline /></Tool>
        <Tool title={t.officeStrike} aria-pressed={editor.isActive("strike")} onClick={() => focus().toggleStrike().run()}><Strikethrough /></Tool>
        <Tool title={t.officeHighlight} aria-pressed={editor.isActive("highlight") || hlOpen} onClick={onToggleHl}><Highlighter /></Tool>
        <input
          type="color"
          aria-label={t.officeTextColor}
          className="size-5 cursor-pointer"
          value={wordColor(text.color)}
          onChange={e => focus().setColor(e.target.value).run()}
        />
      </OfficeRibbonGroup>

      <OfficeRibbonGroup label={vi ? "Đoạn văn" : "Paragraph"}>
        <Tool title={vi ? "Danh sách dấu chấm" : "Bullet list"} aria-pressed={editor.isActive("bulletList")} onClick={() => focus().toggleBulletList().run()}><List /></Tool>
        <Tool title={t.officeNumbered} aria-pressed={editor.isActive("orderedList")} onClick={() => focus().toggleOrderedList().run()}><ListOrdered /></Tool>
        <Tool title={vi ? "Danh sách công việc" : "Checklist"} aria-pressed={editor.isActive("taskList")} onClick={() => focus().toggleTaskList().run()}><CheckSquare /></Tool>
        {([["left", AlignLeft, t.officeLeft], ["center", AlignCenter, t.officeCenter], ["right", AlignRight, t.officeRight], ["justify", AlignJustify, t.officeJustify]] as const).map(
          ([a, Icon, label]) => (
            <Tool key={a} title={label} aria-pressed={editor.isActive({ textAlign: a })} onClick={() => focus().setTextAlign(a).run()}><Icon /></Tool>
          )
        )}
        <Tool title={t.officeOutdent} disabled={!activeBlock.indent} onClick={() => focus().updateAttributes(heading ? "heading" : "paragraph", { indent: Math.max(0, (activeBlock.indent || 0) - 1) }).run()}><IndentDecrease /></Tool>
        <Tool title={t.officeIndent} disabled={(activeBlock.indent || 0) >= 6} onClick={() => focus().updateAttributes(heading ? "heading" : "paragraph", { indent: Math.min(6, (activeBlock.indent || 0) + 1) }).run()}><IndentIncrease /></Tool>
        <Tool title={vi ? "Chèn liên kết" : "Insert link"} aria-pressed={editor.isActive("link") || linkOpen} onClick={onOpenLink}><Link2 /></Tool>
      </OfficeRibbonGroup>

      <OfficeRibbonGroup label={vi ? "Kiểu (Styles)" : "Styles"}>
        <div className="flex items-center gap-1">
          {stylePresets.map(st => (
            <button
              key={st.id}
              type="button"
              onClick={st.apply}
              className={`cursor-pointer rounded border px-2 py-0.5 transition-colors ${st.className} ${
                st.active ? "border-[#2B579A] bg-[#2B579A]/12" : "border-[var(--border-subtle)] bg-[var(--bg-primary)] hover:bg-[var(--bg-elevated)]"
              }`}
            >
              {st.label}
            </button>
          ))}
        </div>
      </OfficeRibbonGroup>
    </>
  );
}

export function WordDesignTabContent({
  vi, page, update, paperTheme, onPaperThemeChange,
}: {
  vi: boolean;
  page: PageSetup;
  update: (patch: Partial<PageSetup>) => void;
  paperTheme: WordPaperTheme;
  onPaperThemeChange: (theme: WordPaperTheme) => void;
}) {
  return (
    <>
      <OfficeRibbonGroup label={vi ? "Nền giấy" : "Page Color"}>
        {(["light", "sepia", "dark"] as const).map(mode => (
          <Tool key={mode} title={mode} aria-pressed={paperTheme === mode} onClick={() => onPaperThemeChange(mode)}>
            {mode === "light" ? (vi ? "Sáng" : "Light") : mode === "sepia" ? "Sepia" : (vi ? "Tối" : "Dark")}
          </Tool>
        ))}
      </OfficeRibbonGroup>
      <OfficeRibbonGroup label={vi ? "Hình mờ (Watermark)" : "Watermark"}>
        {["CONFIDENTIAL", "DRAFT", "SAMPLE"].map(wm => (
          <Tool key={wm} title={wm} aria-pressed={page.watermark === wm} onClick={() => update({ watermark: page.watermark === wm ? undefined : wm })}>
            {wm}
          </Tool>
        ))}
        {page.watermark && (
          <Tool title={vi ? "Xóa hình mờ" : "Remove Watermark"} onClick={() => update({ watermark: undefined })}>
            <Eraser />
          </Tool>
        )}
      </OfficeRibbonGroup>
    </>
  );
}

export function WordReferencesTabContent({
  editor, locale, showOutline, onToggleOutline,
}: {
  editor: Editor;
  locale: Locale;
  showOutline: boolean;
  onToggleOutline: () => void;
}) {
  const t = translations[locale];
  const vi = locale === "vi";
  const focus = () => editor.chain().focus();
  return (
    <OfficeRibbonGroup label={vi ? "Mục lục & Trích dẫn" : "Table of Contents & Citations"}>
      <Tool title={t.officeInsertToc} onClick={() => focus().insertContent({ type: "wordToc" }).run()}>
        <BookOpen />{t.officeToc}
      </Tool>
      <Tool title={t.officeQuote} aria-pressed={editor.isActive("blockquote")} onClick={() => focus().toggleBlockquote().run()}>
        <Quote />{t.officeQuote}
      </Tool>
      <Tool title={t.studioOutline} aria-pressed={showOutline} onClick={onToggleOutline}>
        <ListTree />{t.studioOutline}
      </Tool>
    </OfficeRibbonGroup>
  );
}

export function WordReviewTabContent({
  vi, showComments, onToggleComments, commentCount, onToggleFind,
}: {
  vi: boolean;
  showComments?: boolean;
  onToggleComments?: () => void;
  commentCount: number;
  onToggleFind?: () => void;
}) {
  return (
    <OfficeRibbonGroup label={vi ? "Nhận xét & Kiểm duyệt" : "Comments & Proofing"}>
      {onToggleComments && (
        <Tool title={vi ? "Mở bảng Ghi chú" : "Toggle Comments"} aria-pressed={!!showComments} onClick={onToggleComments}>
          <MessageSquare />{vi ? `Ghi chú (${commentCount})` : `Comments (${commentCount})`}
        </Tool>
      )}
      {onToggleFind && (
        <Tool title={vi ? "Tìm & Thay thế (Ctrl+F)" : "Find & Replace (Ctrl+F)"} onClick={onToggleFind}>
          <Search />{vi ? "Tìm & Thay thế" : "Find & Replace"}
        </Tool>
      )}
    </OfficeRibbonGroup>
  );
}

export function WordViewTabContent({
  locale, viewMode, onViewModeChange, showOutline, onToggleOutline, showRuler, onToggleRuler, zoomMode, onZoomModeChange,
}: {
  locale: Locale;
  viewMode: WordViewMode;
  onViewModeChange: (mode: WordViewMode) => void;
  showOutline: boolean;
  onToggleOutline: () => void;
  showRuler: boolean;
  onToggleRuler: () => void;
  zoomMode: WordZoomMode;
  onZoomModeChange: (mode: WordZoomMode) => void;
}) {
  const t = translations[locale];
  const vi = locale === "vi";
  return (
    <>
      <OfficeRibbonGroup label={vi ? "Chế độ xem" : "Views"}>
        <Tool title={t.officePrintLayout} aria-pressed={viewMode === "print"} onClick={() => onViewModeChange("print")}><FileText />{t.officePrintLayout}</Tool>
        <Tool title={t.officeWebLayout} aria-pressed={viewMode === "web"} onClick={() => onViewModeChange("web")}><Globe />{t.officeWebLayout}</Tool>
      </OfficeRibbonGroup>
      <OfficeRibbonGroup label={vi ? "Hiển thị" : "Show"}>
        <Tool title={t.studioOutline} aria-pressed={showOutline} onClick={onToggleOutline}><ListTree />{t.studioOutline}</Tool>
        <Tool title={t.officeRuler} aria-pressed={showRuler} onClick={onToggleRuler}><Ruler />{t.officeRuler}</Tool>
      </OfficeRibbonGroup>
      <OfficeRibbonGroup label={vi ? "Thu phóng" : "Zoom"}>
        <Tool title={t.officeFitWidth} aria-pressed={zoomMode === "fit-width"} onClick={() => onZoomModeChange(zoomMode === "fit-width" ? "custom" : "fit-width")}>{t.officeFitWidth}</Tool>
        <Tool title={t.officeFitPage} aria-pressed={zoomMode === "fit-page"} onClick={() => onZoomModeChange(zoomMode === "fit-page" ? "custom" : "fit-page")}>{t.officeFitPage}</Tool>
      </OfficeRibbonGroup>
    </>
  );
}

export function WordHighlightBar({
  editor, locale, onClose,
}: {
  editor: Editor;
  locale: Locale;
  onClose: () => void;
}) {
  const t = translations[locale];
  const focus = () => editor.chain().focus();
  return (
    <ToolRow>
      {wordHighlightColors.map(c => (
        <button
          key={c}
          type="button"
          title={c}
          style={{ backgroundColor: c }}
          className="size-5 cursor-pointer rounded border border-[var(--border-subtle)]"
          onClick={() => { focus().setHighlight({ color: c }).run(); onClose(); }}
        />
      ))}
      <Tool title={t.officeClear} onClick={() => { focus().unsetHighlight().run(); onClose(); }}>{t.officeClear}</Tool>
    </ToolRow>
  );
}

export function WordLinkBar({
  editor, locale, linkVal, onLinkValChange, onClose,
}: {
  editor: Editor;
  locale: Locale;
  linkVal: string;
  onLinkValChange: (val: string) => void;
  onClose: () => void;
}) {
  const t = translations[locale];
  const vi = locale === "vi";
  const validLink = !linkVal || /^(?:https?:\/\/|mailto:)/i.test(linkVal);
  const focus = () => editor.chain().focus();
  return (
    <ToolRow>
      <input
        type="url"
        className={fieldStyle + " flex-1"}
        aria-label={vi ? "Liên kết" : "Link"}
        placeholder="https://..."
        value={linkVal}
        onChange={e => onLinkValChange(e.target.value)}
      />
      <Tool
        title={t.officeApply}
        disabled={!validLink}
        onClick={() => {
          if (!linkVal.trim()) focus().unsetLink().run();
          else focus().setLink({ href: linkVal.trim() }).run();
          onClose();
        }}
      >
        {t.officeApply}
      </Tool>
      <Tool title={t.studioClose} onClick={onClose}>×</Tool>
    </ToolRow>
  );
}
