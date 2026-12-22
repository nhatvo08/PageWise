import ExcelJS from "exceljs";
import { ApiError } from "@/shared/api/route-handler";
import { parseCellRef } from "./formula";
import type { SpreadsheetSheetData as Sheet, SpreadsheetCellValue } from "./structured-types";
import type { CellStyle } from "./sheet-tools";

const formats = { general: "General", number: "#,##0.00", currency: '"$"#,##0.00', percent: "0.00%", date: "yyyy-mm-dd" };
const rgb = (value: string) => "FF" + value.slice(1).toUpperCase();
function color(value?: Partial<ExcelJS.Color>) {
  return value?.argb?.match(/^[a-f0-9]{8}$/i) ? "#" + value.argb.slice(2).toLowerCase() : undefined;
}

export async function writeSpreadsheet(sheets: Sheet[]) {
  const book = new ExcelJS.Workbook();
  book.calcProperties.fullCalcOnLoad = true;
  for (const sheet of sheets) {
    const ws = book.addWorksheet(sheet.name);
    if (sheet.freeze) ws.views = [{ state: "frozen", ySplit: 1, xSplit: 0 }];
    sheet.rows.forEach((row,r) => {
      row.forEach((v,c) => {
        const cell = ws.getCell(r+1,c+1);
        cell.value = typeof v === "string" && v.startsWith("=") && v.length > 1
          ? { formula: v.slice(1).replace(/\bAVG\(/gi,"AVERAGE(") } : v;
      });
    });
    ws.columns?.forEach((col,i) => { col.width = (sheet.widths?.[i] ?? 112) / 7; });
    for (const [key,s] of Object.entries(sheet.styles ?? {})) {
      const ref = parseCellRef(key);
      if (!ref || ref.row >= 10000 || ref.col >= 100) continue;
      const cell = ws.getCell(key);
      cell.font = { bold: s.bold, italic: s.italic, ...(s.color && { color: { argb: rgb(s.color) } }) };
      if (s.fill) cell.fill = { type: "pattern", pattern: "solid", fgColor: { argb: rgb(s.fill) } };
      cell.alignment = { horizontal: s.align, wrapText: s.wrap };
      if (s.format) cell.numFmt = formats[s.format];
    }
  }
  return Buffer.from(await book.xlsx.writeBuffer());
}

function readValue(cell: ExcelJS.Cell): SpreadsheetCellValue {
  const value = cell.value;
  if (value == null) return "";
  if (value instanceof Date) return value.valueOf()/86400000 + 25569;
  if (typeof value !== "object") return value;
  if (cell.formula) return "=" + cell.formula;
  return cell.text;
}

export async function readSpreadsheet(buffer: Buffer): Promise<Sheet[]> {
  const book = new ExcelJS.Workbook();
  await book.xlsx.load(Uint8Array.from(buffer).buffer);
  if (book.worksheets.length > 20) throw new ApiError(422, "Up to 20 sheets per workbook.");
  return book.worksheets.map(ws => {
    if (ws.rowCount > 10000 || ws.columnCount > 100) throw new ApiError(422, "Sheet exceeds 10,000 rows or 100 columns.");
    const rows: SpreadsheetCellValue[][] = Array.from({ length: Math.max(1,ws.rowCount) }, () => []);
    const styles: Record<string, CellStyle> = {};
    const widths: Record<string, number> = {};
    ws.columns?.forEach((col,i) => {
      if (col.width) widths[i] = Math.max(48,Math.min(600,Math.round(col.width*7)));
    });
    ws.eachRow({ includeEmpty: true },(row,r) => row.eachCell({ includeEmpty: true },(cell,c) => {
      rows[r-1][c-1] = cell.isMerged && cell.master !== cell ? "" : readValue(cell);
      const style: CellStyle = {};
      if (cell.font?.bold) style.bold = true;
      if (cell.font?.italic) style.italic = true;
      if (cell.font?.color) style.color = color(cell.font.color);
      if (cell.fill?.type === "pattern" && cell.fill.pattern === "solid") style.fill = color(cell.fill.fgColor);
      const align = cell.alignment?.horizontal;
      if (align === "left" || align === "right" || align === "center") style.align = align;
      if (cell.alignment?.wrapText) style.wrap = true;
      const fmt = cell.numFmt || "";
      if (cell.value instanceof Date || /yy|dd/i.test(fmt)) style.format = "date";
      else if (fmt.includes("%")) style.format = "percent";
      else if (fmt.includes("$")) style.format = "currency";
      else if (fmt.includes("0.00")) style.format = "number";
      if (Object.values(style).some(Boolean)) styles[cell.address] = style;
    }));
    return { name: ws.name, rows, widths, styles, freeze: ws.views?.some(v => v.state === "frozen" && !!v.ySplit) };
  });
}
