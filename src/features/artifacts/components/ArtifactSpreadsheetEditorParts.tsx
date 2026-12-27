"use client";

import type React from "react";
import { Trash2 } from "lucide-react";
import type { Locale, translations } from "@/lib/i18n/translations";
import { colIndexToLetter } from "../formula";
import { serializeSheetToCsv, type SpreadsheetSheetData } from "../structured-types";
import { pasteSheetCells, spreadsheetValue, type SheetPoint } from "../sheet-range";
import { buildMergeMaps } from "../sheet-merges";
import { editSheetStructure } from "../sheet-structure";
import { changeRange, fillRight, removeSheetRow } from "../sheet-tools";
import type { FormulaHighlight } from "./SheetFormulaBar";
import {
  SheetGridCell,
  SheetGridHeader,
  SheetRowHeader,
  handleSheetGridKeyDown,
} from "./SheetGridCell";
import { exportSpreadsheetFile } from "./SheetBottomBar";
import { Tool } from "./ArtifactControls";
import type { useOfficeHistory } from "./office-ui/useOfficeHistory";

type TranslationStrings = (typeof translations)[keyof typeof translations];

const FIRST_CELL: SheetPoint = { row: 0, col: 0 };

export function cellAddress(p: SheetPoint) {
  return colIndexToLetter(p.col) + (p.row + 1);
}

export function computeFreezePatch(
  mode: "none" | "top-row" | "first-col" | "selected",
  point: SheetPoint,
  sheet: SpreadsheetSheetData
): SpreadsheetSheetData {
  if (mode === "none") return { ...sheet, freeze: false, freezeRow: 0, freezeCol: 0 };
  if (mode === "top-row") return { ...sheet, freeze: true, freezeRow: 1, freezeCol: 0 };
  if (mode === "first-col") return { ...sheet, freeze: false, freezeRow: 0, freezeCol: 1 };
  return { ...sheet, freeze: point.row > 0, freezeRow: point.row, freezeCol: point.col };
}

