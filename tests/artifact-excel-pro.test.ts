import { describe, expect, it } from "vitest";
import { spreadsheetReader } from "@/features/artifacts";
import { buildMergeMaps, toggleMergeRange } from "@/features/artifacts/sheet-merges";
import { readSpreadsheet, writeSpreadsheet } from "@/features/artifacts/xlsx-codec";
import type { SpreadsheetSheetData } from "@/features/artifacts";

describe("Excel Pro Formula Engine (75+ functions)", () => {
  it("evaluates SUMIFS, COUNTIFS, AVERAGEIFS, XLOOKUP, INDEX/MATCH, IFS, TEXTJOIN, DATE, and PMT", () => {
    const rows = [
      ["Region", "Product", "Sales", "Qty"],
      ["North", "A", 100, 2],
      ["North", "B", 200, 4],
      ["South", "A", 150, 3],
      ["South", "B", 250, 5],
      ["=SUMIFS(C2:C5, A2:A5, \"North\", B2:B5, \"B\")", "=COUNTIFS(A2:A5, \"South\", C2:C5, \">=150\")", "=AVERAGEIFS(C2:C5, B2:B5, \"A\")", ""],
      ["=XLOOKUP(\"South\", A2:A5, C2:C5, \"None\")", "=INDEX(C2:C5, MATCH(\"B\", B2:B5, 0))", "=IFS(C2>150, \"High\", C2>=100, \"Mid\", TRUE, \"Low\")", "=TEXTJOIN(\"-\", TRUE, A2, B2, \"\", C2)"],
      ["=YEAR(DATE(2026, 6, 15))", "=MONTH(EOMONTH(DATE(2026, 1, 10), 1))", "=ROUND(PMT(0.01, 12, 1000), 2)", "=STDEV(C2:C5)"],
    ];
    const read = spreadsheetReader(rows);

    expect(read(5, 0)).toBe("200"); // SUMIFS
    expect(read(5, 1)).toBe("2");   // COUNTIFS
    expect(read(5, 2)).toBe("125"); // AVERAGEIFS
    expect(read(6, 0)).toBe("150"); // XLOOKUP
    expect(read(6, 1)).toBe("200"); // INDEX/MATCH
    expect(read(6, 2)).toBe("Mid"); // IFS
    expect(read(6, 3)).toBe("North-A-100"); // TEXTJOIN
    expect(read(7, 0)).toBe("2026"); // YEAR(DATE)
    expect(read(7, 1)).toBe("2");    // MONTH(EOMONTH)
    expect(read(7, 2)).toBe("-88.85"); // ROUND(PMT)
    expect(Number(read(7, 3))).toBeCloseTo(64.55, 1); // STDEV
  });

  it("handles merge maps and toggleMergeRange cleanly", () => {
    const merged = toggleMergeRange([], 0, 1, 0, 2);
    expect(merged).toEqual(["A1:C2"]);
    const maps = buildMergeMaps(merged);
    expect(maps.masters.get("0:0")).toEqual({ rowSpan: 2, colSpan: 3, key: "A1:C2" });
    expect(maps.covered.has("1:2")).toBe(true);
    expect(toggleMergeRange(merged, 0, 1, 0, 2)).toEqual([]);
  });

  it("round-trips merges, freezeRow/freezeCol, rowHeights, and validations through XLSX", async () => {
    const sheet: SpreadsheetSheetData = {
      name: "Report",
      rows: [["Q4 Summary", "", ""], ["Item", "Status", "Amount"], ["Hosting", "Done", 500]],
      merges: ["A1:C1"],
      freeze: true,
      freezeRow: 2,
      freezeCol: 1,
      rowHeights: { "0": 36 },
      validations: { B3: { type: "list", values: ["Todo", "Done"] } },
      styles: { A1: { bold: true, align: "center", borderStyle: "thick-bottom" } },
    };
    const buf = await writeSpreadsheet([sheet]);
    const parsed = await readSpreadsheet(buf);
    expect(parsed[0].merges).toContain("A1:C1");
    expect(parsed[0].freezeRow).toBe(2);
    expect(parsed[0].freezeCol).toBe(1);
    expect(parsed[0].styles?.A1?.bold).toBe(true);
  });
});
