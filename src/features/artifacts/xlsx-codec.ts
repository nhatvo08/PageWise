import { wordFonts } from "./word-source";
import { addSheetGraphics, readSheetGraphics } from "./sheet-graphics";
import ExcelJS from "exceljs";
import { ApiError } from "@/shared/api/route-handler";
import { parseCellRef } from "./formula";
import type { SpreadsheetSheetData as Sheet, SpreadsheetCellValue } from "./structured-types";
import type { CellStyle } from "./sheet-tools";

const formats = { general: "General", vnd:'#,##0 "₫"', number: "#,##0.00", currency: '"$"#,##0.00', percent: "0.00%", date: "yyyy-mm-dd" };
const rgb = (value: string) => "FF" + value.slice(1).toUpperCase();
function color(value?: Partial<ExcelJS.Color>) {
  return value?.argb?.match(/^[a-f0-9]{8}$/i) ? "#" + value.argb.slice(2).toLowerCase() : undefined;
}

export async function writeSpreadsheet(sheets: Sheet[]) {
  const book = new ExcelJS.Workbook();
  book.calcProperties.fullCalcOnLoad = true;
  for (const sheet of sheets) {
    const ws = book.addWorksheet(sheet.name);
    const ySplit = sheet.freezeRow ?? (sheet.freeze ? 1 : 0);
    const xSplit = sheet.freezeCol ?? 0;
    if (ySplit > 0 || xSplit > 0) ws.views = [{ state: "frozen", ySplit, xSplit }];
    sheet.rows.forEach((row,r) => {
      row.forEach((v,c) => {
        const cell = ws.getCell(r+1,c+1);
        cell.value = typeof v === "string" && v.startsWith("=") && v.length > 1
          ? { formula: v.slice(1).replace(/\bAVG\(/gi,"AVERAGE(") } : v;
      });
      if (sheet.rowHeights?.[r]) ws.getRow(r + 1).height = sheet.rowHeights[r] * 0.75;
    });
    for (const m of sheet.merges ?? []) {
      try { ws.mergeCells(m); } catch { /* ignore overlapping merge */ }
    }
    for (const [key, v] of Object.entries(sheet.validations ?? {})) {
      if (v.type === "list" && v.values.length) {
        ws.getCell(key).dataValidation = {
          type: "list",
          allowBlank: true,
          formulae: [`"${v.values.map(item => item.replace(/"/g, '""')).join(",")}"`],
        };
      }
    }
    ws.columns?.forEach((col,i) => { col.width = (sheet.widths?.[i] ?? 112) / 7; });
    for (const [key,s] of Object.entries(sheet.styles ?? {})) {
      const ref = parseCellRef(key);
      if (!ref || ref.row >= 10000 || ref.col >= 100) continue;
      const cell = ws.getCell(key);
      cell.font = { name:s.font, bold: s.bold, italic: s.italic, underline:s.underline, size:s.size, ...(s.color && { color: { argb: rgb(s.color) } }) };
      if (s.border || s.borderStyle) {
        const thin = { style: "thin" as const, color: { argb: "FF64748B" } };
        const thick = { style: "medium" as const, color: { argb: "FF334155" } };
        if (s.borderStyle === "bottom") cell.border = { bottom: thin };
        else if (s.borderStyle === "thick-bottom") cell.border = { bottom: thick };
        else if (s.borderStyle === "top-bottom") cell.border = { top: thin, bottom: thin };
        else cell.border = { top: thin, bottom: thin, left: thin, right: thin };
      }
      if (s.rule) {
        const operator = ({gt:"greaterThan",lt:"lessThan",eq:"equal"} as const)[s.rule.op];
        ws.addConditionalFormatting({ref:key,rules:[{
          type:"cellIs", operator, formulae:[s.rule.threshold], priority:1,
          style:{fill:{type:"pattern",pattern:"solid",bgColor:{argb:rgb(s.rule.fill)},fgColor:{argb:rgb(s.rule.fill)}}},
        }]});
      }
      if (s.fill) cell.fill = { type: "pattern", pattern: "solid", fgColor: { argb: rgb(s.fill) } };
      cell.alignment = { vertical:s.vertical,horizontal: s.align, wrapText: s.wrap };
      if (s.format) {
        const format=formats[s.format];
        cell.numFmt=s.digits===undefined ? format : format.replace(/0(?:\.00)?/,s.digits?"0."+"0".repeat(s.digits):"0");
      }
    }
  }
  return addSheetGraphics(Buffer.from(await book.xlsx.writeBuffer()),sheets);
}

function readValue(cell: ExcelJS.Cell): SpreadsheetCellValue {
  const value = cell.value;
  if (value == null) return "";
  if (value instanceof Date) return value.valueOf()/86400000 + 25569;
  if (typeof value !== "object") return value;
  if (cell.formula) return "=" + cell.formula;
  return cell.text;
}

function detectCellFormat(cell: ExcelJS.Cell, style: CellStyle) {
  const fmt = cell.numFmt || "";
  if (cell.value instanceof Date || /yy|dd/i.test(fmt)) style.format = "date";
  else if (fmt.includes("%")) style.format = "percent";
  else if (fmt.includes("₫")) style.format = "vnd";
  else if (fmt.includes("$")) style.format = "currency";
  else if (fmt.includes("#,##0") || fmt.includes("0.00")) style.format = "number";
  if (style.format && style.format !== "date" && fmt !== formats[style.format]) {
    style.digits = Math.min(6, fmt.match(/\.(0+)/)?.[1].length ?? 0);
  }
}

function extractCellStyle(cell: ExcelJS.Cell): CellStyle | undefined {
  const style: CellStyle = {};
  if (cell.font?.name && wordFonts.includes(cell.font.name)) style.font = cell.font.name as CellStyle["font"];
  const vertical = cell.alignment?.vertical;
  if (vertical === "top" || vertical === "middle" || vertical === "bottom") style.vertical = vertical;
  if (cell.font?.bold) style.bold = true;
  if (cell.font?.underline) style.underline = true;
  if (cell.font?.size && cell.font.size >= 6 && cell.font.size <= 72) style.size = cell.font.size;
  if (cell.border?.top?.style && cell.border.bottom?.style && cell.border.left?.style && cell.border.right?.style) {
    style.border = true;
  }
  if (cell.font?.italic) style.italic = true;
  if (cell.font?.color) style.color = color(cell.font.color);
  if (cell.fill?.type === "pattern" && cell.fill.pattern === "solid") style.fill = color(cell.fill.fgColor);
  const align = cell.alignment?.horizontal;
  if (align === "left" || align === "right" || align === "center") style.align = align;
  if (cell.alignment?.wrapText) style.wrap = true;
  detectCellFormat(cell, style);
  return Object.values(style).some(Boolean) ? style : undefined;
}

function parseConditionalFormattings(ws: ExcelJS.Worksheet, styles: Record<string, CellStyle>) {
  const groups = (ws as ExcelJS.Worksheet & { conditionalFormattings?: ExcelJS.ConditionalFormattingOptions[] })
    .conditionalFormattings ?? [];
  for (const group of groups) {
    if (!/^[A-Z]{1,2}[1-9]\d{0,3}$/.test(group.ref)) continue;
    const rule = group.rules[0];
    if (rule?.type !== "cellIs") continue;
    const op = rule.operator === "greaterThan" ? "gt" : rule.operator === "lessThan" ? "lt" : rule.operator === "equal" ? "eq" : null;
    const threshold = Number(rule.formulae?.[0]);
    const pattern = rule.style?.fill;
    const fill = pattern?.type === "pattern" && (color(pattern.bgColor) || color(pattern.fgColor));
    if (op && fill && Number.isFinite(threshold)) {
      styles[group.ref] = { ...styles[group.ref], rule: { op, threshold, fill } };
    }
  }
}

function readWorksheet(ws: ExcelJS.Worksheet): Sheet {
  if (ws.rowCount > 10000 || ws.columnCount > 100) throw new ApiError(422, "Sheet exceeds 10,000 rows or 100 columns.");
  const rows: SpreadsheetCellValue[][] = Array.from({ length: Math.max(1, ws.rowCount) }, () => []);
  const styles: Record<string, CellStyle> = {};
  const widths: Record<string, number> = {};
  ws.columns?.forEach((col, i) => {
    if (col.width) widths[i] = Math.max(48, Math.min(600, Math.round(col.width * 7)));
  });
  ws.eachRow({ includeEmpty: true }, (row, r) => row.eachCell({ includeEmpty: true }, (cell, c) => {
    rows[r - 1][c - 1] = cell.isMerged && cell.master !== cell ? "" : readValue(cell);
    const style = extractCellStyle(cell);
    if (style) styles[cell.address] = style;
  }));
  parseConditionalFormattings(ws, styles);
  const frozenView = ws.views?.find(v => v.state === "frozen") as { ySplit?: number; xSplit?: number } | undefined;
  const rawMerges = (ws as unknown as { model?: { merges?: string[] } }).model?.merges;
  const merges = Array.isArray(rawMerges)
    ? rawMerges.filter(m => /^[A-Z]{1,3}[1-9]\d{0,4}:[A-Z]{1,3}[1-9]\d{0,4}$/.test(m))
    : undefined;
  return {
    name: ws.name, rows, widths, styles,
    freeze: Boolean(frozenView?.ySplit),
    ...(frozenView?.ySplit && { freezeRow: frozenView.ySplit }),
    ...(frozenView?.xSplit && { freezeCol: frozenView.xSplit }),
    ...(merges?.length && { merges }),
  };
}

export async function readSpreadsheet(buffer: Buffer): Promise<Sheet[]> {
  const book = new ExcelJS.Workbook();
  await book.xlsx.load(Uint8Array.from(buffer).buffer);
  if (book.worksheets.length > 20) throw new ApiError(422, "Up to 20 sheets per workbook.");
  const sheets = book.worksheets.map(readWorksheet);
  return readSheetGraphics(buffer, sheets);
}
