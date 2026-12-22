"use client";

import { AlignCenter, AlignLeft, AlignRight, Bold, Eraser, FoldVertical, Italic, PanelTop, WrapText, ArrowDownToLine } from "lucide-react";
import { translations, type Locale } from "@/lib/i18n/translations";
import { Tool, ToolRow, fieldStyle } from "./ArtifactControls";
import { changeRange, type CellStyle } from "../sheet-tools";
import type { SpreadsheetSheetData as Sheet } from "../structured-types";
import type { sheetRange } from "../sheet-range";

interface Props {
  sheet: Sheet;
  locale: Locale;
  address: string;
  range: ReturnType<typeof sheetRange>;
  onSheet: (sheet: Sheet) => void;
  onFit: () => void;
}

export function ArtifactSheetRibbon({ sheet, locale, address, range, onSheet, onFit }: Props) {
  const t = translations[locale];
  const style = sheet.styles?.[address] ?? {};
  const apply = (change: Partial<CellStyle> | "clear" | "fill") =>
    onSheet(changeRange(sheet,range.indices,range.left,range.right,change));
  return <ToolRow>
    <select aria-label={t.officeFormat} value={style.format ?? "general"} className={fieldStyle}
      onChange={e => apply({ format: e.target.value as CellStyle["format"] })}>
      <option value="general">{t.officeGeneral}</option>
      <option value="number">{t.officeNumber}</option>
      <option value="percent">%</option><option value="currency">USD</option>
      <option value="date">{t.studioDay}</option>
    </select>
    <Tool title={t.studioBold} aria-pressed={!!style.bold} onClick={() => apply({bold: !style.bold})}><Bold/></Tool>
    <Tool title={t.studioItalic} aria-pressed={!!style.italic} onClick={() => apply({italic: !style.italic})}><Italic/></Tool>
    <label className="flex items-center gap-1 px-1 text-[11px]">{t.officeTextColor}
      <input type="color" className="size-5 cursor-pointer" value={style.color || "#1e293b"} onChange={e => apply({color: e.target.value})}/>
    </label>
    <label className="flex items-center gap-1 px-1 text-[11px]">{t.officeFill}
      <input type="color" className="size-5 cursor-pointer" value={style.fill || "#dbeafe"} onChange={e => apply({fill: e.target.value})}/>
    </label>
    {([["left",AlignLeft,t.officeLeft],["center",AlignCenter,t.officeCenter],["right",AlignRight,t.officeRight]] as const)
      .map(([align,Icon,label]) => <Tool key={align} title={label} aria-pressed={style.align===align} onClick={() => apply({align})}><Icon/></Tool>)}
    <Tool title={t.studioWrap} aria-pressed={!!style.wrap} onClick={() => apply({wrap: !style.wrap})}><WrapText/></Tool>
    <Tool title={t.officeClear} onClick={() => apply("clear")}><Eraser/></Tool>
    <Tool title={t.officeFreeze} aria-pressed={!!sheet.freeze} onClick={() => onSheet({...sheet,freeze: !sheet.freeze})}><PanelTop/></Tool>
    <Tool title={t.officeFit} onClick={onFit}><FoldVertical className="rotate-90"/></Tool>
    <Tool title={t.officeFillDown} disabled={range.indices.size < 2} onClick={() => apply("fill")}><ArrowDownToLine/>{t.officeFillDown}</Tool>
  </ToolRow>;
}
