import { attachment } from "./attachment";
import { assertSafeZipArchive } from "./zip-safety";
import type { DocumentAdapter } from "./types";

const MAX_CELLS = 2000000;
function delimited(input: string, sep: string) {
  const rows: string[][] = [];
  let row: string[] = [],
    value = "",
    quoted = false,
    cells = 0;
  for (let i = 0; i < input.length; i++) {
    const c = input[i];
    if (c === '"' && (quoted || !value)) {
      if (quoted && input[i + 1] === '"') {
        value += '"';
        i++;
      } else quoted = !quoted;
    } else if (!quoted && (c === sep || c === "\r" || c === "\n")) {
      if (++cells > MAX_CELLS) throw new Error("Too many cells");
      row.push(value);
      value = "";
      if (c !== sep) {
        if (c === "\r" && input[i + 1] === "\n") i++;
        rows.push(row);
        row = [];
      }
    } else value += c;
  }
  if (quoted) throw new Error("Invalid CSV quoting");
  if (row.length || value || !rows.length) rows.push([...row, value]);
  return rows;
}

export const spreadsheetAdapter: DocumentAdapter = {
  supportedTypes: ["csv", "xlsx"],
  async parse(buffer, name) {
    const csv = /\.[tc]sv$/i.test(name);
    const parts: { heading: string; content: string; plainText: string; unitLabel: string }[] = [];
    let count = 0;
    function add(heading: string, rows: string[][], offset = 0) {
      const unitLabel = "Sheet " + (parts.length + 1);
      parts.push({
        heading,
        unitLabel,
        content: JSON.stringify({ rows, offset }),
        plainText: rows.map((r, i) => "R" + (offset + i + 1) + " | " + r.join(" | ")).join("\n\n"),
      });
    }
    if (csv) {
      const rows = delimited(buffer.toString().replace(/^\uFEFF/, ""), /\.tsv$/i.test(name) ? "\t" : ",");
      for (let i = 0; i < rows.length; i += 200) add(i + 1 + "–" + Math.min(i + 200, rows.length), rows.slice(i, i + 200), i);
    } else if (/\.xls$/i.test(name) && buffer[0] !== 0x50) {
      const XLS = await import("@e965/xlsx");
      const book = XLS.read(buffer, { type: "buffer", bookVBA: false, cellHTML: false });
      for (const title of book.SheetNames) {
        const sheet = book.Sheets[title];
        const end = XLS.utils.decode_range(sheet["!ref"] || "A1").e;
        count += (end.r + 1) * (end.c + 1);
        if (count > MAX_CELLS) throw new Error("Too many cells");
        add(
          title,
          XLS.utils.sheet_to_json<string[]>(sheet, { range: { s: { r: 0, c: 0 }, e: end }, header: 1, raw: false, defval: "" }),
        );
      }
    } else {
      await assertSafeZipArchive(buffer);
      const { default: ExcelJS } = await import("exceljs");
      const book = new ExcelJS.Workbook();
      await book.xlsx.load(new Uint8Array(buffer).buffer);
      for (const sheet of book.worksheets) {
        const rows: string[][] = [];
        const width = sheet.columnCount;
        count += Math.max(width, 1) * sheet.rowCount;
        if (count > MAX_CELLS) throw new Error("Too many cells");
        sheet.eachRow({ includeEmpty: true }, (row) => {
          rows.push(
            Array.from({ length: width }, (_, i) => {
              const cell = row.getCell(i + 1);
              return cell.text || (cell.formula ? "=" + cell.formula : "");
            }),
          );
        });
        add(sheet.name, rows);
      }
    }
    if (!parts.length) throw new Error("Empty workbook");
    return attachment(csv ? "csv" : "xlsx", name, buffer, parts, { sheetCount: csv ? 1 : parts.length });
  },
};
