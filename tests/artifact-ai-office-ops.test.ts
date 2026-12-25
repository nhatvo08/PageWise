import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { afterEach, beforeEach, describe, expect, it } from "vitest";
import type { ToolSet } from "ai";
import { getDb, resetDbForTests, schema } from "@/db";
import { buildArtifactTools } from "@/features/chat/server";
import {
  applyOfficeOps,
  auditOfficeArtifact,
  inspectOfficeArtifact,
  parseSlideDeckFromCode,
} from "@/features/artifacts/server";
import { pageSetup, parseWorkbookFromCode } from "@/features/artifacts";

let dir: string;
const previous = process.env.PAGEWISE_DATA_DIR;

beforeEach(() => {
  dir = fs.mkdtempSync(path.join(os.tmpdir(), "pw-office-ops-"));
  process.env.PAGEWISE_DATA_DIR = dir;
  resetDbForTests();
  getDb().insert(schema.chatSessions).values({
    id: "active",
    kind: "standalone",
    title: "Office Ops Test",
    createdAt: 1,
    updatedAt: 1,
  }).run();
});

afterEach(() => {
  resetDbForTests();
  fs.rmSync(dir, { recursive: true, force: true });
  if (previous === undefined) delete process.env.PAGEWISE_DATA_DIR;
  else process.env.PAGEWISE_DATA_DIR = previous;
});

function makeTools() {
  return buildArtifactTools({ locale: "en", sessionId: "active", existingRows: [] });
}

async function execTool<T = Record<string, unknown>>(tools: ToolSet, name: string, args: object): Promise<T> {
  return (await tools[name].execute!(args, { toolCallId: "t1", context: {}, messages: [] })) as T;
}

describe("AI Office Semantic Ops & QA Engine", () => {
  it("applies structured Excel ops and detects formula errors in QA report", () => {
    const initial = JSON.stringify({
      sheets: [{ name: "Budget", rows: [["Item", "Cost"], ["Server", 100], ["Total", "=SUM(B2:B2)"]] }],
    });

    const updated = applyOfficeOps("xlsx", initial, [
      { op: "set_cells", sheet: "Budget", cells: { A4: "Ratio", B4: "=B2/0" } },
      { op: "format_range", sheet: "Budget", range: "A1:B1", style: { bold: true, fill: "#217346", color: "#ffffff" } },
      { op: "set_col_width", sheet: "Budget", col: "A", width: 180 },
      { op: "set_freeze", sheet: "Budget", freeze: true },
      { op: "add_sheet", name: "Summary", rows: [["Metric", "Value"], ["Total", "=Budget!B3"]] },
    ]);

    expect(updated.appliedCount).toBe(5);
    const wb = parseWorkbookFromCode(updated.content, "xlsx");
    expect(wb.sheets).toHaveLength(2);
    expect(wb.sheets[0].freeze).toBe(true);
    expect(wb.sheets[0].widths?.["0"]).toBe(180);
    expect(wb.sheets[0].styles?.A1).toMatchObject({ bold: true, fill: "#217346" });

    const qa = auditOfficeArtifact("xlsx", updated.content);
    expect(qa?.ok).toBe(false);
    expect(qa?.issues.some(i => i.code === "formula_error" && i.location === "Budget!B4")).toBe(true);

    const inspection = inspectOfficeArtifact("xlsx", updated.content);
    expect(inspection.overview).toMatchObject({ sheetCount: 2 });
  });

  it("applies structured PowerPoint ops and audits low contrast / dense slides", () => {
    const initial = JSON.stringify({
      theme: "corporate",
      slides: [{ title: "Cover", layout: "title", subtitle: "Q4 Review" }],
    });

    const updated = applyOfficeOps("pptx", initial, [
      { op: "set_theme", theme: "dark" },
      {
        op: "add_slide",
        slide: {
          title: "Dense Slide",
          layout: "content",
          bullets: ["1", "2", "3", "4", "5", "6", "7", "8"],
          notes: "Keep it brief.",
        },
      },
      { op: "set_transition", slideIndex: 1, transition: "fade" },
      {
        op: "upsert_layer",
        slideIndex: 0,
        layer: { type: "text", x: 100, y: 100, w: 300, h: 60, text: "Invisible", fill: "#ffffff", color: "#f8f8f8" },
      },
    ]);

    const deck = parseSlideDeckFromCode(updated.content);
    expect(deck.theme).toBe("dark");
    expect(deck.slides).toHaveLength(2);
    expect(deck.slides[1].transition).toBe("fade");

    const qa = auditOfficeArtifact("pptx", updated.content);
    expect(qa?.issues.some(i => i.code === "dense_bullets")).toBe(true);
    expect(qa?.issues.some(i => i.code === "low_contrast")).toBe(true);
  });

  it("applies structured Word ops and audits heading skips", () => {
    const initial = "# Report\n\nIntro paragraph.\n\n## Findings\n\nOld text.";
    const updated = applyOfficeOps("docx", initial, [
      { op: "replace_section", heading: "Findings", markdown: "Updated findings with metrics.", keepHeading: true },
      { op: "insert_table", afterHeading: "Findings", headers: ["KPI", "Value"], rows: [["NPS", "72"]] },
      { op: "append_blocks", markdown: "#### Deep Subheading\n\nSkipped H3." },
      { op: "update_page_setup", paper: "A4", header: "PageWise Report", footer: "Confidential", columns: 2 },
    ]);

    expect(updated.content).toContain("Updated findings with metrics.");
    expect(updated.content).toContain("<table>");
    expect(pageSetup(updated.content)).toMatchObject({
      paper: "A4",
      header: "PageWise Report",
      footer: "Confidential",
      columns: 2,
    });

    const qa = auditOfficeArtifact("docx", updated.content);
    expect(qa?.issues.some(i => i.code === "heading_skip")).toBe(true);
  });

  it("integrates inspect mode and officeOps with automatic qaReport in chat artifact tools", async () => {
    const tools = makeTools();
    const created = await execTool<{ ok: boolean; qaReport?: { ok: boolean } }>(tools, "write_artifact", {
      id: "q4-sheet",
      title: "Q4 Sheet",
      language: "xlsx",
      content: JSON.stringify({ sheets: [{ name: "Sales", rows: [["Item", "Qty"], ["A", 5], ["Sum", "=SUM(B2:B2)"]] }] }),
    });
    expect(created.ok).toBe(true);
    expect(created.qaReport?.ok).toBe(true);

    const inspected = await execTool<{ ok: boolean; overview: { sheetCount: number }; qaReport: { ok: boolean } }>(
      tools,
      "read_artifact",
      { id: "q4-sheet", mode: "inspect" }
    );
    expect(inspected.ok).toBe(true);
    expect(inspected.overview.sheetCount).toBe(1);
    expect(inspected.qaReport.ok).toBe(true);

    const patched = await execTool<{ ok: boolean; qaReport?: { ok: boolean }; __pwArtifact?: string }>(
      tools,
      "write_artifact",
      {
        id: "q4-sheet",
        officeOps: [
          { op: "set_range", start: "A4", rows: [["B", 10]] },
          { op: "set_cells", cells: { B3: "=SUM(B2:B2)+B4" } },
        ],
      }
    );
    expect(patched.ok).toBe(true);
    expect(patched.qaReport?.ok).toBe(true);
    expect(patched.__pwArtifact).toContain("q4-sheet");
  });
});
