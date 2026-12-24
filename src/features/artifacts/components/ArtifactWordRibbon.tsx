"use client";

import { useState } from "react";
import type { Editor } from "@tiptap/core";
import {
  AlignCenter,
  AlignJustify,
  AlignLeft,
  AlignRight,
  Bold,
  CheckSquare,
  Eraser,
  FileText,
  Globe,
  Highlighter,
  IndentDecrease,
  IndentIncrease,
  Italic,
  Link2,
  List,
  ListOrdered,
  ListTree,
  Quote,
  Ruler,
  Strikethrough,
  Underline,
} from "lucide-react";
import { translations, type Locale } from "@/lib/i18n/translations";
import { WordLayout } from "./WordLayout";
import { WordInsertTab } from "./WordInsertTab";
import { WordTableBar } from "./WordTableBar";
import {
  type PageSetup,
  wordColor,
  wordFonts,
  wordHighlightColors,
  wordSizes,
} from "../word-source";
import { Tool, ToolRow, fieldStyle } from "./ArtifactControls";
import styles from "./word.module.css";

export type WordViewMode = "print" | "web";
export type WordPaperTheme = "light" | "sepia" | "dark";
export type WordZoomMode = "custom" | "fit-width" | "fit-page";
type RibbonTab = "home" | "insert" | "layout" | "view";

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
}

