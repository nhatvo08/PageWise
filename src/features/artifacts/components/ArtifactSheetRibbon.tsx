"use client";

import { useState, type ReactNode } from "react";
import {
  AlignCenter, AlignLeft, AlignRight, ArrowDownToLine, ArrowRightToLine, ArrowUpDown,
  BarChart3, Bold, Combine, Copy, Download, Eraser, Eye, Filter, FoldVertical, Grid2X2,
  Italic, ListChecks, PanelTop, Plus, Redo2, Search, Underline, Undo2, WrapText,
} from "lucide-react";
import { translations, type Locale } from "@/lib/i18n/translations";
import { wordFonts } from "../word-source";
import { changeRange, fillRight, type CellStyle } from "../sheet-tools";
import type { SpreadsheetSheetData as Sheet } from "../structured-types";
import type { sheetRange } from "../sheet-range";
import { Tool, fieldStyle } from "./ArtifactControls";
import { OfficeRibbon, OfficeRibbonGroup } from "./office-ui/OfficeShell";

interface Props {
  sheet: Sheet;
  locale: Locale;
  address: string;
  range: ReturnType<typeof sheetRange>;
  canUndo: boolean;
  canRedo: boolean;
  showFormulas: boolean;
  showGridlines: boolean;
  busyExport: boolean;
  isMerged: boolean;
  query: string;
  visualTools?: ReactNode;
  onQueryChange: (q: string) => void;
  onUndo: () => void;
  onRedo: () => void;
  onOpenFind: () => void;
  onOpenValidation: () => void;
  onToggleMerge: () => void;
  onToggleShowFormulas: () => void;
  onToggleGridlines: () => void;
  onInsertFunction: (fn: string) => void;
  onFreezeMode: (mode: "none" | "top-row" | "first-col" | "selected") => void;
  onSortCol: (dir: "asc" | "desc") => void;
  onAddRow: () => void;
  onAddCol: () => void;
  onRestructure: (axis: "row" | "col", delta: 1 | -1) => void;
  onCopy: () => void;
  onExport: (format: "xlsx" | "csv") => void;
  onSheet: (sheet: Sheet) => void;
  onFit: () => void;
}

