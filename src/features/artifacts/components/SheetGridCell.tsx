"use client";

import type { ReactNode } from "react";
import { ArrowDown, ArrowUp } from "lucide-react";
import { translations, type Locale } from "@/lib/i18n/translations";
import { colIndexToLetter } from "../formula";
import type { SheetPoint } from "../sheet-range";
import { formatCell, type CellStyle } from "../sheet-tools";

function borderCss(style?: CellStyle): React.CSSProperties {
  if (!style) return {};
  if (style.borderStyle === "bottom") return { borderBottom: "1px solid #475569" };
  if (style.borderStyle === "thick-bottom") return { borderBottom: "2px solid #1e293b" };
  if (style.borderStyle === "top-bottom") return { borderTop: "1px solid #475569", borderBottom: "1px solid #475569" };
  if (style.border || style.borderStyle === "all") return { border: "1px solid #64748b" };
  return {};
}

export interface SheetGridCellProps {
  row: number;
  col: number;
  cellAddr: string;
  span?: { colSpan: number; rowSpan: number };
  focus: boolean;
  marked: boolean;
  isBottomRight: boolean;
  style?: CellStyle;
  validation?: { type: "list"; values: string[] };
  rawCell: string | number | boolean | null | undefined;
  rawFocused: string;
  evaluated: string;
  showFormulas: boolean;
  showGridlines: boolean;
  frozen: boolean;
  excel: boolean;
  vi: boolean;
  locale: Locale;
  refColor?: string;
  barPct: number;
  graphic?: ReactNode;
  onMouseDown: (e: React.MouseEvent<HTMLTableCellElement>, cell: SheetPoint) => void;
  onMouseEnter: (e: React.MouseEvent<HTMLTableCellElement>, cell: SheetPoint) => void;
  onMouseUp: () => void;
  onClick: (e: React.MouseEvent<HTMLTableCellElement>, cell: SheetPoint) => void;
  onWrite: (row: number, col: number, value: string) => void;
  onStartFillDrag: (cell: SheetPoint) => void;
}

export function SheetGridCell({
  row,
  col,
  cellAddr,
  span,
  focus,
  marked,
  isBottomRight,
  style,
  validation,
  rawCell,
  rawFocused,
  evaluated,
  showFormulas,
  showGridlines,
  frozen,
  excel,
  vi,
  locale,
  refColor,
  barPct,
  graphic,
  onMouseDown,
  onMouseEnter,
  onMouseUp,
  onClick,
  onWrite,
  onStartFillDrag,
}: SheetGridCellProps) {
  const cell = { row, col };
  const value = showFormulas ? String(rawCell ?? "") : evaluated;
  const display = showFormulas ? value : formatCell(value, style?.format, locale, style?.digits);
  const rule = style?.rule;
  const hit =
    rule &&
    value.trim() &&
    Number.isFinite(+value) &&
    (rule.op === "gt" ? +value > rule.threshold : rule.op === "lt" ? +value < rule.threshold : +value === rule.threshold);
  const fill = hit ? rule.fill : style?.fill;

  return (
    <td
      colSpan={span?.colSpan}
      rowSpan={span?.rowSpan}
      data-row={row}
      data-col={col}
      data-address={cellAddr}
      style={{
        backgroundColor: fill,
        color: style?.color ?? (fill ? "#1e293b" : undefined),
        fontFamily: style?.font,
        verticalAlign: style?.vertical,
        fontSize: style?.size ? `${style.size}pt` : undefined,
        textDecoration: style?.underline ? "underline" : undefined,
        fontWeight: style?.bold ? 700 : 400,
        fontStyle: style?.italic ? "italic" : undefined,
        textAlign: style?.align ?? (typeof rawCell === "number" ? "right" : "left"),
        ...borderCss(style),
        boxShadow: refColor
          ? `inset 0 0 0 2px ${refColor}`
          : marked
            ? "inset 0 0 0 100vmax rgba(33, 115, 70, 0.11)"
            : undefined,
      }}
      onMouseDown={e => onMouseDown(e, cell)}
      onMouseEnter={e => onMouseEnter(e, cell)}
      onMouseUp={onMouseUp}
      className={`relative max-w-60 p-0 ${showGridlines ? "border-r border-b border-[var(--border-subtle)]" : ""} ${
        frozen ? "sticky left-[42px] z-10 bg-[var(--bg-primary)]" : ""
      } ${focus ? "outline-2 -outline-offset-2 outline-[#217346]" : ""}`}
      onClick={e => onClick(e, cell)}
    >
      {barPct > 0 && (
        <div
          className="pointer-events-none absolute inset-y-0.5 left-0.5 rounded-xs opacity-25"
          style={{ width: `${barPct}%`, backgroundColor: style?.dataBar }}
        />
      )}
      {graphic}
      {focus && validation ? (
        <select
          data-cell={cellAddr}
          aria-label={cellAddr}
          className="w-full bg-[var(--bg-primary)] px-1.5 py-1 text-[inherit] outline-none"
          value={rawFocused}
          onChange={e => onWrite(row, col, e.target.value)}
        >
          <option value="">—</option>
          {validation.values.map(v => <option key={v} value={v}>{v}</option>)}
        </select>
      ) : focus ? (
        <input
          data-cell={cellAddr}
          aria-label={cellAddr}
          className="relative z-10 w-full bg-transparent px-2 py-1 text-[inherit] outline-none"
          style={{ textAlign: "inherit" }}
          value={rawFocused}
          onChange={e => onWrite(row, col, e.target.value)}
        />
      ) : (
        <div
          className={`relative z-10 min-h-6 select-none px-2 py-1 ${style?.wrap ? "whitespace-pre-wrap break-words" : "truncate"}`}
          title={String(rawCell ?? "")}
        >
          {display}
        </div>
      )}
      {excel && isBottomRight && (
        <span
          title={vi ? "Kéo để điền tự động" : "Drag to auto-fill"}
          onMouseDown={e => { e.stopPropagation(); e.preventDefault(); onStartFillDrag(cell); }}
          className="absolute -right-1 -bottom-1 z-20 size-2.5 cursor-crosshair border border-white bg-[#217346]"
        />
      )}
    </td>
  );
}

