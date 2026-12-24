"use client";

import type { Editor } from "@tiptap/core";
import { translations, type Locale } from "@/lib/i18n/translations";
import { Tool, ToolRow, fieldStyle } from "./ArtifactControls";

export function WordTableBar({ editor, locale }: { editor: Editor; locale: Locale }) {
  const t = translations[locale];
  const focus = () => editor.chain().focus();

  return (
    <ToolRow>
      <label className="flex items-center gap-1">
        {t.officeCellShade}
        <input
          type="color"
          className="size-5 cursor-pointer"
          aria-label={t.officeCellShade}
          value={editor.getAttributes("tableCell").shade || editor.getAttributes("tableHeader").shade || "#e7effb"}
          onChange={e => focus().setCellAttribute("shade", e.target.value).run()}
        />
      </label>
      <Tool title={t.officeNoFill} onClick={() => focus().setCellAttribute("shade", null).run()}>
        {t.officeNoFill}
      </Tool>
      <select
        aria-label={t.officeCellValign}
        className={fieldStyle}
        value={editor.getAttributes("tableCell").valign || editor.getAttributes("tableHeader").valign || "top"}
        onChange={e => focus().setCellAttribute("valign", e.target.value).run()}
      >
        <option value="top">{t.officeAlignTop}</option>
        <option value="middle">{t.officeAlignMiddle}</option>
        <option value="bottom">{t.officeAlignBottom}</option>
      </select>
      <select
        aria-label={t.officeTableBorder}
        className={fieldStyle}
        value={editor.getAttributes("table").borderStyle || "default"}
        onChange={e => focus().updateAttributes("table", { borderStyle: e.target.value }).run()}
      >
        <option value="default">{t.officeBorderGrid}</option>
        <option value="minimal">{t.officeBorderMinimal}</option>
        <option value="none">{t.officeNone}</option>
      </select>
      <Tool title={t.studioAddRow} onClick={() => focus().addRowAfter().run()}>
        + {t.studioRow}
      </Tool>
      <Tool title={t.officeAddColumn} onClick={() => focus().addColumnAfter().run()}>
        + {t.studioCol}
      </Tool>
      <Tool title={t.studioRemoveRow} onClick={() => focus().deleteRow().run()}>
        − {t.studioRow}
      </Tool>
      <Tool title={t.officeDeleteColumn} onClick={() => focus().deleteColumn().run()}>
        − {t.studioCol}
      </Tool>
      <Tool title={t.officeMerge} disabled={!editor.can().mergeCells()} onClick={() => focus().mergeCells().run()}>
        {t.officeMerge}
      </Tool>
      <Tool title={t.officeSplit} disabled={!editor.can().splitCell()} onClick={() => focus().splitCell().run()}>
        {t.officeSplit}
      </Tool>
      <Tool title={t.officeHeaderRow} aria-pressed={editor.isActive("tableHeader")} onClick={() => focus().toggleHeaderRow().run()}>
        {t.officeHeaderRow}
      </Tool>
      <Tool title={t.officeDeleteTable} onClick={() => focus().deleteTable().run()}>
        {t.officeDeleteTable}
      </Tool>
    </ToolRow>
  );
}
