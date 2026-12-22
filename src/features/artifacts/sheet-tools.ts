import { z } from "zod";
import { colIndexToLetter, parseCellRef } from "./formula";
import type { SpreadsheetSheetData as Sheet, SpreadsheetCellValue } from "./structured-types";

const color = z.string().regex(/^#[\da-f]{6}$/i);
const styleSchema = z.object({
  bold: z.boolean().optional(), italic: z.boolean().optional(), wrap: z.boolean().optional(),
  fill: color.optional(), color: color.optional(),
  align: z.enum(["left","center","right"]).optional(),
  format: z.enum(["general","number","percent","currency","date"]).optional(),
});
export type CellStyle = z.infer<typeof styleSchema>;
export const sheetOptions = z.object({
  styles: z.record(z.string().regex(/^[A-Z]{1,3}[1-9]\d{0,4}$/), styleSchema).optional().catch(undefined),
  widths: z.record(z.string().regex(/^\d{1,3}$/),z.number().min(48).max(600)).optional().catch(undefined),
  freeze: z.boolean().optional().catch(undefined),
});

export function formatCell(value: string, format: CellStyle["format"], locale: string) {
  const n = Number(value);
  if (!value.trim() || !Number.isFinite(n) || !format || format === "general") return value;
  if (format === "date") {
    const date = new Date(Date.UTC(1899,11,30) + n * 86400000);
    return Number.isFinite(+date) ? date.toLocaleDateString(locale,{timeZone:"UTC"}) : value;
  }
  return n.toLocaleString(locale, format === "currency" ? { style: "currency", currency: "USD" }
    : format === "percent" ? { style: "percent", maximumFractionDigits: 2 } :
    { minimumFractionDigits: 2, maximumFractionDigits: 2 });
}

export function validSheetName(name: string, sheets: Sheet[], except: number) {
  return !!name.trim() && name.length <= 31 && !/[:\\/?*[\]]|^'|'$/.test(name)
    && !sheets.some((s,i) => i !== except && s.name.toLowerCase() === name.trim().toLowerCase());
}

const refPattern = /"(?:[^"]|"")*"|'(?:[^']|'')*'!|(?<![\w.])(\$?)([A-Za-z]{1,3})(\$?)([1-9]\d*)\b(?![!(])/g;

export function shiftFormula(value: SpreadsheetCellValue, offset: number, deleted?: number) {
  if (typeof value !== "string" || !value.startsWith("=")) return value;
  return value.replace(refPattern, (full, prefix, col, absolute, number, position) => {
    if (!col || (absolute && deleted === undefined)) return full;
    const row = +number - 1;
    if (deleted !== undefined) {
      if (value[position-1] === "!" || row < deleted) return full;
      if (row === deleted) {
        if (value[position+full.length] === ":") return full;
        if (value[position-1] !== ":") return "#REF!";
      }
    }
    return row + offset < 0 ? "#REF!" : prefix + col + absolute + (row+offset+1);
  });
}

export function removeSheetRow(sheet: Sheet, row: number): Sheet {
  const styles: Record<string,CellStyle> = {};
  for (const [key,style] of Object.entries(sheet.styles ?? {})) {
    const cell = parseCellRef(key);
    if (!cell || cell.row === row) continue;
    styles[colIndexToLetter(cell.col) + (cell.row + (cell.row > row ? 0 : 1))] = style;
  }
  return { ...sheet, styles, rows: sheet.rows.filter((_,i) => i !== row)
    .map(r => r.map(v => shiftFormula(v,-1,row))) };
}

export function changeRange(sheet: Sheet, indices: Set<number>, left: number, right: number, change: Partial<CellStyle> | "clear" | "fill") {
  const styles = { ...sheet.styles };
  const rows = [...sheet.rows];
  const first: number = indices.values().next().value ?? 0;
  for (const r of indices) {
    if (change === "fill") {
      while (rows.length <= r) rows.push([]);
      rows[r] = [...rows[r]];
    }
    for (let c = left; c <= right; c++) {
      const letter = colIndexToLetter(c);
      const key = letter + (r+1);
      if (change === "fill") {
        rows[r][c] = shiftFormula(sheet.rows[first]?.[c] ?? "",r-first);
        const source = sheet.styles?.[letter + (first+1)];
        if (source) styles[key] = source;
        else delete styles[key];
      } else if (change === "clear") delete styles[key];
      else styles[key] = { ...styles[key], ...change };
    }
  }
  return { ...sheet, styles, rows };
}
