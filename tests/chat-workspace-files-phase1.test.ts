import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import JSZip from "jszip";
import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { getDb, resetDbForTests, schema } from "@/db";
import {
  buildWorkspaceFileTools,
  buildWorkspaceManifestPrompt,
  cleanupWorkspaceFilesForDeletedSession,
  deleteWorkspaceFile,
  ingestWorkspaceFiles,
  listWorkspaceFilesForContext,
  pinWorkspaceFileToProject,
} from "@/features/chat/server";

async function buildSampleXlsxBuffer(): Promise<Buffer> {
  const zip = new JSZip();
  zip.file(
    "xl/workbook.xml",
    `<?xml version="1.0" encoding="UTF-8"?>
<workbook xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main" xmlns:r="http://schemas.openxmlformats.org/officeDocument/2006/relationships">
  <sheets><sheet name="Sales" sheetId="1" r:id="rId1"/></sheets>
</workbook>`
  );
  zip.file(
    "xl/_rels/workbook.xml.rels",
    `<?xml version="1.0" encoding="UTF-8"?>
<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships">
  <Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/worksheet" Target="worksheets/sheet1.xml"/>
</Relationships>`
  );
  zip.file(
    "xl/sharedStrings.xml",
    `<?xml version="1.0" encoding="UTF-8"?>
<sst xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main">
  <si><t>Region</t></si>
  <si><t>Revenue</t></si>
  <si><t>North</t></si>
  <si><t>South</t></si>
</sst>`
  );
  zip.file(
    "xl/worksheets/sheet1.xml",
    `<?xml version="1.0" encoding="UTF-8"?>
<worksheet xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main">
  <sheetData>
    <row r="1"><c r="A1" t="s"><v>0</v></c><c r="B1" t="s"><v>1</v></c></row>
    <row r="2"><c r="A2" t="s"><v>2</v></c><c r="B2"><v>100</v></c></row>
    <row r="3"><c r="A3" t="s"><v>2</v></c><c r="B3"><v>250</v></c></row>
    <row r="4"><c r="A4" t="s"><v>3</v></c><c r="B4"><v>150</v></c></row>
  </sheetData>
</worksheet>`
  );
  return zip.generateAsync({ type: "nodebuffer" });
}

async function buildSampleFolderZip(): Promise<Buffer> {
  const zip = new JSZip();
  zip.file("my-app/src/index.ts", "export function greet(name: string) {\n  return `Hello ${name}`;\n}\n");
  zip.file("my-app/node_modules/pkg/index.js", "module.exports = {};");
  zip.file("my-app/.git/HEAD", "ref: refs/heads/main");
  zip.file("my-app/README.md", "# My App\nSample project");
  return zip.generateAsync({ type: "nodebuffer" });
}

