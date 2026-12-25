import { z } from "zod";
import { colIndexToLetter, letterToColIndex, parseCellRef } from "./formula";
import type { SpreadsheetSheetData as Sheet, SpreadsheetCellValue } from "./structured-types";

const color = z.string().regex(/^#[\da-f]{6}$/i);
export const styleSchema = z.object({
  font:z.enum(["Arial","Calibri","Georgia","Verdana","Times New Roman","Courier New"]).optional(),
  vertical:z.enum(["top","middle","bottom"]).optional(), digits:z.number().int().min(0).max(6).optional(),
  underline: z.boolean().optional(), border: z.boolean().optional(),
  borderStyle: z.enum(["all", "outer", "bottom", "top-bottom", "thick-bottom"]).optional(),
  dataBar: color.optional(),
  size: z.number().min(6).max(72).optional(),
  rule: z.object({op:z.enum(["gt","lt","eq"]), threshold:z.number().finite(), fill:color}).optional(),
  bold: z.boolean().optional(), italic: z.boolean().optional(), wrap: z.boolean().optional(),
  fill: color.optional(), color: color.optional(),
  align: z.enum(["left","center","right"]).optional(),
  format: z.enum(["general","number","percent","currency","vnd","date"]).optional(),
});
export type CellStyle = z.infer<typeof styleSchema>;
export const cellValidationSchema = z.object({
  type: z.literal("list"),
  values: z.array(z.string().min(1).max(120)).min(1).max(100),
});
export type CellValidation = z.infer<typeof cellValidationSchema>;
export const sheetOptions = z.object({
  styles: z.record(z.string().regex(/^[A-Z]{1,3}[1-9]\d{0,4}$/), styleSchema).optional().catch(undefined),
  widths: z.record(z.string().regex(/^\d{1,3}$/),z.number().min(48).max(600)).optional().catch(undefined),
  rowHeights: z.record(z.string().regex(/^\d{1,5}$/), z.number().min(20).max(300)).optional().catch(undefined),
  freeze: z.boolean().optional().catch(undefined),
  freezeRow: z.number().int().min(0).max(20).optional().catch(undefined),
  freezeCol: z.number().int().min(0).max(10).optional().catch(undefined),
  merges: z.array(z.string().regex(/^[A-Z]{1,3}[1-9]\d{0,4}:[A-Z]{1,3}[1-9]\d{0,4}$/)).max(200).optional().catch(undefined),
  validations: z.record(z.string().regex(/^[A-Z]{1,3}[1-9]\d{0,4}$/), cellValidationSchema).optional().catch(undefined),
});

export function formatCell(value: string, format: CellStyle["format"], locale: string,digits?:number) {
  const n = Number(value);
  if (!value.trim() || !Number.isFinite(n) || !format || format === "general") return value;
  if (format === "date") {
    const date = new Date(Date.UTC(1899,11,30) + n * 86400000);
    return Number.isFinite(+date) ? date.toLocaleDateString(locale,{timeZone:"UTC"}) : value;
  }
  if (digits!==undefined || format==="vnd") {
    const places=digits ?? 0;
    return n.toLocaleString(locale,{minimumFractionDigits:places,maximumFractionDigits:places,
      style:format==="currency" || format==="vnd" ? "currency" : format==="percent" ? "percent" : "decimal",
      currency:format==="vnd" ? "VND":"USD"});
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

export function fillRight(sheet: Sheet, indices: Set<number>, left: number, right: number) {
  const styles = { ...sheet.styles };
  const rows = sheet.rows.slice();
  for (const r of indices) {
    while (rows.length<=r) rows.push([]);
    rows[r]=rows[r].slice();
    const style=styles[colIndexToLetter(left)+(r+1)];
    const value=rows[r][left] ?? "";
    for (let c=left+1;c<=right;c++) {
      const key=colIndexToLetter(c)+(r+1);
      if (style) styles[key]=style;
      else delete styles[key];
      rows[r][c]=typeof value==="string" && value.startsWith("=")
        ? value.replace(refPattern,(all,fixed,col,absolute,n)=> !col || fixed ? all :
          colIndexToLetter(letterToColIndex(col)+c-left)+absolute+n)
        : value;
    }
  }
  return {...sheet,styles,rows};
}

const qualified = /"(?:[^"]|"")*"|('(?:[^']|'')*'|[\p{L}_][\p{L}\p{N}_.]*)!(\$?[A-Za-z]{1,3}\$?\d+(?::\$?[A-Za-z]{1,3}\$?\d+)?)/gu;

export function changeSheetName(sheets: Sheet[], active: number, name?: string) {
  const old=sheets[active].name.toLowerCase();
  return sheets.flatMap((sheet,i)=>{
    if (active===i && !name) return [];
    const rows=sheet.rows.map(row=>row.map(v=>typeof v!=="string" || !v.startsWith("=") ? v :
      v.replace(qualified,(full,prefix,ref)=>{
        if (!prefix || prefix.replace(/^'|'$/g,"").replaceAll("''","'").toLowerCase()!==old) return full;
        return name ? "'"+name.replaceAll("'","''")+"'!"+ref : "#REF!";
      })));
    return [{...sheet,name:i===active ? name! : sheet.name,rows}];
  });
}
