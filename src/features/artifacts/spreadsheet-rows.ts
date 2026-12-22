import { evaluateSpreadsheetCell } from "./formula";
import type { SpreadsheetSheetData } from "./structured-types";

export function visibleSpreadsheetRows(
  rows: SpreadsheetSheetData["rows"],
  searchQuery: string,
  sortCol: { col: number; dir: "asc" | "desc" } | null
) {
  const indices = rows.map((_, idx) => idx);
  const q = searchQuery.trim().toLowerCase();
  let filtered = q
    ? indices.filter((rIdx) =>
        rIdx === 0 ||
        rows[rIdx].some((cell) =>
          String(cell ?? "").toLowerCase().includes(q)
        )
      )
    : indices;

  if (sortCol && filtered.length > 1) {
    const [headerIdx, ...bodyIndices] = filtered;
    const sorted = [...bodyIndices].sort((a, b) => {
      const va = evaluateSpreadsheetCell(rows, a, sortCol.col);
      const vb = evaluateSpreadsheetCell(rows, b, sortCol.col);
      const na = Number(va);
      const nb = Number(vb);
      const cmp =
        Number.isFinite(na) && Number.isFinite(nb) && va !== "" && vb !== ""
          ? na - nb
          : va.localeCompare(vb);
      return sortCol.dir === "asc" ? cmp : -cmp;
    });
    filtered = [headerIdx, ...sorted];
  }
  return filtered;
}