export function useSpreadsheetActions(params: {
  title: string;
  kind: "xlsx" | "csv";
  delimiter: string;
  code: string;
  excel: boolean;
  sheets: SpreadsheetSheetData[];
  active: number;
  sheet: SpreadsheetSheetData;
  rows: SpreadsheetSheetData["rows"];
  point: SheetPoint;
  rangeValues: string[][];
  pageLimit: number;
  t: TranslationStrings;
  gridRef: React.RefObject<HTMLDivElement | null>;
  history: ReturnType<typeof useOfficeHistory<string>>;
  onChangeCode: (code: string) => void;
  setError: (msg: string) => void;
  setBusy: (b: boolean) => void;
  setQuery: (q: string) => void;
  setSort: (s: { col: number; dir: "asc" | "desc" } | null) => void;
  setPage: (p: number) => void;
  setSelected: (p: SheetPoint) => void;
  setEnd: (p: SheetPoint) => void;
  setRenaming: (v: string | null) => void;
  setIndex: (i: number) => void;
  resetVisuals: () => void;
}) {
  const {
    title, kind, delimiter, code, excel, sheets, active, sheet, rows, point,
    rangeValues, pageLimit, t, gridRef, history, onChangeCode, setError, setBusy,
    setQuery, setSort, setPage, setSelected, setEnd, setRenaming, setIndex, resetVisuals,
  } = params;

  function commit(next: SpreadsheetSheetData[], recordHistory = true) {
    setError("");
    const serialized = kind === "csv" ? serializeSheetToCsv(next[0].rows, delimiter) : JSON.stringify({ sheets: next }, null, 2);
    if (recordHistory && serialized !== code) history.push(code, serialized);
    onChangeCode(serialized);
  }

  function patch(next: SpreadsheetSheetData) {
    commit(sheets.map((s, i) => (i === active ? next : s)));
  }

  function restructure(axis: "row" | "col", at: number, delta: 1 | -1) {
    commit(editSheetStructure(sheets, active, axis, at, delta));
    setQuery(""); setSort(null); setPage(Math.floor(point.row / pageLimit));
    setSelected(point); setEnd(point);
  }

  function resizeCol(col: number, w: number) {
    patch({ ...sheet, widths: { ...sheet.widths, [col]: Math.min(600, Math.max(48, Math.round(w))) } });
  }

  function resizeRow(row: number, h: number) {
    patch({ ...sheet, rowHeights: { ...sheet.rowHeights, [row]: Math.min(300, Math.max(22, Math.round(h))) } });
  }

  function fitCol(i: number) {
    const max = rows.reduce((n, r) => Math.max(n, String(r[i] ?? "").length), 5);
    resizeCol(i, max * 8 + 28);
  }

  function update(next: SpreadsheetSheetData["rows"]) {
    while (excel && next.length > sheet.rows.length && !next[next.length - 1].length) next.pop();
    patch({ ...sheet, rows: next });
  }

  function writeCell(row: number, col: number, value: string) {
    const next = [...rows];
    const cells = [...(next[row] ?? [])];
    while (cells.length < col) cells.push("");
    cells[col] = kind === "xlsx" ? spreadsheetValue(value) : value;
    next[row] = cells;
    update(next);
  }

  function select(cell: SheetPoint, extend = false) {
    if (!extend) setSelected(cell);
    setEnd(cell);
    requestAnimationFrame(() => {
      const node = gridRef.current?.querySelector<HTMLInputElement>("input[data-cell]");
      node?.focus({ preventScroll: true });
      node?.select();
      gridRef.current?.querySelector(`[data-address="${cellAddress(cell)}"]`)?.scrollIntoView({ block: "nearest", inline: "nearest" });
    });
  }

  function changeSheet(i: number) {
    resetVisuals(); setRenaming(null); setIndex(i);
    setSelected(FIRST_CELL); setEnd(FIRST_CELL); setSort(null); setPage(0); setQuery("");
  }

  function addSheet(duplicate: boolean) {
    let n = sheets.length + 1;
    while (sheets.some(s => s.name.toLowerCase() === "sheet" + n)) n++;
    commit([...sheets, { ...(duplicate ? sheet : {}), name: "Sheet" + n, rows: duplicate ? sheet.rows : [["", "", ""], ["", "", ""]] }]);
    changeSheet(sheets.length);
  }

  function handleUndo() {
    const prev = history.undo();
    if (prev !== null) onChangeCode(prev);
  }

  function handleRedo() {
    const next = history.redo();
    if (next !== null) onChangeCode(next);
  }

  async function copy() {
    try { await navigator.clipboard.writeText(serializeSheetToCsv(rangeValues, "\t")); }
    catch { setError(t.studioCopyError); }
  }

  async function download(format: "xlsx" | "csv") {
    setBusy(true); setError("");
    try { await exportSpreadsheetFile(format, title.slice(0, 180), sheets, active); }
    catch { setError(t.studioDownloadError); }
    finally { setBusy(false); }
  }

  return {
    commit, patch, restructure, resizeCol, resizeRow, fitCol, update,
    writeCell, select, changeSheet, addSheet, handleUndo, handleRedo, copy, download,
  };
}

interface SheetGridViewportProps {
  gridRef: React.RefObject<HTMLDivElement | null>;
  dragRef: React.RefObject<SheetPoint | null>;
  fillDragRef: React.RefObject<SheetPoint | null>;
  zoom: number;
  excel: boolean;
  vi: boolean;
  locale: Locale;
  t: TranslationStrings;
  sheet: SpreadsheetSheetData;
  rows: SpreadsheetSheetData["rows"];
  width: number;
  order: number[];
  offset: number;
  pageLimit: number;
  point: SheetPoint;
  edge: SheetPoint;
  raw: string;
  multiple: boolean;
  rangeIndices: Set<number>;
  rangeLeft: number;
  rangeRight: number;
  rangeValues: string[][];
  bottomRow: number;
  freezeRowCount: number;
  freezeColCount: number;
  sort: { col: number; dir: "asc" | "desc" } | null;
  showFormulas: boolean;
  showGridlines: boolean;
  mergeMaps: ReturnType<typeof buildMergeMaps>;
  formulaRefs: FormulaHighlight[];
  colMax: Map<number, number>;
  visualObjects: Map<string, React.ReactNode>;
  colWidth: (i: number) => number;
  rowHeight: (r: number) => number;
  read: (r: number, c: number) => string;
  onSetCtxMenu: (menu: { open: boolean; x: number; y: number }) => void;
  onSetError: (msg: string) => void;
  onUpdate: (next: SpreadsheetSheetData["rows"]) => void;
  onPatch: (next: SpreadsheetSheetData) => void;
  onRestructure: (axis: "row" | "col", at: number, delta: 1 | -1) => void;
  onUndo: () => void;
  onRedo: () => void;
  onOpenFind: () => void;
  onToggleFormulas: () => void;
  onSetSelected: (p: SheetPoint) => void;
  onSetEnd: (p: SheetPoint) => void;
  onSetPage: (p: number) => void;
  onSetSort: (s: { col: number; dir: "asc" | "desc" } | null) => void;
  onSelect: (p: SheetPoint, extend?: boolean) => void;
  onFitCol: (i: number) => void;
  onResizeCol: (col: number, w: number) => void;
  onResizeRow: (row: number, h: number) => void;
  onWriteCell: (row: number, col: number, value: string) => void;
}

