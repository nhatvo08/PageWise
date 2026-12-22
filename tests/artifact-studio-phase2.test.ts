import { describe, expect, it } from "vitest";
import {
  colIndexToLetter,
  evaluateSpreadsheetCell,
  letterToColIndex,
  parseIcsEvents,
  parseSlideDeckFromCode,
  parseWorkbookFromCode,
  serializeSheetToCsv,
} from "@/features/artifacts";
import {
  buildExportedArtifactBinary,
  inspectFileBufferToArtifact,
} from "@/features/artifacts/server";
import { buildZipBufferFromEntries } from "@/features/chat/server";

describe("Artifact Studio Phase 2 — Formula Engine & Structured Parsers", () => {
  it("converts Excel column indices and evaluates formulas safely", () => {
    expect(colIndexToLetter(0)).toBe("A");
    expect(colIndexToLetter(25)).toBe("Z");
    expect(colIndexToLetter(26)).toBe("AA");
    expect(letterToColIndex("AA")).toBe(26);

    const rows = [
      ["Item", "Qty", "Price", "Total"],
      ["Book", 2, 15, "=B2*C2"],
      ["Pen", 5, 3, "=B3*C3"],
      ["Sum", "=SUM(B2:B3)", "=AVERAGE(C2:C3)", "=SUM(D2:D3)"],
      ["Check", "=MAX(D2:D3)", "=MIN(D2:D3)", "=COUNT(B2:B3)"],
      ["Zero", "=10/0", "=D6", "=C6"],
    ];

    expect(evaluateSpreadsheetCell(rows, 1, 3)).toBe("30");
    expect(evaluateSpreadsheetCell(rows, 2, 3)).toBe("15");
    expect(evaluateSpreadsheetCell(rows, 3, 1)).toBe("7");
    expect(evaluateSpreadsheetCell(rows, 3, 2)).toBe("9");
    expect(evaluateSpreadsheetCell(rows, 3, 3)).toBe("45");
    expect(evaluateSpreadsheetCell(rows, 4, 1)).toBe("30");
    expect(evaluateSpreadsheetCell(rows, 4, 2)).toBe("15");
    expect(evaluateSpreadsheetCell(rows, 4, 3)).toBe("2");
    expect(evaluateSpreadsheetCell(rows, 5, 1)).toBe("#DIV/0!");
    expect(evaluateSpreadsheetCell(rows, 5, 2)).toBe("#CYCLE!");
  });

  it("round-trips CSV serialization and parses ICS events", () => {
    const csv = serializeSheetToCsv([
      ["Name", "Note"],
      ["Alice", 'Hello, "World"'],
    ]);
    const wb = parseWorkbookFromCode(csv, "csv");
    expect(wb.sheets).toHaveLength(1);
    expect(wb.sheets[0].rows[1][1]).toBe('Hello, "World"');

    const ics = [
      "BEGIN:VCALENDAR",
      "BEGIN:VEVENT",
      "SUMMARY:Final Review",
      "DTSTART:20261222",
      "LOCATION:Room 101",
      "END:VEVENT",
      "END:VCALENDAR",
    ].join("\r\n");
    const events = parseIcsEvents(ics);
    expect(events).toHaveLength(1);
    expect(events[0].summary).toBe("Final Review");
    expect(events[0].location).toBe("Room 101");
  });
});

describe("Artifact Studio Phase 2 — Office Export & Inspect Codec", () => {
  it("exports and re-inspects XLSX workbook preserving sheets and cells", async () => {
    const workbookJson = JSON.stringify({
      sheets: [
        {
          name: "Budget",
          rows: [
            ["Category", "Amount"],
            ["Cloud", 120],
            ["Storage", 80],
            ["Total", "=SUM(B2:B3)"],
          ],
        },
      ],
    });

    const exported = await buildExportedArtifactBinary({
      format: "xlsx",
      title: "Q4 Budget",
      fileName: "q4-budget.xlsx",
      content: workbookJson,
    });
    expect(exported.buffer.byteLength).toBeGreaterThan(500);
    expect(exported.fileName).toBe("q4-budget.xlsx");

    const inspected = await inspectFileBufferToArtifact({
      id: "gen:q4",
      fileName: "q4-budget.xlsx",
      fileUrl: "/api/chat/generated-files/q4-budget.xlsx",
      buffer: exported.buffer,
      origin: "generated_file",
    });
    expect(inspected.kind).toBe("xlsx");
    const parsedWb = parseWorkbookFromCode(inspected.code, "xlsx");
    expect(parsedWb.sheets[0].name).toBe("Budget");
    expect(parsedWb.sheets[0].rows[1][0]).toBe("Cloud");
  });

  it("exports and re-inspects PPTX slide deck, DOCX, and ZIP archive", async () => {
    const deckJson = JSON.stringify({
      theme: "corporate",
      slides: [
        { title: "PageWise Overview", subtitle: "AI Learning Workspace" },
        { title: "Key Features", bullets: ["Artifact Studio", "Spreadsheet Editor"] },
      ],
    });
    const pptx = await buildExportedArtifactBinary({
      format: "pptx",
      title: "Pitch Deck",
      content: deckJson,
    });
    const inspectedPptx = await inspectFileBufferToArtifact({
      id: "gen:deck",
      fileName: "pitch.pptx",
      fileUrl: "/api/chat/generated-files/pitch.pptx",
      buffer: pptx.buffer,
      origin: "generated_file",
    });
    expect(inspectedPptx.kind).toBe("pptx");
    const parsedDeck = parseSlideDeckFromCode(inspectedPptx.code);
    expect(parsedDeck.slides).toHaveLength(2);
    expect(parsedDeck.slides[0].title).toContain("PageWise Overview");

    const docx = await buildExportedArtifactBinary({
      format: "docx",
      title: "Spec Doc",
      content: "# Heading\n\nThis is a test paragraph.",
    });
    const inspectedDocx = await inspectFileBufferToArtifact({
      id: "gen:doc",
      fileName: "spec.docx",
      fileUrl: "/api/chat/generated-files/spec.docx",
      buffer: docx.buffer,
      origin: "generated_file",
    });
    expect(inspectedDocx.kind).toBe("docx");
    expect(inspectedDocx.code).toContain("test paragraph");

    const zipBuf = await buildZipBufferFromEntries([
      { path: "src/index.ts", content: "export const ok = true;" },
      { path: "README.md", content: "# Bundle" },
    ]);
    const inspectedZip = await inspectFileBufferToArtifact({
      id: "gen:zip",
      fileName: "bundle.zip",
      fileUrl: "/api/chat/generated-files/bundle.zip",
      buffer: zipBuf,
      origin: "generated_file",
    });
    expect(inspectedZip.kind).toBe("zip");
    expect(inspectedZip.code).toContain("src/index.ts");
    expect(inspectedZip.code).toContain("export const ok = true;");
  });

  it("inspects image attachments into image artifacts with fileUrl metadata", async () => {
    const fakePng = Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]);
    const inspectedImg = await inspectFileBufferToArtifact({
      id: "att:diagram.png",
      fileName: "diagram.png",
      storedFileName: "uuid-diagram.png",
      fileUrl: "/api/ai/chat/attachments/uuid-diagram.png",
      buffer: fakePng,
      origin: "attachment",
    });
    expect(inspectedImg.kind).toBe("image");
    expect(inspectedImg.title).toBe("diagram.png");
    expect(inspectedImg.metadata?.fileUrl).toBe(
      "/api/ai/chat/attachments/uuid-diagram.png"
    );
    expect(inspectedImg.metadata?.origin).toBe("attachment");
  });
});