describe("Phase 1: Chat Workspace Files, Folder/ZIP Ingestion & AI File Tools", () => {
  let tmpDir: string;
  const prevDir = process.env.PAGEWISE_DATA_DIR;
  const sessionId = "sess_ws_1";
  const session2Id = "sess_ws_2";
  const projectId = "proj_ws_1";

  beforeEach(() => {
    tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), "pw-ws-files-"));
    process.env.PAGEWISE_DATA_DIR = tmpDir;
    resetDbForTests();

    const db = getDb();
    const now = Date.now();
    db.insert(schema.chatProjects)
      .values({
        id: projectId,
        name: "Claude v2 Project",
        createdAt: now,
        updatedAt: now,
      })
      .run();
    db.insert(schema.chatSessions)
      .values([
        {
          id: sessionId,
          kind: "standalone",
          projectId,
          title: "Session 1",
          mode: "general",
          createdAt: now,
          updatedAt: now,
        },
        {
          id: session2Id,
          kind: "standalone",
          projectId,
          title: "Session 2",
          mode: "general",
          createdAt: now + 1,
          updatedAt: now + 1,
        },
      ])
      .run();
  });

  afterEach(() => {
    resetDbForTests();
    fs.rmSync(tmpDir, { recursive: true, force: true });
    if (prevDir === undefined) delete process.env.PAGEWISE_DATA_DIR;
    else process.env.PAGEWISE_DATA_DIR = prevDir;
  });

  it("ingests folders/ZIPs (filtering ignored paths), XLSX, CSV, IPYNB and runs AI Workspace File Tools", async () => {
    const zipBuf = await buildSampleFolderZip();
    const xlsxBuf = await buildSampleXlsxBuffer();
    const ipynbBuf = Buffer.from(
      JSON.stringify({
        cells: [
          { cell_type: "markdown", source: ["# Notebook Title\n"] },
          { cell_type: "code", source: ["print(42)\n"], outputs: [{ text: ["42\n"] }] },
        ],
      }),
      "utf8"
    );

    const res = await ingestWorkspaceFiles({
      sessionId,
      files: [
        { buffer: zipBuf, originalName: "my-app.zip", mimeType: "application/zip" },
        { buffer: xlsxBuf, originalName: "sales.xlsx", relativePath: "data/sales.xlsx" },
        { buffer: ipynbBuf, originalName: "analysis.ipynb", relativePath: "notebooks/analysis.ipynb" },
      ],
    });

    const paths = res.uploaded.map((f) => f.relativePath).sort();
    expect(paths).toEqual([
      "data/sales.xlsx",
      "my-app/README.md",
      "my-app/src/index.ts",
      "notebooks/analysis.ipynb",
    ]);

    const tools = buildWorkspaceFileTools({ sessionId, projectId, locale: "en" });

    // 1. list_workspace_files
    const listed = (await tools.list_workspace_files.execute!(
      { directory: "my-app" },
      { toolCallId: "tc1", messages: [], context: {} }
    )) as { ok: boolean; count: number; files: Array<{ path: string }> };
    expect(listed.ok).toBe(true);
    expect(listed.count).toBe(2);

    // 2. search_workspace_files
    const searched = (await tools.search_workspace_files.execute!(
      { query: "greet", isRegex: false, maxResults: 10 },
      { toolCallId: "tc2", messages: [], context: {} }
    )) as { ok: boolean; hits: Array<{ path: string; line: number }> };
    expect(searched.ok).toBe(true);
    expect(searched.hits[0]?.path).toBe("my-app/src/index.ts");
    expect(searched.hits[0]?.line).toBe(1);

    // 3. read_workspace_file on ipynb
    const readNb = (await tools.read_workspace_file.execute!(
      { path: "notebooks/analysis.ipynb" },
      { toolCallId: "tc3", messages: [], context: {} }
    )) as { ok: boolean; content: string };
    expect(readNb.ok).toBe(true);
    expect(readNb.content).toContain("Notebook Title");
    expect(readNb.content).toContain("print(42)");

    // 4. inspect_spreadsheet on XLSX with groupBy
    const stats = (await tools.inspect_spreadsheet.execute!(
      {
        path: "data/sales.xlsx",
        sheet: "Sales",
        groupByColumn: "Region",
        aggregateColumn: "Revenue",
      },
      { toolCallId: "tc4", messages: [], context: {} }
    )) as {
      ok: boolean;
      rowCount: number;
      groups?: Array<{ key: string; count: number; sum?: number }>;
    };
    expect(stats.ok).toBe(true);
    expect(stats.rowCount).toBe(3);
    expect(stats.groups).toEqual([
      { key: "North", count: 2, sum: 350, avg: 175 },
      { key: "South", count: 1, sum: 150, avg: 150 },
    ]);

    // 5. Manifest prompt includes paths
    const manifest = buildWorkspaceManifestPrompt(
      listWorkspaceFilesForContext({ sessionId, projectId }),
      "vi"
    );
    expect(manifest).toContain("data/sales.xlsx");
    expect(manifest).toContain("my-app/src/index.ts");
  });

  it("shares pinned files across sessions in the same Project and cleans up on delete", async () => {
    const { uploaded } = await ingestWorkspaceFiles({
      sessionId,
      files: [
        {
          buffer: Buffer.from("col1,col2\na,10\nb,20\n", "utf8"),
          originalName: "metrics.csv",
          relativePath: "reports/metrics.csv",
        },
      ],
    });
    expect(uploaded).toHaveLength(1);

    const pinned = pinWorkspaceFileToProject(uploaded[0].id, projectId);
    expect(pinned?.scope).toBe("project");

    // Session 2 in the same project inherits the pinned file
    const sess2Files = listWorkspaceFilesForContext({
      sessionId: session2Id,
      projectId,
    });
    expect(sess2Files).toHaveLength(1);
    expect(sess2Files[0].relativePath).toBe("reports/metrics.csv");
    expect(sess2Files[0].scope).toBe("project");

    // Deleting session 1 cleanup must not break pinned project file
    cleanupWorkspaceFilesForDeletedSession(sessionId);
    expect(deleteWorkspaceFile(pinned!.id)).toBe(true);
  });
});
