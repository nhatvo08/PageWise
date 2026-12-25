"use client";

import { Combine, Copy, Eraser, Plus, Trash2 } from "lucide-react";
import { translations, type Locale } from "@/lib/i18n/translations";
import { exportArtifactBinaryApi } from "../api";
import { colIndexToLetter } from "../formula";
import type { SpreadsheetSheetData } from "../structured-types";
import { spreadsheetValue, type SheetPoint } from "../sheet-range";
import { changeSheetName, validSheetName } from "../sheet-tools";
import { Tool, fieldStyle } from "./ArtifactControls";
import { OfficeStatusBar } from "./office-ui/OfficeShell";
import { OfficeContextMenu, type OfficeContextMenuItem } from "./office-ui/OfficeContextMenu";
import { SheetFindModal, SheetValidationModal } from "./SheetFindModal";

export async function exportSpreadsheetFile(
  format: "xlsx" | "csv",
  title: string,
  sheets: SpreadsheetSheetData[],
  active: number,
) {
  const blob = await exportArtifactBinaryApi({
    format,
    title,
    content: JSON.stringify({ sheets: format === "csv" ? [sheets[active]] : sheets }),
  });
  const a = document.createElement("a");
  a.href = URL.createObjectURL(blob);
  a.download = (title.replace(/\.[^.]+$/, "") || "spreadsheet") + "." + format;
  a.click();
  setTimeout(() => URL.revokeObjectURL(a.href), 1000);
}

export interface SheetRangeStats {
  count: number;
  sum: number;
  avg: number;
  min: number;
  max: number;
}

export function SheetBottomBar({
  locale,
  excel,
  sheets,
  active,
  sheet,
  width,
  renaming,
  lastPage,
  offset,
  pageLimit,
  orderLength,
  rangeStats,
  multiple,
  raw,
  evaluated,
  zoom,
  onSetRenaming,
  onCommit,
  onChangeSheet,
  onAddSheet,
  onSetPage,
  onZoomChange,
}: {
  locale: Locale;
  excel: boolean;
  sheets: SpreadsheetSheetData[];
  active: number;
  sheet: SpreadsheetSheetData;
  width: number;
  renaming: string | null;
  lastPage: number;
  offset: number;
  pageLimit: number;
  orderLength: number;
  rangeStats: SheetRangeStats | null;
  multiple: boolean;
  raw: string;
  evaluated: string;
  zoom: number;
  onSetRenaming: (val: string | null) => void;
  onCommit: (next: SpreadsheetSheetData[]) => void;
  onChangeSheet: (index: number) => void;
  onAddSheet: (duplicate: boolean) => void;
  onSetPage: (page: number) => void;
  onZoomChange: (zoom: number) => void;
}) {
  const t = translations[locale];
  const vi = locale === "vi";

  return (
    <>
      <div className="flex shrink-0 items-center gap-1 border-t border-[var(--border-subtle)] bg-[var(--bg-secondary)] px-2 py-1 text-xs">
        {excel && (
          <>
            {renaming !== null ? (
              <>
                <input
                  autoFocus
                  aria-label={t.officeRename}
                  className={fieldStyle + " max-w-32"}
                  value={renaming}
                  onChange={e => onSetRenaming(e.target.value)}
                  onKeyDown={e => {
                    if (e.key === "Escape") { e.stopPropagation(); onSetRenaming(null); }
                    if (e.key === "Enter" && validSheetName(renaming, sheets, active)) {
                      onCommit(changeSheetName(sheets, active, renaming.trim()));
                      onSetRenaming(null);
                    }
                  }}
                />
                <Tool
                  title={t.officeApply}
                  disabled={!validSheetName(renaming, sheets, active)}
                  onClick={() => {
                    onCommit(changeSheetName(sheets, active, renaming.trim()));
                    onSetRenaming(null);
                  }}
                >
                  {t.officeApply}
                </Tool>
                <Tool title={t.studioClose} onClick={() => onSetRenaming(null)}>×</Tool>
              </>
            ) : (
              <div className="flex max-w-[65%] overflow-auto">
                {sheets.map((s, i) => (
                  <button
                    key={i}
                    type="button"
                    aria-pressed={active === i}
                    className="shrink-0 cursor-pointer border-b-2 border-transparent px-3 py-1 text-xs aria-pressed:border-[#217346] aria-pressed:bg-[var(--bg-primary)] aria-pressed:font-semibold aria-pressed:text-[#217346]"
                    onClick={() => onChangeSheet(i)}
                    onDoubleClick={() => onSetRenaming(s.name)}
                  >
                    {s.name}
                  </button>
                ))}
              </div>
            )}
            <Tool title={t.studioAddSheet} disabled={sheets.length >= 20} onClick={() => onAddSheet(false)}><Plus /></Tool>
            <Tool title={t.studioDuplicate} disabled={sheets.length >= 20} onClick={() => onAddSheet(true)}><Copy /></Tool>
            <Tool
              title={t.studioRemoveSheet}
              disabled={sheets.length < 2}
              onClick={() => {
                onCommit(changeSheetName(sheets, active));
                onChangeSheet(Math.max(0, active - 1));
              }}
            >
              <Trash2 />
            </Tool>
          </>
        )}
        {lastPage > 0 && (
          <select className={fieldStyle + " ml-auto"} value={offset / pageLimit} onChange={e => onSetPage(Number(e.target.value))}>
            {Array.from({ length: lastPage + 1 }, (_, i) => (
              <option key={i} value={i}>{i * pageLimit + 1}–{Math.min(orderLength, (i + 1) * pageLimit)}</option>
            ))}
          </select>
        )}
      </div>

      <OfficeStatusBar
        brand="excel"
        left={
          <span className="font-medium text-[var(--text-secondary)]">
            {vi ? "Sẵn sàng" : "Ready"} · {sheet.rows.length} × {width}
          </span>
        }
        right={
          rangeStats && multiple ? (
            <div className="flex items-center gap-3 font-mono text-[11px]">
              <span>SUM: <strong>{rangeStats.sum.toLocaleString(locale)}</strong></span>
              <span>AVG: <strong>{rangeStats.avg.toLocaleString(locale, { maximumFractionDigits: 2 })}</strong></span>
              <span>COUNT: <strong>{rangeStats.count}</strong></span>
              <span>MIN: {rangeStats.min.toLocaleString(locale)}</span>
              <span>MAX: {rangeStats.max.toLocaleString(locale)}</span>
            </div>
          ) : raw.startsWith("=") ? (
            <span className="font-mono text-[11px]">= {evaluated}</span>
          ) : null
        }
        zoom={zoom}
        minZoom={60}
        maxZoom={150}
        onZoomChange={onZoomChange}
      />
    </>
  );
}