export function SheetGridHeader({
  width,
  locale,
  excel,
  rangeLeft,
  rangeRight,
  sort,
  colWidth,
  onToggleSort,
  onFitCol,
  onResizeCol,
}: {
  width: number;
  locale: Locale;
  excel: boolean;
  rangeLeft: number;
  rangeRight: number;
  sort: { col: number; dir: "asc" | "desc" } | null;
  colWidth: (col: number) => number;
  onToggleSort: (col: number) => void;
  onFitCol: (col: number) => void;
  onResizeCol: (col: number, width: number) => void;
}) {
  const t = translations[locale];
  return (
    <thead className="sticky top-0 z-20 bg-[var(--bg-secondary)]">
      <tr>
        <th className="border-r border-b border-[var(--border-subtle)] px-2 text-center text-[10px] text-[var(--text-muted)]">#</th>
        {Array.from({ length: width }, (_, col) => (
          <th
            key={col}
            className={`relative border-r border-b border-[var(--border-subtle)] ${col >= rangeLeft && col <= rangeRight ? "bg-[#217346]/12 text-[#217346]" : ""}`}
          >
            <button
              type="button"
              className="flex w-full cursor-pointer items-center justify-center gap-1 py-1.5 text-[11px] font-semibold"
              onClick={() => onToggleSort(col)}
            >
              {colIndexToLetter(col)}
              {sort?.col === col && (sort.dir === "asc" ? <ArrowUp size={11} /> : <ArrowDown size={11} />)}
            </button>
            {excel && (
              <span
                className="absolute inset-y-0 right-0 w-1.5 cursor-col-resize touch-none hover:bg-[#217346]"
                title={t.officeResize}
                onDoubleClick={() => onFitCol(col)}
                onPointerDown={e => {
                  const handle = e.currentTarget;
                  const start = e.clientX, size = colWidth(col);
                  handle.setPointerCapture(e.pointerId);
                  handle.onpointermove = ev => { handle.style.transform = `translateX(${ev.clientX - start}px)`; };
                  handle.onlostpointercapture = () => { handle.style.transform = ""; handle.onpointermove = null; };
                  handle.onpointerup = ev => { if (ev.clientX !== start) onResizeCol(col, size + ev.clientX - start); };
                }}
              />
            )}
          </th>
        ))}
        <th className="border-b border-[var(--border-subtle)]" />
      </tr>
    </thead>
  );
}

export function SheetRowHeader({
  row,
  active,
  excel,
  height,
  onResizeRow,
}: {
  row: number;
  active: boolean;
  excel: boolean;
  height: number;
  onResizeRow: (row: number, height: number) => void;
}) {
  return (
    <th
      className={`sticky left-0 z-10 border-r border-b border-[var(--border-subtle)] bg-[var(--bg-secondary)] px-1 text-center text-[10px] font-normal ${
        active ? "bg-[#217346]/12 font-semibold text-[#217346]" : "text-[var(--text-muted)]"
      }`}
    >
      {row + 1}
      {excel && (
        <span
          className="absolute inset-x-0 bottom-0 h-1 cursor-row-resize hover:bg-[#217346]"
          onPointerDown={e => {
            const startY = e.clientY;
            const move = (ev: PointerEvent) => onResizeRow(row, height + ev.clientY - startY);
            const up = () => { window.removeEventListener("pointermove", move); window.removeEventListener("pointerup", up); };
            window.addEventListener("pointermove", move);
            window.addEventListener("pointerup", up);
          }}
        />
      )}
    </th>
  );
}