export function ArtifactWordRibbon({
  editor,
  locale,
  page,
  update,
  budget,
  viewMode,
  onViewModeChange,
  paperTheme,
  onPaperThemeChange,
  showOutline,
  onToggleOutline,
  showRuler,
  onToggleRuler,
  zoomMode,
  onZoomModeChange,
  linkOpen,
  onToggleLink,
}: Props) {
  const t = translations[locale];
  const [tab, setTab] = useState<RibbonTab>("home");
  const [linkVal, setLinkVal] = useState("");
  const [hlOpen, setHlOpen] = useState(false);

  const text = editor.getAttributes("textStyle");
  const heading = editor.getAttributes("heading").level ?? 0;
  const activeBlock = editor.getAttributes(editor.isActive("heading") ? "heading" : "paragraph");
  const focus = () => editor.chain().focus();
  const validLink = !linkVal || /^(?:https?:\/\/|mailto:)/i.test(linkVal);
  const table = editor.isActive("table");

  function openLinkBar() {
    if (linkOpen) {
      onToggleLink(false);
    } else {
      setLinkVal(editor.getAttributes("link").href ?? "https://");
      onToggleLink(true);
    }
  }

  function toggleTaskList() {
    if (editor.isActive("taskList")) {
      focus().lift("taskItem").run();
    } else {
      focus()
        .insertContent({
          type: "taskList",
          content: [{ type: "taskItem", attrs: { checked: false }, content: [{ type: "paragraph" }] }],
        })
        .run();
    }
  }

  const tabs: [RibbonTab, string][] = [
    ["home", t.officeTabHome],
    ["insert", t.officeTabInsert],
    ["layout", t.officeTabLayout],
    ["view", t.officeTabView],
  ];

  return (
    <div
      className="max-h-[46%] shrink-0 overflow-auto"
      onMouseDown={e => {
        if ((e.target as Element).closest("button")) e.preventDefault();
      }}
    >
      <div className={styles.ribbonTabs} role="tablist" aria-label="Word Ribbon">
        {tabs.map(([id, label]) => (
          <button
            key={id}
            type="button"
            role="tab"
            aria-selected={tab === id}
            className={styles.ribbonTab + (tab === id ? " " + styles.ribbonTabActive : "")}
            onClick={() => setTab(id)}
          >
            {label}
          </button>
        ))}
      </div>

      {tab === "home" && (
        <>
          <ToolRow>
            <select
              aria-label={t.studioHeading}
              className={fieldStyle + " max-w-28"}
              value={heading}
              onChange={e =>
                e.target.value === "0"
                  ? focus().setParagraph().run()
                  : focus().setHeading({ level: Number(e.target.value) as 1 | 2 | 3 | 4 | 5 | 6 }).run()
              }
            >
              <option value={0}>{t.officeNormal}</option>
              {[1, 2, 3, 4, 5, 6].map(n => (
                <option key={n} value={n}>
                  {t.studioHeading} {n}
                </option>
              ))}
            </select>
            <select
              aria-label={t.officeFont}
              value={text.fontFamily?.replaceAll('"', "") || "Inter"}
              className={fieldStyle + " max-w-32"}
              onChange={e => focus().setFontFamily(e.target.value).run()}
            >
              {wordFonts.map(font => (
                <option key={font}>{font}</option>
              ))}
            </select>
            <select
              aria-label={t.officeSize}
              className={fieldStyle}
              value={text.fontSize ?? ""}
              onChange={e =>
                e.target.value ? focus().setFontSize(e.target.value).run() : focus().unsetFontSize().run()
              }
            >
              <option value="">pt</option>
              {wordSizes.map(n => (
                <option value={n + "pt"} key={n}>
                  {n}
                </option>
              ))}
            </select>
            <Tool title={t.studioBold} aria-pressed={editor.isActive("bold")} onClick={() => focus().toggleBold().run()}>
              <Bold />
            </Tool>
            <Tool title={t.studioItalic} aria-pressed={editor.isActive("italic")} onClick={() => focus().toggleItalic().run()}>
              <Italic />
            </Tool>
            <Tool title={t.officeUnderline} aria-pressed={editor.isActive("underline")} onClick={() => focus().toggleUnderline().run()}>
              <Underline />
            </Tool>
            <Tool title={t.officeStrike} aria-pressed={editor.isActive("strike")} onClick={() => focus().toggleStrike().run()}>
              <Strikethrough />
            </Tool>
            <input
              aria-label={t.officeTextColor}
              title={t.officeTextColor}
              type="color"
              className="size-6 cursor-pointer rounded border border-[var(--border-subtle)]"
              value={wordColor(text.color ?? "") || "#202a3b"}
              onChange={e => focus().setColor(e.target.value).run()}
            />
            <Tool title={t.officeHighlight} aria-pressed={hlOpen || editor.isActive("highlight")} onClick={() => setHlOpen(!hlOpen)}>
              <Highlighter />
            </Tool>
            <Tool title={t.officeSuper} aria-pressed={editor.isActive("sup")} onClick={() => focus().toggleMark("sup").run()}>
              x²
            </Tool>
            <Tool title={t.officeSub} aria-pressed={editor.isActive("sub")} onClick={() => focus().toggleMark("sub").run()}>
              x₂
            </Tool>
            <Tool title={t.officeClear} onClick={() => focus().unsetAllMarks().clearNodes().run()}>
              <Eraser />
            </Tool>
          </ToolRow>
          {hlOpen && (
            <ToolRow>
              <span className="text-[11px] text-[var(--text-secondary)]">{t.officeHighlight}:</span>
              {wordHighlightColors.map(color => (
                <button
                  key={color}
                  type="button"
                  title={color}
                  aria-label={color}
                  className="size-5 cursor-pointer rounded border border-black/15"
                  style={{ backgroundColor: color }}
                  onClick={() => {
                    focus().toggleHighlight({ color }).run();
                    setHlOpen(false);
                  }}
                />
              ))}
              <Tool
                title={t.officeNoFill}
                onClick={() => {
                  focus().unsetHighlight().run();
                  setHlOpen(false);
                }}
              >
                {t.officeNoFill}
              </Tool>
            </ToolRow>
          )}
          <ToolRow>
            {(
              [
                ["left", AlignLeft, t.officeLeft],
                ["center", AlignCenter, t.officeCenter],
                ["right", AlignRight, t.officeRight],
                ["justify", AlignJustify, t.officeJustify],
              ] as const
            ).map(([align, Icon, label]) => (
              <Tool
                key={align}
                title={label}
                aria-pressed={editor.isActive({ textAlign: align })}
                onClick={() => focus().setTextAlign(align).run()}
              >
                <Icon />
              </Tool>
            ))}
            <Tool title={t.studioList} aria-pressed={editor.isActive("bulletList")} onClick={() => focus().toggleBulletList().run()}>
              <List />
            </Tool>
            <Tool title={t.officeNumbered} aria-pressed={editor.isActive("orderedList")} onClick={() => focus().toggleOrderedList().run()}>
              <ListOrdered />
            </Tool>
            <Tool title={t.officeTaskList} aria-pressed={editor.isActive("taskList")} onClick={toggleTaskList}>
              <CheckSquare />
            </Tool>
            <Tool
              title={t.officeOutdent}
              disabled={!activeBlock.indent}
              onClick={() =>
                focus()
                  .updateAttributes("paragraph", { indent: Math.max(0, (activeBlock.indent || 0) - 1) })
                  .updateAttributes("heading", { indent: Math.max(0, (activeBlock.indent || 0) - 1) })
                  .run()
              }
            >
              <IndentDecrease />
            </Tool>
            <Tool
              title={t.officeIndent}
              disabled={(activeBlock.indent || 0) >= 6}
              onClick={() =>
                focus()
                  .updateAttributes("paragraph", { indent: Math.min(6, (activeBlock.indent || 0) + 1) })
                  .updateAttributes("heading", { indent: Math.min(6, (activeBlock.indent || 0) + 1) })
                  .run()
              }
            >
              <IndentIncrease />
            </Tool>
            <Tool title={t.officeQuote} aria-pressed={editor.isActive("blockquote")} onClick={() => focus().toggleBlockquote().run()}>
              <Quote />
            </Tool>
            <Tool title={t.studioLink} aria-pressed={linkOpen || editor.isActive("link")} onClick={openLinkBar}>
              <Link2 />
            </Tool>
          </ToolRow>
        </>
      )}

      {tab === "insert" && <WordInsertTab editor={editor} locale={locale} budget={budget} table={table} />}
      {tab === "layout" && <WordLayout editor={editor} locale={locale} page={page} update={update} />}

      {tab === "view" && (
        <ToolRow>
          <Tool title={t.officePrintLayout} aria-pressed={viewMode === "print"} onClick={() => onViewModeChange("print")}>
            <FileText />
            {t.officePrintLayout}
          </Tool>
          <Tool title={t.officeWebLayout} aria-pressed={viewMode === "web"} onClick={() => onViewModeChange("web")}>
            <Globe />
            {t.officeWebLayout}
          </Tool>
          <Tool title={t.studioOutline} aria-pressed={showOutline} onClick={onToggleOutline}>
            <ListTree />
            {t.studioOutline}
          </Tool>
          <Tool title={t.officeRuler} aria-pressed={showRuler} onClick={onToggleRuler}>
            <Ruler />
            {t.officeRuler}
          </Tool>
          <Tool title={t.officeFitWidth} aria-pressed={zoomMode === "fit-width"} onClick={() => onZoomModeChange("fit-width")}>
            {t.officeFitWidth}
          </Tool>
          <Tool title={t.officeFitPage} aria-pressed={zoomMode === "fit-page"} onClick={() => onZoomModeChange("fit-page")}>
            {t.officeFitPage}
          </Tool>
          <label className="ml-auto flex items-center gap-1">
            {t.officePaperTheme}
            <select
              aria-label={t.officePaperTheme}
              className={fieldStyle}
              value={paperTheme}
              onChange={e => onPaperThemeChange(e.target.value as WordPaperTheme)}
            >
              <option value="light">{t.officeThemeWhite}</option>
              <option value="sepia">{t.officeThemeSepia}</option>
              <option value="dark">{t.officeThemeDark}</option>
            </select>
          </label>
        </ToolRow>
      )}

      {linkOpen && (
        <ToolRow>
          <input
            className={fieldStyle + " flex-1"}
            type="url"
            value={linkVal}
            aria-label={t.studioLink}
            onChange={e => setLinkVal(e.target.value)}
          />
          <Tool
            title={t.officeApply}
            disabled={!validLink}
            onClick={() => {
              const chain = focus().extendMarkRange("link");
              if (!linkVal) chain.unsetLink().run();
              else if (editor.state.selection.empty && !editor.isActive("link")) {
                chain.insertContent({ type: "text", text: linkVal, marks: [{ type: "link", attrs: { href: linkVal } }] }).run();
              } else chain.setLink({ href: linkVal }).run();
              onToggleLink(false);
            }}
          >
            {t.officeApply}
          </Tool>
        </ToolRow>
      )}

      {table && <WordTableBar editor={editor} locale={locale} />}
    </div>
  );
}