function SheetGridBody(props: SheetGridViewportProps) {
  const {
    gridRef, dragRef, fillDragRef, excel, vi, locale, t, sheet, rows, width,
    order, offset, pageLimit, point, raw, rangeIndices, rangeLeft, rangeRight,
    bottomRow, freezeRowCount, freezeColCount, showFormulas, showGridlines,
    mergeMaps, formulaRefs, colMax, visualObjects, rowHeight, read,
    onPatch, onRestructure, onSetSelected, onSetEnd, onSelect, onResizeRow, onWriteCell,
  } = props;

  return (
    <tbody>
      {order.slice(offset, offset + pageLimit).map(row => (
        <tr
          key={row}
          style={{ height: rowHeight(row) }}
          className={row < freezeRowCount ? "sticky z-10 bg-[var(--bg-primary)]" : ""}
        >
          <SheetRowHeader
            row={row}
            active={rangeIndices.has(row)}
            excel={excel}
            height={rowHeight(row)}
            onResizeRow={onResizeRow}
          />
          {Array.from({ length: width }, (_, col) => {
            const keyRC = `${row}:${col}`;
            if (mergeMaps.covered.has(keyRC)) return null;
            const span = mergeMaps.masters.get(keyRC);
            const cell = { row, col };
            const cellAddr = cellAddress(cell);
            const style = sheet.styles?.[cellAddr];
            const evaluated = read(row, col);
            const refHit = formulaRefs.find(r => row >= r.top && row <= r.bottom && col >= r.left && col <= r.right);
            const numVal = Number(evaluated);
            const barPct = style?.dataBar && Number.isFinite(numVal) && numVal > 0 && (colMax.get(col) ?? 0) > 0
              ? Math.min(100, Math.round((numVal / colMax.get(col)!) * 100))
              : 0;

            return (
              <SheetGridCell
                key={col}
                row={row}
                col={col}
                cellAddr={cellAddr}
                span={span}
                focus={row === point.row && col === point.col}
                marked={rangeIndices.has(row) && col >= rangeLeft && col <= rangeRight}
                isBottomRight={row === bottomRow && col === rangeRight}
                style={style}
                validation={sheet.validations?.[cellAddr]}
                rawCell={rows[row]?.[col]}
                rawFocused={raw}
                evaluated={evaluated}
                showFormulas={showFormulas}
                showGridlines={showGridlines}
                frozen={col < freezeColCount}
                excel={excel}
                vi={vi}
                locale={locale}
                refColor={refHit?.color}
                barPct={barPct}
                graphic={visualObjects.get(cellAddr)}
                onMouseDown={(e, c) => {
                  if (e.button || e.target instanceof HTMLInputElement || e.target instanceof HTMLSelectElement) return;
                  e.preventDefault();
                  dragRef.current = e.shiftKey ? point : c;
                  if (!e.shiftKey) onSetSelected(c);
                  onSetEnd(c);
                }}
                onMouseEnter={(e, c) => {
                  if (e.buttons === 1 && (dragRef.current || fillDragRef.current)) onSetEnd(c);
                }}
                onMouseUp={() => {
                  if (fillDragRef.current) {
                    fillDragRef.current = null;
                    if (rangeIndices.size > 1) onPatch(changeRange(sheet, rangeIndices, rangeLeft, rangeRight, "fill"));
                    else if (rangeLeft !== rangeRight) onPatch(fillRight(sheet, rangeIndices, rangeLeft, rangeRight));
                  }
                  if (dragRef.current) {
                    dragRef.current = null;
                    const input = gridRef.current?.querySelector<HTMLInputElement>("input[data-cell]");
                    input?.focus({ preventScroll: true });
                    input?.select();
                  }
                }}
                onClick={(e, c) => { if (e.detail === 0) onSelect(c, e.shiftKey); }}
                onWrite={onWriteCell}
                onStartFillDrag={c => { fillDragRef.current = c; }}
              />
            );
          })}
          <td className="border-b border-[var(--border-subtle)] text-center">
            <Tool
              title={t.studioRemoveRow}
              disabled={sheet.rows.length <= 1 || row >= sheet.rows.length}
              onClick={() => {
                if (excel) onRestructure("row", row, -1);
                else { onPatch(removeSheetRow(sheet, row)); onSetSelected(FIRST_CELL); onSetEnd(FIRST_CELL); }
              }}
            >
              <Trash2 />
            </Tool>
          </td>
        </tr>
      ))}
    </tbody>
  );
}

