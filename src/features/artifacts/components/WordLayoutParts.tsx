"use client";

import type { Editor } from "@tiptap/core";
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

export function WordPageSetupRow({
  locale,
  page,
  update,
}: {
  locale: Locale;
  page: PageSetup;
  update: (value: Partial<PageSetup>) => void;
}) {
  const t = translations[locale];
  const margins = resolvedMargins(page);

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
  );
}

export function WordParagraphRow({
  editor,
  locale,
  onInsertPageBreak,
}: {
  editor: Editor;
  locale: Locale;
  onInsertPageBreak: (editor: Editor) => boolean;
}) {
  const t = translations[locale];
  const active = editor.getAttributes(editor.isActive("heading") ? "heading" : "paragraph");

  function apply(attrs: Record<string, number | null>) {
    editor.chain().focus().updateAttributes("paragraph", attrs).updateAttributes("heading", attrs).run();
  }

  return (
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
      <Tool title={t.officeBreak} disabled={editor.isActive("table")} onClick={() => onInsertPageBreak(editor)}>
        <SeparatorHorizontal />
        {t.officeBreak}
      </Tool>
    </ToolRow>
  );
}

export function WordHeaderFooterRows({
  locale,
  page,
  update,
}: {
  locale: Locale;
  page: PageSetup;
  update: (value: Partial<PageSetup>) => void;
}) {
  const t = translations[locale];
  return (
    <>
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
