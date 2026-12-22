import { parseCsvRows } from "./parser";
import { evaluateSpreadsheetCell } from "./formula";
import type { SpreadsheetSheetData } from "./structured-types";

type Rows = SpreadsheetSheetData["rows"];
export type SheetPoint = { row: number; col: number };

// Keep identifier-like strings and incomplete edits (e.g. "1.") intact.
export function spreadsheetValue(text: string) {
  const n = Number(text);
  return Number.isFinite(n) && String(n) === text && Math.abs(n) < 1e15 ? n : text;
}

export function pasteSheetCells(rows: Rows, point: SheetPoint, text: string, order: number[], numeric = false) {
  const pasted = parseCsvRows(text, 1001, "\t", true);
  const start = order.indexOf(point.row);
  if (start < 0 || !pasted.length || pasted.length > 1000 || pasted.some(row => row.length > 256)) return null;
  const next = rows.slice();
  for (const [offset, data] of pasted.entries()) {
    const target = order[start + offset] ?? next.length;
    const row = [...(next[target] ?? [])];
    while (row.length < point.col) row.push("");
    data.forEach((value, i) => { row[point.col + i] = numeric ? spreadsheetValue(value) : value; });
    next[target] = row;
  }
  return next;
}

export function sheetRange(rows: Rows, order: number[], from: SheetPoint, to: SheetPoint) {
  const a = order.indexOf(from.row);
  const b = order.indexOf(to.row);
  const indices = a < 0 || b < 0 ? [] : order.slice(Math.min(a, b), Math.max(a, b) + 1);
  const left = Math.min(from.col, to.col);
  const right = Math.max(from.col, to.col);
  let sum = 0;
  let count = 0;
  const values = indices.map(row => {
    const cells = [];
    for (let col = left; col <= right; col++) {
      const cell = evaluateSpreadsheetCell(rows, row, col);
      cells.push(cell);
      if (cell.trim() && Number.isFinite(Number(cell))) {
        sum += Number(cell);
        count++;
      }
    }
    return cells;
  });
  return { indices: new Set(indices), left, right, values, count, sum };
}
