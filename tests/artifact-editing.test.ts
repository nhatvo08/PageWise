import { afterAll, beforeAll, describe, expect, it, vi } from "vitest";
import JSZip from "jszip";
import { buildExportedArtifactBinary } from "@/features/artifacts/server";
import React, { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import {
  formatJsonSource, addCalendarEvent, ArtifactPreviewBody, buildArtifactSeed, calendarLabel, changeDraft, chartSchema,
  evaluateSpreadsheetCell, initialHistory, parseIcsEvents, parseWorkbookFromCode, pasteSheetCells,
  serializeSheetToCsv, sheetRange, stepDraft, updateCalendarEvent, type TemplateKind,
} from "@/features/artifacts";

describe("Artifact edits", () => {
  it("groups typing but keeps discrete actions separate and clears redo after a branch", () => {
    let draft = initialHistory("a");
    draft = changeDraft(draft, "ab", "input", 100);
    draft = changeDraft(draft, "abc", "input", 150);
    draft = changeDraft(draft, "xyz");
    const undo = stepDraft(draft, true);
    expect(undo.code).toBe("abc");
    expect(stepDraft(undo, false).code).toBe("xyz");
    expect(stepDraft(undo, true).code).toBe("a");
    expect(changeDraft(undo, "other").future).toEqual([]);
    for (let i = 0; i < 100; i++) draft = changeDraft(draft, String(i));
    expect(draft.past.length).toBeLessThanOrEqual(50);
  });

  it("preserves blank rows, multiline text, whitespace and identifiers after a CSV edit", () => {
    const rows = [["  ", "007"], ["", ""], ["a\nb"," "],[""]];
    expect(parseWorkbookFromCode(serializeSheetToCsv(rows),"csv").sheets[0].rows).toEqual(rows);
    const many = Array.from({ length: 1200 }, (_,i) => [String(i)]);
    expect(parseWorkbookFromCode(serializeSheetToCsv(many),"csv").sheets[0].rows).toEqual(many);
  });

  it("pastes and aggregates in view order without overwriting hidden rows", () => {
    const rows = [["name","value"], ["hidden",99], ["B",2], ["A",1]];
    const order = [0,3,2];
    const next = pasteSheetCells(rows,{ row: 3, col: 0 },"007\t4\r\nB\t=B4*2\r\nC\t9\r\n",order)!;
    expect(next).toEqual([rows[0], rows[1], ["B","=B4*2"], ["007","4"], ["C","9"]]);
    expect(rows[3][0]).toBe("A");
    expect(sheetRange(next,order,{ row: 2, col: 1 },{ row: 3, col: 1 }))
      .toMatchObject({ sum: 12, count: 2, values: [["4"],["8"]] });
    expect(pasteSheetCells(rows,{ row: 0, col: 0 },"a\t".repeat(257),order)).toBeNull();
  });

  it("evaluates absolute references and arithmetic inside functions and bounds wide ranges", () => {
    const rows = [[2,3], ["=ROUND($A$1/B1,2)", "=SUM(A1:XFD1)"], ["=(1+2"]];
    expect(evaluateSpreadsheetCell(rows,1,0)).toBe("0.67");
    expect(evaluateSpreadsheetCell(rows,1,1)).toBe("5");
    expect(evaluateSpreadsheetCell(rows,2,0)).toBe("#ERR!");
  });

  it("keeps metadata, alarms, folded lines and other events when changing a calendar", () => {
    const code = ["BEGIN:VCALENDAR","BEGIN:VEVENT","UID:1","DTSTART;TZID=Asia/Ho_Chi_Minh:20261222T093000",
      "RRULE:FREQ=WEEKLY","SUMMARY:Hello"," world","BEGIN:VALARM","DESCRIPTION:Ping","END:VALARM",
      "END:VEVENT","END:VCALENDAR",""].join("\r\n");
    expect(parseIcsEvents(code)[0]).toMatchObject({ summary: "Helloworld", timezone: "Asia/Ho_Chi_Minh" });
    const changed = updateCalendarEvent(code,0,"SUMMARY","One, two; three\n$&");
    const added = addCalendarEvent(changed,"2026-12-24","Study","abc",new Date("2026-12-20T12:00:00Z"));
    const result = updateCalendarEvent(added,0,"DESCRIPTION","Event notes");
    expect(result).toContain("RRULE:FREQ=WEEKLY");
    expect(result).toContain("BEGIN:VALARM\r\nDESCRIPTION:Ping");
    expect(result).toContain("DTSTAMP:20261220T120000Z");
    expect(parseIcsEvents(result)).toMatchObject([
      { summary: "One, two; three\n$&", description: "Event notes" },
      { summary: "Study", start: "20261224" },
    ]);
    expect(calendarLabel("20261222T093000Z","vi")).toContain("09:30 UTC");
  });

  it("accepts area charts and validates custom colors", () => {
    const chart = { type: "area", color: "#2255aa", labels: ["A"], values: [-2] };
    expect(chartSchema.parse(chart)).toEqual(chart);
    expect(chartSchema.safeParse({ ...chart, color: "invalid" }).success).toBe(false);
  });

  it("formats JSON without rounding identifiers or dropping duplicate keys", () => {
    const raw = '{"id":9999999999999999999999,"id":1.230e7,"data":[{},"a, b: [ ]",[]]}';
    const formatted = formatJsonSource(raw);
    expect(formatted).toContain('\n  "data": [');
    expect(formatJsonSource(formatted,true)).toBe(raw);
  });

  it("preserves numeric cells without coercing text identifiers when pasting in Excel mode", () => {
    expect(pasteSheetCells([[]], { row: 0, col: 0 }, "010\t3.5\t1000000000000001", [0], true))
      .toEqual([["010", 3.5, "1000000000000001"]]);
  });

  it("keeps column layout in exported slides and refuses truncated exports", async () => {
    const slide = { title: "Title", layout: "two_column", bullets: ["A","B"] };
    const exportDeck = (count: number) => buildExportedArtifactBinary({
      format: "pptx", title: "Deck", content: JSON.stringify({ slides: Array(count).fill(slide) }),
    });
    const zip = await JSZip.loadAsync((await exportDeck(1)).buffer);
    expect(await zip.file("ppt/slides/slide1.xml")!.async("text")).toContain('numCol="2"');
    await expect(exportDeck(61)).rejects.toThrow("60 slides");
    await expect(buildExportedArtifactBinary({
      format: "xlsx", title: "Book", content: JSON.stringify({ sheets: [{ rows: [Array(101).fill("x")] }] }),
    })).rejects.toThrow("100 columns");
  });

  // Vitest uses the classic JSX transform with this project's jsx: preserve.
  beforeAll(() => { vi.stubGlobal("React", React); });
  afterAll(() => { vi.unstubAllGlobals(); });

  const kinds: TemplateKind[] = ["xlsx","csv","pptx","chart","whiteboard","flashcards","json","ics","html","react","svg","docx","markdown","latex","code","mermaid"];
  it.each(kinds)("renders the %s template in both languages", kind => {
    for (const locale of ["vi","en"] as const) {
      const seed = buildArtifactSeed(kind, locale);
      const html = renderToStaticMarkup(createElement(ArtifactPreviewBody, {
        artifact: { ...seed, id: "draft", artifactKey: "draft", version: 1, totalVersions: 1, source: "user" },
        code: seed.code, locale, strictCsp: true, onChangeCode: () => {},
      }));
      expect(html).not.toContain('role="alert"');
      expect(html.length).toBeGreaterThan(100);
    }
  });
});