export function ArtifactSheetRibbon({
  sheet, locale, address, range, canUndo, canRedo, showFormulas, showGridlines,
  busyExport, isMerged, query, visualTools, onQueryChange, onUndo, onRedo,
  onOpenFind, onOpenValidation, onToggleMerge, onToggleShowFormulas, onToggleGridlines,
  onInsertFunction, onFreezeMode, onSortCol, onAddRow, onAddCol, onRestructure,
  onCopy, onExport, onSheet, onFit,
}: Props) {
  const t = translations[locale];
  const vi = locale === "vi";
  const [tab, setTab] = useState("home");
  const [collapsed, setCollapsed] = useState(false);
  const [rules, setRules] = useState(false);
  const [op, setOp] = useState<"gt" | "lt" | "eq">("gt");
  const [threshold, setThreshold] = useState("0");
  const [fill, setFill] = useState("#bbf7d0");

  const style = sheet.styles?.[address] ?? {};
  const apply = (change: Partial<CellStyle> | "clear" | "fill") =>
    onSheet(changeRange(sheet, range.indices, range.left, range.right, change));

  const tabs = [
    { id: "home", label: vi ? "Trang chủ" : "Home" },
    { id: "insert", label: vi ? "Chèn" : "Insert" },
    { id: "formulas", label: vi ? "Công thức" : "Formulas" },
    { id: "data", label: vi ? "Dữ liệu" : "Data" },
    { id: "view", label: vi ? "Xem" : "View" },
  ];

  return (
    <OfficeRibbon
      brand="excel"
      tabs={tabs}
      activeTab={tab}
      onTabChange={setTab}
      collapsed={collapsed}
      onToggleCollapse={() => setCollapsed(c => !c)}
      quickAccess={
        <>
          <Tool title={vi ? "Hoàn tác (Ctrl+Z)" : "Undo (Ctrl+Z)"} disabled={!canUndo} onClick={onUndo}>
            <Undo2 />
          </Tool>
          <Tool title={vi ? "Làm lại (Ctrl+Y)" : "Redo (Ctrl+Y)"} disabled={!canRedo} onClick={onRedo}>
            <Redo2 />
          </Tool>
          <Tool title={vi ? "Tìm & Thay thế (Ctrl+H)" : "Find & Replace (Ctrl+H)"} onClick={onOpenFind}>
            <Search />
          </Tool>
        </>
      }
      rightSlot={
        <>
          <Tool title="Export .xlsx" disabled={busyExport} onClick={() => onExport("xlsx")}>
            <Download />.xlsx
          </Tool>
          <Tool title="Export .csv" disabled={busyExport} onClick={() => onExport("csv")}>
            .csv
          </Tool>
        </>
      }
    >
      {tab === "home" && (
        <>
          <OfficeRibbonGroup label={vi ? "Bảng tạm" : "Clipboard"}>
            <Tool title={t.studioCopyRange} onClick={onCopy}><Copy /></Tool>
            <Tool title={t.officeClear} onClick={() => apply("clear")}><Eraser /></Tool>
          </OfficeRibbonGroup>

          <OfficeRibbonGroup label={vi ? "Phông chữ" : "Font"}>
            <select
              className={fieldStyle + " max-w-24"}
              aria-label={t.officeFont}
              value={style.font ?? ""}
              onChange={e => apply({ font: (e.target.value || undefined) as CellStyle["font"] })}
            >
              <option value="">{t.officeFont}</option>
              {wordFonts.map(f => <option key={f}>{f}</option>)}
            </select>
            <select
              className={fieldStyle}
              aria-label={t.officeSize}
              value={style.size ?? ""}
              onChange={e => apply({ size: +e.target.value || undefined })}
            >
              <option value="">pt</option>
              {[8, 9, 10, 11, 12, 14, 16, 18, 20, 24, 28, 36].map(n => <option key={n}>{n}</option>)}
            </select>
            <Tool title={t.studioBold} aria-pressed={!!style.bold} onClick={() => apply({ bold: !style.bold })}><Bold /></Tool>
            <Tool title={t.studioItalic} aria-pressed={!!style.italic} onClick={() => apply({ italic: !style.italic })}><Italic /></Tool>
            <Tool title={t.officeUnderline} aria-pressed={!!style.underline} onClick={() => apply({ underline: !style.underline })}><Underline /></Tool>
            <select
              className={fieldStyle + " max-w-24"}
              aria-label={t.officeBorders}
              value={style.borderStyle ?? (style.border ? "all" : "")}
              onChange={e => {
                const v = e.target.value as CellStyle["borderStyle"] | "";
                apply({ border: v === "all", borderStyle: v || undefined });
              }}
            >
              <option value="">{vi ? "Không viền" : "No Border"}</option>
              <option value="all">{vi ? "Tất cả viền" : "All Borders"}</option>
              <option value="bottom">{vi ? "Viền dưới" : "Bottom"}</option>
              <option value="thick-bottom">{vi ? "Viền dưới đậm" : "Thick Bottom"}</option>
              <option value="top-bottom">{vi ? "Trên & dưới" : "Top & Bottom"}</option>
            </select>
            <label className="flex items-center gap-0.5 px-0.5 text-[11px]" title={t.officeTextColor}>
              A<input type="color" className="size-4 cursor-pointer" value={style.color || "#1e293b"} onChange={e => apply({ color: e.target.value })} />
            </label>
            <label className="flex items-center gap-0.5 px-0.5 text-[11px]" title={t.officeFill}>
              <Grid2X2 className="size-3" />
              <input type="color" className="size-4 cursor-pointer" value={style.fill || "#dbeafe"} onChange={e => apply({ fill: e.target.value })} />
            </label>
          </OfficeRibbonGroup>

          <OfficeRibbonGroup label={vi ? "Căn chỉnh" : "Alignment"}>
            {([["left", AlignLeft, t.officeLeft], ["center", AlignCenter, t.officeCenter], ["right", AlignRight, t.officeRight]] as const).map(
              ([align, Icon, label]) => (
                <Tool key={align} title={label} aria-pressed={style.align === align} onClick={() => apply({ align })}><Icon /></Tool>
              )
            )}
            <Tool title={t.studioWrap} aria-pressed={!!style.wrap} onClick={() => apply({ wrap: !style.wrap })}><WrapText /></Tool>
            <Tool title={vi ? "Gộp & Căn giữa" : "Merge & Center"} aria-pressed={isMerged} onClick={onToggleMerge}>
              <Combine />{vi ? "Gộp ô" : "Merge"}
            </Tool>
          </OfficeRibbonGroup>

          <OfficeRibbonGroup label={vi ? "Định dạng số" : "Number"}>
            <select
              aria-label={t.officeFormat}
              value={style.format ?? "general"}
              className={fieldStyle}
              onChange={e => apply({ format: e.target.value as CellStyle["format"] })}
            >
              <option value="general">{t.officeGeneral}</option>
              <option value="number">{t.officeNumber}</option>
              <option value="percent">%</option>
              <option value="currency">USD</option>
              <option value="vnd">VND</option>
              <option value="date">{t.studioDay}</option>
            </select>
            <select
              className={fieldStyle + " max-w-16"}
              aria-label={t.officeDigits}
              value={style.digits ?? ""}
              onChange={e =>
                apply({
                  digits: e.target.value === "" ? undefined : +e.target.value,
                  format: !style.format || style.format === "general" || style.format === "date" ? "number" : style.format,
                })
              }
            >
              <option value="">.00</option>
              {[0, 1, 2, 3, 4].map(n => <option key={n} value={n}>{(1).toFixed(n)}</option>)}
            </select>
          </OfficeRibbonGroup>

          <OfficeRibbonGroup label={vi ? "Định dạng ĐK & Điền" : "Styles & Fill"}>
            <Tool
              title={t.officeConditional}
              aria-pressed={rules}
              onClick={() => {
                if (style.rule) {
                  setOp(style.rule.op);
                  setThreshold(String(style.rule.threshold));
                  setFill(style.rule.fill);
                }
                setRules(!rules);
              }}
            >
              {t.officeConditional}
            </Tool>
            <Tool
              title={vi ? "Thanh dữ liệu (Data Bar)" : "Toggle Data Bar"}
              aria-pressed={!!style.dataBar}
              onClick={() => apply({ dataBar: style.dataBar ? undefined : "#217346" })}
            >
              <BarChart3 />
            </Tool>
            <Tool title={t.officeFillDown} disabled={range.indices.size < 2} onClick={() => apply("fill")}>
              <ArrowDownToLine />
            </Tool>
            <Tool title={t.officeFillRight} disabled={range.left === range.right} onClick={() => onSheet(fillRight(sheet, range.indices, range.left, range.right))}>
              <ArrowRightToLine />
            </Tool>
            <Tool title={t.officeFit} onClick={onFit}><FoldVertical className="rotate-90" /></Tool>
          </OfficeRibbonGroup>

          {rules && (
            <OfficeRibbonGroup label={vi ? "Quy tắc ô" : "Rule"}>
              <select aria-label={t.officeCondition} className={fieldStyle} value={op} onChange={e => setOp(e.target.value as typeof op)}>
                <option value="gt">&gt;</option><option value="lt">&lt;</option><option value="eq">=</option>
              </select>
              <input className={fieldStyle + " w-20"} aria-label={t.officeThreshold} type="number" step="any" value={threshold} onChange={e => setThreshold(e.target.value)} />
              <input aria-label={t.officeFill} className="size-6 cursor-pointer" type="color" value={fill} onChange={e => setFill(e.target.value)} />
              <Tool title={t.officeApply} disabled={!threshold || !Number.isFinite(+threshold)} onClick={() => apply({ rule: { op, threshold: +threshold, fill } })}>
                {t.officeApply}
              </Tool>
              <Tool title={t.officeClearRule} onClick={() => apply({ rule: undefined })}>{t.officeClearRule}</Tool>
            </OfficeRibbonGroup>
          )}
        </>
      )}

      {tab === "insert" && (
        <>
          <OfficeRibbonGroup label={vi ? "Hàng & Cột" : "Rows & Columns"}>
            <Tool title={t.studioAddRow} onClick={onAddRow}><Plus />{t.studioRow}</Tool>
            <Tool title={t.studioCol} onClick={onAddCol}><Plus />{t.studioCol}</Tool>
            <Tool title={t.officeInsertAbove} onClick={() => onRestructure("row", 1)}>{t.officeInsertAbove}</Tool>
            <Tool title={t.officeInsertLeft} onClick={() => onRestructure("col", 1)}>{t.officeInsertLeft}</Tool>
          </OfficeRibbonGroup>
          <OfficeRibbonGroup label={vi ? "Biểu đồ" : "Charts"}>
            {visualTools}
          </OfficeRibbonGroup>
        </>
      )}

      {tab === "formulas" && (
        <>
          <OfficeRibbonGroup label={vi ? "Thư viện hàm" : "Function Library"}>
            {["SUM", "AVERAGE", "COUNT", "MIN", "MAX", "IF", "SUMIFS", "COUNTIFS", "XLOOKUP", "INDEX", "PMT"].map(fn => (
              <Tool key={fn} title={`Insert =${fn}(...)`} onClick={() => onInsertFunction(fn)}>
                <span className="font-mono text-[11px]">{fn}</span>
              </Tool>
            ))}
          </OfficeRibbonGroup>
          <OfficeRibbonGroup label={vi ? "Kiểm tra" : "Audit"}>
            <Tool title={vi ? "Hiện công thức (Ctrl+`)" : "Show Formulas (Ctrl+`)"} aria-pressed={showFormulas} onClick={onToggleShowFormulas}>
              <Eye />{vi ? "Hiện công thức" : "Show Formulas"}
            </Tool>
          </OfficeRibbonGroup>
        </>
      )}

      {tab === "data" && (
        <>
          <OfficeRibbonGroup label={vi ? "Sắp xếp & Lọc" : "Sort & Filter"}>
            <Tool title={vi ? "Sắp xếp A → Z" : "Sort A → Z"} onClick={() => onSortCol("asc")}>
              <ArrowUpDown />A→Z
            </Tool>
            <Tool title={vi ? "Sắp xếp Z → A" : "Sort Z → A"} onClick={() => onSortCol("desc")}>
              <ArrowUpDown />Z→A
            </Tool>
            <div className="flex items-center gap-1">
              <Filter className="size-3.5 text-[var(--text-muted)]" />
              <input
                type="search"
                className={fieldStyle + " w-40"}
                placeholder={t.studioFilter}
                value={query}
                onChange={e => onQueryChange(e.target.value)}
              />
            </div>
          </OfficeRibbonGroup>
          <OfficeRibbonGroup label={vi ? "Công cụ dữ liệu" : "Data Tools"}>
            <Tool title={vi ? "Xác thực Dropdown" : "Data Validation"} onClick={onOpenValidation}>
              <ListChecks />{vi ? "Danh sách chọn" : "Dropdown"}
            </Tool>
            <Tool title={t.officeDeleteColumn} onClick={() => onRestructure("col", -1)}>
              {t.officeDeleteColumn}
            </Tool>
          </OfficeRibbonGroup>
        </>
      )}

      {tab === "view" && (
        <>
          <OfficeRibbonGroup label={vi ? "Cố định khung" : "Freeze Panes"}>
            <Tool title={vi ? "Cố định hàng đầu" : "Freeze Top Row"} aria-pressed={(sheet.freezeRow ?? (sheet.freeze ? 1 : 0)) === 1 && !sheet.freezeCol} onClick={() => onFreezeMode("top-row")}>
              <PanelTop />{vi ? "Hàng đầu" : "Top Row"}
            </Tool>
            <Tool title={vi ? "Cố định cột đầu" : "Freeze First Column"} aria-pressed={(sheet.freezeCol ?? 0) === 1} onClick={() => onFreezeMode("first-col")}>
              {vi ? "Cột đầu" : "First Col"}
            </Tool>
            <Tool title={vi ? "Cố định tại ô đang chọn" : "Freeze at Selection"} onClick={() => onFreezeMode("selected")}>
              {vi ? "Tại ô chọn" : "At Selection"}
            </Tool>
            <Tool title={vi ? "Bỏ cố định" : "Unfreeze"} onClick={() => onFreezeMode("none")}>
              {vi ? "Bỏ cố định" : "Unfreeze"}
            </Tool>
          </OfficeRibbonGroup>
          <OfficeRibbonGroup label={vi ? "Hiển thị" : "Show"}>
            <Tool title={vi ? "Đường lưới" : "Gridlines"} aria-pressed={showGridlines} onClick={onToggleGridlines}>
              <Grid2X2 />{vi ? "Đường lưới" : "Gridlines"}
            </Tool>
          </OfficeRibbonGroup>
        </>
      )}
    </OfficeRibbon>
  );
}
