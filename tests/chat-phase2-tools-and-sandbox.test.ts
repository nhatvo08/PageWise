import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import mammoth from "mammoth";
import JSZip from "jszip";
import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { getDb, resetDbForTests, schema } from "@/db";
import {
  buildAgentResearchTools,
  buildFileGenerationTools,
  buildWorkspaceSandboxTool,
  ingestWorkspaceFiles,
  parseXlsxBuffer,
  resolveGeneratedFile,
} from "@/features/chat/server";
import {
  applyStreamEvent,
  createStreamAccumulator,
  type ChatGeneratedFilePart,
  type ChatTaskPlanPart,
} from "@/features/chat";

describe("Phase 2: File Generation, Workspace JS Sandbox & Research/Memory Tools", () => {
  let tmpDir: string;
  const prevDir = process.env.PAGEWISE_DATA_DIR;
  const sessionId = "sess_p2_1";

  beforeEach(() => {
    tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), "pw-phase2-tools-"));
    process.env.PAGEWISE_DATA_DIR = tmpDir;
    resetDbForTests();

    const db = getDb();
    const now = Date.now();
    db.insert(schema.chatSessions)
      .values({
        id: sessionId,
        kind: "standalone",
        title: "Phase 2 Session",
        mode: "general",
        createdAt: now,
        updatedAt: now,
      })
      .run();
  });

  afterEach(() => {
    resetDbForTests();
    fs.rmSync(tmpDir, { recursive: true, force: true });
    if (prevDir === undefined) delete process.env.PAGEWISE_DATA_DIR;
    else process.env.PAGEWISE_DATA_DIR = prevDir;
  });

  it("generates valid XLSX, DOCX, and ZIP files and blocks path traversal", async () => {
    const tools = buildFileGenerationTools({ locale: "en" });

    // 1. XLSX generation + round-trip parse
    const xlsxRes = (await tools.create_artifact_file.execute!(
      {
        fileName: "quarterly.xlsx",
        format: "xlsx",
        sheets: [
          {
            name: "Q1",
            rows: [
              ["Product", "Sales"],
              ["Alpha", 120],
              ["Beta", 380],
            ],
          },
        ],
      },
      { toolCallId: "g1", messages: [], context: {} }
    )) as { ok: boolean; __pwGeneratedFile: ChatGeneratedFilePart };
    expect(xlsxRes.ok).toBe(true);
    const resolvedXlsx = resolveGeneratedFile(xlsxRes.__pwGeneratedFile.storedFileName);
    expect(resolvedXlsx).not.toBeNull();
    const parsedXlsx = await parseXlsxBuffer(fs.readFileSync(resolvedXlsx!.filePath));
    expect(parsedXlsx.sheets[0]?.name).toBe("Q1");
    expect(parsedXlsx.sheets[0]?.rows[2]).toEqual(["Beta", "380"]);

    // 2. DOCX generation + round-trip mammoth extract
    const docxRes = (await tools.create_artifact_file.execute!(
      {
        fileName: "brief.docx",
        format: "docx",
        title: "Executive Brief",
        content: "## Key Findings\n- **Growth**: 45% YoY\n- Retention improved",
      },
      { toolCallId: "g2", messages: [], context: {} }
    )) as { ok: boolean; __pwGeneratedFile: ChatGeneratedFilePart };
    expect(docxRes.ok).toBe(true);
    const resolvedDocx = resolveGeneratedFile(docxRes.__pwGeneratedFile.storedFileName);
    const extractedDocx = await mammoth.extractRawText({
      buffer: fs.readFileSync(resolvedDocx!.filePath),
    });
    expect(extractedDocx.value).toContain("Executive Brief");
    expect(extractedDocx.value).toContain("Growth");

    // 3. ZIP generation
    const zipRes = (await tools.create_artifact_file.execute!(
      {
        fileName: "bundle.zip",
        format: "zip",
        zipEntries: [
          { path: "src/app.ts", content: "export const x = 1;" },
          { path: "README.md", content: "# Bundle" },
        ],
      },
      { toolCallId: "g3", messages: [], context: {} }
    )) as { ok: boolean; __pwGeneratedFile: ChatGeneratedFilePart };
    expect(zipRes.ok).toBe(true);
    const resolvedZip = resolveGeneratedFile(zipRes.__pwGeneratedFile.storedFileName);
    const loadedZip = await JSZip.loadAsync(fs.readFileSync(resolvedZip!.filePath));
    expect(await loadedZip.file("src/app.ts")?.async("string")).toBe("export const x = 1;");

    // Path traversal blocked
    expect(resolveGeneratedFile("../secret.txt")).toBeNull();
  });

  it("runs Workspace-connected JS Sandbox to read CSV and write downloadable output", async () => {
    await ingestWorkspaceFiles({
      sessionId,
      files: [
        {
          buffer: Buffer.from("item,price\nA,10\nB,25\nC,15\n", "utf8"),
          originalName: "prices.csv",
          relativePath: "data/prices.csv",
        },
      ],
    });

    const tools = buildWorkspaceSandboxTool({ sessionId, locale: "en" });
    const res = (await tools.run_workspace_js.execute!(
      {
        code: `
          const files = workspace.list();
          const rows = workspace.readCsv("data/prices.csv");
          const total = rows.slice(1).reduce((s, r) => s + Number(r[1]), 0);
          const out = workspace.writeOutput("total.json", JSON.stringify({ files, total }));
          console.log("TOTAL=" + total + " OUT=" + out.fileName);
        `,
      },
      { toolCallId: "sb1", messages: [], context: {} }
    )) as {
      ok: boolean;
      stdout: string;
      __pwGeneratedFiles?: ChatGeneratedFilePart[];
    };

    expect(res.ok).toBe(true);
    expect(res.stdout).toContain("TOTAL=50");
    expect(res.__pwGeneratedFiles).toHaveLength(1);
    const saved = resolveGeneratedFile(res.__pwGeneratedFiles![0].storedFileName);
    expect(JSON.parse(fs.readFileSync(saved!.filePath, "utf8"))).toEqual({
      files: ["data/prices.csv"],
      total: 50,
    });
  });

  it("persists long-term memory facts, searches them, and updates task plans in stream accumulator", async () => {
    const tools = buildAgentResearchTools({ locale: "en", allowUrlFetch: false });

    const saved = (await tools.remember_user_fact.execute!(
      { fact: "User prefers concise Vietnamese explanations with code examples." },
      { toolCallId: "m1", messages: [], context: {} }
    )) as { ok: boolean };
    expect(saved.ok).toBe(true);

    const found = (await tools.search_user_memory.execute!(
      { query: "Vietnamese" },
      { toolCallId: "m2", messages: [], context: {} }
    )) as { ok: boolean; count: number; items: Array<{ content: string }> };
    expect(found.ok).toBe(true);
    expect(found.count).toBe(1);
    expect(found.items[0].content).toContain("Vietnamese");

    const plan1 = (await tools.update_task_plan.execute!(
      {
        title: "Research Plan",
        steps: [
          { title: "Step 1", status: "in_progress" },
          { title: "Step 2", status: "pending" },
        ],
      },
      { toolCallId: "p1", messages: [], context: {} }
    )) as { ok: boolean; __pwTaskPlan: ChatTaskPlanPart };

    const plan2 = (await tools.update_task_plan.execute!(
      {
        title: "Research Plan",
        steps: [
          { title: "Step 1", status: "done" },
          { title: "Step 2", status: "done" },
        ],
      },
      { toolCallId: "p2", messages: [], context: {} }
    )) as { ok: boolean; __pwTaskPlan: ChatTaskPlanPart };

    const acc = createStreamAccumulator("tmp-p2");
    applyStreamEvent(acc, { type: "task-plan", part: plan1.__pwTaskPlan });
    applyStreamEvent(acc, { type: "task-plan", part: plan2.__pwTaskPlan });
    const plans = acc.timelineParts.filter((p) => p.type === "task-plan");
    expect(plans).toHaveLength(1);
    expect((plans[0] as ChatTaskPlanPart).steps.every((s) => s.status === "done")).toBe(true);
  });
});