export function computeSheetColMax(
  rowCount: number,
  width: number,
  read: (row: number, col: number) => string,
): Map<number, number> {
  const maxMap = new Map<number, number>();
  for (let r = 0; r < rowCount; r++) {
    for (let c = 0; c < width; c++) {
      const n = Number(read(r, c));
      if (Number.isFinite(n) && n > (maxMap.get(c) ?? 0)) maxMap.set(c, n);
    }
  }
  return maxMap;
}

export function computeSheetRangeStats(
  indices: Set<number>,
  left: number,
  right: number,
  read: (row: number, col: number) => string,
) {
  const nums: number[] = [];
  for (const r of indices) {
    for (let c = left; c <= right; c++) {
      const v = read(r, c);
      if (v.trim() && Number.isFinite(Number(v))) nums.push(Number(v));
    }
  }
  if (!nums.length) return null;
  const sum = nums.reduce((a, b) => a + b, 0);
  return { count: nums.length, sum, avg: sum / nums.length, min: Math.min(...nums), max: Math.max(...nums) };
}

export interface SheetKeyDownContext {
  excel: boolean;
  width: number;
  pageLimit: number;
  point: SheetPoint;
  edge: SheetPoint;
  order: number[];
  raw: string;
  multiple: boolean;
  rangeIndices: Set<number>;
  rangeLeft: number;
  rangeRight: number;
  onUndo: () => void;
  onRedo: () => void;
  onOpenFind: () => void;
  onToggleFormulas: () => void;
  onFillRight: () => void;
  onFillDown: () => void;
  onClearSelection: () => void;
  onSetEnd: (p: SheetPoint) => void;
  onSetPage: (page: number) => void;
  onSelect: (cell: SheetPoint, extend: boolean) => void;
}

function handleSheetShortcut(e: React.KeyboardEvent, ctx: SheetKeyDownContext): boolean {
  const key = e.key.toLowerCase();
  if (key === "z") { e.preventDefault(); if (e.shiftKey) ctx.onRedo(); else ctx.onUndo(); return true; }
  if (key === "y") { e.preventDefault(); ctx.onRedo(); return true; }
  if (key === "h") { e.preventDefault(); ctx.onOpenFind(); return true; }
  if (e.key === "`") { e.preventDefault(); ctx.onToggleFormulas(); return true; }
  if (ctx.excel && key === "r" && ctx.rangeLeft !== ctx.rangeRight) {
    e.preventDefault(); ctx.onFillRight(); return true;
  }
  if (ctx.excel && key === "d") {
    e.preventDefault();
    if (ctx.rangeIndices.size > 1) ctx.onFillDown();
    return true;
  }
  return false;
}

function computeNextSheetPosition(
  e: React.KeyboardEvent,
  pos: number,
  col: number,
  input: HTMLInputElement,
  ctx: SheetKeyDownContext,
): { pos: number; col: number } | null {
  switch (e.key) {
    case "ArrowUp": return { pos: pos - 1, col };
    case "ArrowDown": return { pos: pos + 1, col };
    case "Enter": return { pos: pos + (e.shiftKey ? -1 : 1), col };
    case "ArrowRight":
      if (!e.shiftKey && input.selectionStart === input.selectionEnd && input.selectionEnd !== ctx.raw.length) return null;
      return { pos, col: col + 1 };
    case "ArrowLeft":
      if (!e.shiftKey && input.selectionStart === input.selectionEnd && input.selectionStart !== 0) return null;
      return { pos, col: col - 1 };
    case "Tab": {
      const nextCol = col + (e.shiftKey ? -1 : 1);
      if (nextCol === ctx.width) return { pos: pos + 1, col: 0 };
      if (nextCol < 0) return { pos: pos - 1, col: ctx.width - 1 };
      return { pos, col: nextCol };
    }
    default: return null;
  }
}

export function handleSheetGridKeyDown(e: React.KeyboardEvent, ctx: SheetKeyDownContext) {
  const mod = e.ctrlKey || e.metaKey;
  if (mod && handleSheetShortcut(e, ctx)) return;
  if (e.nativeEvent.isComposing || e.altKey || mod) return;
  const input = e.target as HTMLInputElement;
  if (!input.dataset.cell) return;
  if (e.key === "Escape") { ctx.onSetEnd(ctx.point); return; }
  if (e.key === "Delete") {
    if (!ctx.multiple) return;
    e.preventDefault();
    ctx.onClearSelection();
    return;
  }
  const extend = e.shiftKey && e.key.startsWith("Arrow");
  const current = extend ? ctx.edge : ctx.point;
  const next = computeNextSheetPosition(e, ctx.order.indexOf(current.row), current.col, input, ctx);
  if (!next || next.pos < 0 || next.pos >= ctx.order.length || next.col < 0 || next.col >= ctx.width) return;
  e.preventDefault();
  ctx.onSetPage(Math.floor(next.pos / ctx.pageLimit));
  ctx.onSelect({ row: ctx.order[next.pos], col: next.col }, extend);
}