export function SheetOverlays({
  locale,
  sheet,
  point,
  rangeIndices,
  rangeLeft,
  rangeRight,
  isRangeMerged,
  ctxMenu,
  findOpen,
  valOpen,
  onCloseCtx,
  onCloseFind,
  onCloseVal,
  onCopy,
  onClearFormatting,
  onRestructure,
  onToggleMerge,
  onUpdateRows,
  onPatchSheet,
}: {
  locale: Locale;
  sheet: SpreadsheetSheetData;
  point: SheetPoint;
  rangeIndices: Set<number>;
  rangeLeft: number;
  rangeRight: number;
  isRangeMerged: boolean;
  ctxMenu: { open: boolean; x: number; y: number };
  findOpen: boolean;
  valOpen: boolean;
  onCloseCtx: () => void;
  onCloseFind: () => void;
  onCloseVal: () => void;
  onCopy: () => void;
  onClearFormatting: () => void;
  onRestructure: (axis: "row" | "col", at: number, delta: 1 | -1) => void;
  onToggleMerge: () => void;
  onUpdateRows: (rows: SpreadsheetSheetData["rows"]) => void;
  onPatchSheet: (next: SpreadsheetSheetData) => void;
}) {
  const t = translations[locale];
  const vi = locale === "vi";
  const addr = colIndexToLetter(point.col) + (point.row + 1);

  const contextItems: OfficeContextMenuItem[] = [
    { id: "copy", label: vi ? "Sao chép" : "Copy", shortcut: "Ctrl+C", icon: <Copy />, onSelect: onCopy },
    { id: "clear", label: vi ? "Xóa định dạng" : "Clear formatting", icon: <Eraser />, onSelect: onClearFormatting },
    { id: "d1", divider: true },
    { id: "ins-row", label: t.officeInsertAbove, icon: <Plus />, onSelect: () => onRestructure("row", point.row, 1) },
    { id: "del-row", label: t.studioRemoveRow, icon: <Trash2 />, danger: true, disabled: sheet.rows.length <= 1, onSelect: () => onRestructure("row", point.row, -1) },
    { id: "ins-col", label: t.officeInsertLeft, icon: <Plus />, onSelect: () => onRestructure("col", point.col, 1) },
    { id: "del-col", label: t.officeDeleteColumn, icon: <Trash2 />, danger: true, onSelect: () => onRestructure("col", point.col, -1) },
    { id: "d2", divider: true },
    { id: "merge", label: isRangeMerged ? (vi ? "Bỏ gộp ô" : "Unmerge cells") : (vi ? "Gộp & Căn giữa" : "Merge & Center"), icon: <Combine />, onSelect: onToggleMerge },
  ];

  return (
    <>
      <OfficeContextMenu open={ctxMenu.open} x={ctxMenu.x} y={ctxMenu.y} items={contextItems} onClose={onCloseCtx} />

      <SheetFindModal
        open={findOpen}
        locale={locale}
        onClose={onCloseFind}
        onReplaceAll={(find, replace, matchCase) => {
          let replaced = 0;
          const needle = matchCase ? find : find.toLowerCase();
          const nextRows = sheet.rows.map(r =>
            r.map(v => {
              const s = String(v ?? "");
              const hay = matchCase ? s : s.toLowerCase();
              if (!hay.includes(needle)) return v;
              replaced++;
              const re = new RegExp(find.replace(/[.*+?^${}()|[\]\\]/g, "\\$&"), matchCase ? "g" : "gi");
              return spreadsheetValue(s.replace(re, replace));
            })
          );
          if (replaced > 0) onUpdateRows(nextRows);
          return replaced;
        }}
      />

      <SheetValidationModal
        open={valOpen}
        locale={locale}
        initialValues={sheet.validations?.[addr]?.values}
        onClose={onCloseVal}
        onApply={values => {
          const nextVals = { ...sheet.validations };
          for (const r of rangeIndices) {
            for (let c = rangeLeft; c <= rangeRight; c++) {
              const key = colIndexToLetter(c) + (r + 1);
              if (values) nextVals[key] = { type: "list", values };
              else delete nextVals[key];
            }
          }
          onPatchSheet({ ...sheet, validations: Object.keys(nextVals).length ? nextVals : undefined });
        }}
      />
    </>
  );
}
