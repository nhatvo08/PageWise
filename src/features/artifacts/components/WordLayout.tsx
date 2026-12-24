"use client";

import { Extension, Node, type Editor } from "@tiptap/core";
import { IndentDecrease, IndentIncrease, SeparatorHorizontal } from "lucide-react";
import { translations, type Locale } from "@/lib/i18n/translations";
import {
  MARGIN_PRESETS,
  firstLineOptions,
  gapOptions,
  lineOptions,
  resolvedMargins,
  type PageSetup,
  type PaperSize,
} from "../word-source";
import { Tool, ToolRow, fieldStyle } from "./ArtifactControls";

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
  const t = translations[locale];
  const active = editor.getAttributes(editor.isActive("heading") ? "heading" : "paragraph");
  const margins = resolvedMargins(page);

  function apply(attrs: Record<string, number | null>) {
    editor.chain().focus().updateAttributes("paragraph", attrs).updateAttributes("heading", attrs).run();
  }

  function applyPreset(name: keyof typeof MARGIN_PRESETS) {
    const p = MARGIN_PRESETS[name];
    const uniform = p.top === p.bottom && p.top === p.left && p.top === p.right;
    update({
      margin: p.top,
      marginTop: uniform ? undefined : p.top,
      marginBottom: uniform ? undefined : p.bottom,
      marginLeft: uniform ? undefined : p.left,
      marginRight: uniform ? undefined : p.right,
    });
  }

  function updateSide(side: "marginTop" | "marginBottom" | "marginLeft" | "marginRight", value: number) {
    const next = { ...margins };
    if (side === "marginTop") next.top = value;
    if (side === "marginBottom") next.bottom = value;
    if (side === "marginLeft") next.left = value;
    if (side === "marginRight") next.right = value;
    const uniform = next.top === next.bottom && next.top === next.left && next.top === next.right;
    update({
      margin: next.top,
      marginTop: uniform ? undefined : next.top,
      marginBottom: uniform ? undefined : next.bottom,
      marginLeft: uniform ? undefined : next.left,
      marginRight: uniform ? undefined : next.right,
    });
  }

  return (
    <>
      <ToolRow>
        <select
          aria-label={t.officePaper}
          className={fieldStyle}
          value={page.paper}
          onChange={e => update({ paper: e.target.value as PaperSize })}
        >
          <option value="A4">A4</option>
          <option value="Letter">Letter</option>
          <option value="A5">A5</option>
          <option value="Legal">Legal</option>
        </select>
        <select
          aria-label={t.officeOrientation}
          className={fieldStyle}
          value={+page.landscape}
          onChange={e => update({ landscape: !!+e.target.value })}
        >
          <option value={0}>{t.officePortrait}</option>
          <option value={1}>{t.officeLandscape}</option>
        </select>
        <select
          aria-label={t.officeMarginPreset}
          className={fieldStyle}
          value=""
          onChange={e => {
            if (e.target.value) applyPreset(e.target.value as keyof typeof MARGIN_PRESETS);
          }}
        >
          <option value="" disabled>
            {t.officeMargins}
          </option>
          <option value="normal">{t.officeMarginNormal}</option>
          <option value="narrow">{t.officeMarginNarrow}</option>
          <option value="moderate">{t.officeMarginModerate}</option>
          <option value="wide">{t.officeMarginWide}</option>
        </select>
        {(
          [
            ["marginTop", "T", margins.top],
            ["marginBottom", "B", margins.bottom],
            ["marginLeft", "L", margins.left],
            ["marginRight", "R", margins.right],
          ] as const
        ).map(([key, tag, val]) => (
          <label key={key} className="flex items-center gap-0.5 text-[11px] text-[var(--text-secondary)]">
            {tag}
            <input
              aria-label={`${t.officeMargins} ${tag}`}
              type="number"
              min={8}
              max={60}
              className={fieldStyle + " w-12"}
              value={val}
              onChange={e => updateSide(key, Math.max(8, Math.min(60, +e.target.value || 20)))}
            />
          </label>
        ))}
        <label className="flex items-center gap-1">
          {t.officeColumns}
          <select
            aria-label={t.officeColumns}
            className={fieldStyle}
            value={page.columns ?? 1}
            onChange={e => {
              const cols = +e.target.value;
              update({ columns: cols === 2 || cols === 3 ? cols : undefined });
            }}
          >
            <option value={1}>1</option>
            <option value={2}>2</option>
            <option value={3}>3</option>
          </select>
        </label>
        <input
          aria-label={t.officeWatermark}
          placeholder={t.officeWatermark}
          maxLength={60}
          className={fieldStyle + " w-28"}
          value={page.watermark ?? ""}
          onChange={e => update({ watermark: e.target.value || undefined })}
        />
      </ToolRow>
      <ToolRow>
        <label>
          {t.officeLeading}{" "}
          <select
            className={fieldStyle}
            value={active.leading ?? ""}
            onChange={e => apply({ leading: +e.target.value || null })}
          >
            <option value="">—</option>
            {lineOptions.map(n => (
              <option key={n}>{n}</option>
            ))}
          </select>
        </label>
        <label>
          {t.officeBefore}{" "}
          <select
            className={fieldStyle}
            value={active.before ?? ""}
            onChange={e => apply({ before: e.target.value === "" ? null : +e.target.value })}
          >
            <option value="">—</option>
            {gapOptions.map(n => (
              <option key={n} value={n}>
                {n} pt
              </option>
            ))}
          </select>
        </label>
        <label>
          {t.officeAfter}{" "}
          <select
            className={fieldStyle}
            value={active.after ?? ""}
            onChange={e => apply({ after: e.target.value === "" ? null : +e.target.value })}
          >
            <option value="">—</option>
            {gapOptions.map(n => (
              <option key={n} value={n}>
                {n} pt
              </option>
            ))}
          </select>
        </label>
        <label>
          {t.officeFirstLine}{" "}
          <select
            className={fieldStyle}
            value={active.firstLine ?? 0}
            onChange={e => apply({ firstLine: +e.target.value || 0 })}
          >
            {firstLineOptions.map(n => (
              <option key={n} value={n}>
                {n} pt
              </option>
            ))}
          </select>
        </label>
        <Tool title={t.officeOutdent} disabled={!active.indent} onClick={() => apply({ indent: active.indent - 1 })}>
          <IndentDecrease />
        </Tool>
        <Tool title={t.officeIndent} disabled={active.indent >= 6} onClick={() => apply({ indent: (active.indent || 0) + 1 })}>
          <IndentIncrease />
        </Tool>
        <Tool title={t.officeBreak} disabled={editor.isActive("table")} onClick={() => insertPageBreak(editor)}>
          <SeparatorHorizontal />
          {t.officeBreak}
        </Tool>
      </ToolRow>
      <ToolRow>
        <label className="flex items-center gap-1">
          <input
            type="checkbox"
            checked={page.numbered}
            onChange={e => update({ numbered: e.target.checked })}
          />
          {t.officeNumbers}
        </label>
        {page.numbered && (
          <select
            aria-label={t.officePageNumberFormat}
            className={fieldStyle}
            value={page.numberFormat ?? "page"}
            onChange={e =>
              update({ numberFormat: e.target.value === "page-of-total" ? "page-of-total" : undefined })
            }
          >
            <option value="page">1, 2, 3</option>
            <option value="page-of-total">1 / N</option>
          </select>
        )}
        <label className="flex items-center gap-1">
          <input
            type="checkbox"
            checked={page.differentFirstPage === true}
            onChange={e => update({ differentFirstPage: e.target.checked || undefined })}
          />
          {t.officeDifferentFirstPage}
        </label>
        <input
          aria-label={t.officeHeader}
          placeholder={t.officeHeader}
          maxLength={160}
          className={fieldStyle + " w-28 flex-1"}
          value={page.header}
          onChange={e => update({ header: e.target.value })}
        />
        <input
          aria-label={t.officeHeaderCenter}
          placeholder={t.officeHeaderCenter}
          maxLength={160}
          className={fieldStyle + " w-24 flex-1"}
          value={page.headerCenter ?? ""}
          onChange={e => update({ headerCenter: e.target.value || undefined })}
        />
        <input
          aria-label={t.officeHeaderRight}
          placeholder={t.officeHeaderRight}
          maxLength={160}
          className={fieldStyle + " w-24 flex-1"}
          value={page.headerRight ?? ""}
          onChange={e => update({ headerRight: e.target.value || undefined })}
        />
      </ToolRow>
      <ToolRow>
        <input
          aria-label={t.officeFooter}
          placeholder={t.officeFooter}
          maxLength={160}
          className={fieldStyle + " w-28 flex-1"}
          value={page.footer}
          onChange={e => update({ footer: e.target.value })}
        />
        <input
          aria-label={t.officeFooterCenter}
          placeholder={t.officeFooterCenter}
          maxLength={160}
          className={fieldStyle + " w-24 flex-1"}
          value={page.footerCenter ?? ""}
          onChange={e => update({ footerCenter: e.target.value || undefined })}
        />
        <input
          aria-label={t.officeFooterRight}
          placeholder={t.officeFooterRight}
          maxLength={160}
          className={fieldStyle + " w-24 flex-1"}
          value={page.footerRight ?? ""}
          onChange={e => update({ footerRight: e.target.value || undefined })}
        />
      </ToolRow>
    </>
  );
}