export function SheetGridViewport(props: SheetGridViewportProps) {
  const {
    gridRef, zoom, excel, locale, t, sheet, rows, width, order, pageLimit,
    point, edge, raw, multiple, rangeIndices, rangeLeft, rangeRight, rangeValues,
    sort, colWidth, onSetCtxMenu, onSetError, onUpdate, onPatch,
    onUndo, onRedo, onOpenFind, onToggleFormulas, onSetEnd, onSetPage, onSetSort,
    onSelect, onFitCol, onResizeCol,
  } = props;

  return (
    <div
      ref={gridRef}
      className="min-h-0 flex-1 overflow-auto bg-[var(--bg-primary)]"
      onContextMenu={e => {
        if (!excel) return;
        e.preventDefault();
        onSetCtxMenu({ open: true, x: e.clientX, y: e.clientY });
      }}
      onPaste={e => {
        const text = e.clipboardData.getData("text/plain");
        if (!/[\n\r\t]/.test(text)) return;
        e.preventDefault();
        const next = pasteSheetCells(rows, point, text, order, excel);
        if (excel && next && (next.length > 10000 || next.some(r => r.length > 100))) onSetError(t.officeLimit);
        else if (next) onUpdate(next);
        else onSetError(t.studioPasteLimit);
      }}
      onCopy={e => {
        if (!multiple) return;
        e.preventDefault();
        e.clipboardData.setData("text/plain", serializeSheetToCsv(rangeValues, "\t"));
      }}
      onKeyDown={e =>
        handleSheetGridKeyDown(e, {
          excel,
          width,
          pageLimit,
          point,
          edge,
          order,
          raw,
          multiple,
          rangeIndices,
          rangeLeft,
          rangeRight,
          onUndo,
          onRedo,
          onOpenFind,
          onToggleFormulas,
          onFillRight: () => onPatch(fillRight(sheet, rangeIndices, rangeLeft, rangeRight)),
          onFillDown: () => onPatch(changeRange(sheet, rangeIndices, rangeLeft, rangeRight, "fill")),
          onClearSelection: () =>
            onUpdate(rows.map((r, i) => (rangeIndices.has(i) ? r.map((v, c) => (c >= rangeLeft && c <= rangeRight ? "" : v)) : r))),
          onSetEnd,
          onSetPage,
          onSelect,
        })
      }
    >
      <div style={{ zoom: zoom / 100 }}>
        <table
          className="table-fixed border-separate border-spacing-0 text-left tabular-nums"
          style={{ width: 80 + Array.from({ length: width }, (_, i) => colWidth(i)).reduce((a, b) => a + b, 0) }}
        >
          <colgroup>
            <col style={{ width: 42 }} />
            {Array.from({ length: width }, (_, i) => <col key={i} style={{ width: colWidth(i) }} />)}
            <col style={{ width: 34 }} />
          </colgroup>
          <SheetGridHeader
            width={width}
            locale={locale}
            excel={excel}
            rangeLeft={rangeLeft}
            rangeRight={rangeRight}
            sort={sort}
            colWidth={colWidth}
            onToggleSort={col => {
              onSetPage(0);
              onSetSort(sort?.col !== col ? { col, dir: "asc" } : sort.dir === "asc" ? { col, dir: "desc" } : null);
            }}
            onFitCol={onFitCol}
            onResizeCol={onResizeCol}
          />
          <SheetGridBody {...props} />
        </table>
      </div>
    </div>
  );
}
