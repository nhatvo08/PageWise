"use client";

import { useState } from "react";
import { Grid2X2, ArrowRightToLine, Underline, AlignCenter, AlignLeft, AlignRight, Bold, Eraser, FoldVertical, Italic, PanelTop, WrapText, ArrowDownToLine } from "lucide-react";
import { translations, type Locale } from "@/lib/i18n/translations";
import { Tool, ToolRow, fieldStyle } from "./ArtifactControls";
import { wordFonts } from "../word-source";
import { fillRight, changeRange, type CellStyle } from "../sheet-tools";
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
  const [rules,setRules]=useState(false);
  const [op,setOp]=useState<"gt"|"lt"|"eq">("gt");
  const [threshold,setThreshold]=useState("0");
  const [fill,setFill]=useState("#bbf7d0");
  return <><ToolRow>
    <select aria-label={t.officeFormat} value={style.format ?? "general"} className={fieldStyle}
      onChange={e => apply({ format: e.target.value as CellStyle["format"] })}>
      <option value="general">{t.officeGeneral}</option>
      <option value="number">{t.officeNumber}</option>
      <option value="percent">%</option><option value="currency">USD</option>
      <option value="vnd">VND</option>
      <option value="date">{t.studioDay}</option>
    </select>
    <select className={fieldStyle+" max-w-24"} aria-label={t.officeFont} value={style.font ?? ""}
      onChange={e=>apply({font:(e.target.value || undefined) as CellStyle["font"]})}>
      <option value="">{t.officeFont}</option>{wordFonts.map(font=><option key={font}>{font}</option>)}
    </select>
    <select className={fieldStyle+" max-w-24"} aria-label={t.officeVertical} value={style.vertical ?? ""}
      onChange={e=>apply({vertical:(e.target.value || undefined) as CellStyle["vertical"]})}>
      <option value="">{t.officeVertical}</option><option value="top">{t.officeAlignTop}</option>
      <option value="middle">{t.officeAlignMiddle}</option><option value="bottom">{t.officeAlignBottom}</option>
    </select>
    <select className={fieldStyle+" max-w-20"} aria-label={t.officeDigits} value={style.digits ?? ""}
      onChange={e=>apply({digits:e.target.value===""?undefined:+e.target.value,
        format:!style.format || style.format==="general" || style.format==="date" ? "number":style.format})}>
      <option value="">{t.officeDigits}</option>{[0,1,2,3,4,5,6].map(n=><option key={n} value={n}>{(1).toFixed(n)}</option>)}
    </select>
    <select className={fieldStyle} aria-label={t.officeSize} value={style.size ?? ""}
      onChange={e=>apply({size:+e.target.value || undefined})}>
      <option value="">pt</option>
      {[8,9,10,11,12,14,16,18,20,24,28,36,48].map(n=><option key={n}>{n}</option>)}
    </select>
    <Tool title={t.officeUnderline} aria-pressed={!!style.underline} onClick={()=>apply({underline:!style.underline})}><Underline/></Tool>
    <Tool title={t.officeBorders} aria-pressed={!!style.border} onClick={()=>apply({border:!style.border})}><Grid2X2/></Tool>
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
    <Tool title={t.officeFillRight} disabled={range.left===range.right}
      onClick={()=>onSheet(fillRight(sheet,range.indices,range.left,range.right))}><ArrowRightToLine/></Tool>
    <Tool title={t.officeConditional} aria-pressed={rules} onClick={()=>{
      if (style.rule) { setOp(style.rule.op); setThreshold(String(style.rule.threshold)); setFill(style.rule.fill); }
      setRules(!rules);
    }}>{t.officeConditional}</Tool>
  </ToolRow>
  {rules && <ToolRow>
    <select aria-label={t.officeCondition} className={fieldStyle} value={op} onChange={e=>setOp(e.target.value as typeof op)}>
      <option value="gt">&gt;</option><option value="lt">&lt;</option><option value="eq">=</option>
    </select>
    <input className={fieldStyle+" w-24"} aria-label={t.officeThreshold} type="number" step="any" value={threshold} onChange={e=>setThreshold(e.target.value)}/>
    <input aria-label={t.officeFill} className="size-6" type="color" value={fill} onChange={e=>setFill(e.target.value)}/>
    <Tool title={t.officeApply} disabled={!threshold || !Number.isFinite(+threshold)}
      onClick={()=>apply({rule:{op,threshold:+threshold,fill}})}>{t.officeApply}</Tool>
    <Tool title={t.officeClearRule} onClick={()=>apply({rule:undefined})}>{t.officeClearRule}</Tool>
  </ToolRow>}</>;
}
