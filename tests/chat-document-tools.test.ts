import { describe, it, expect, beforeEach, afterEach } from "vitest";
import fs from "fs";
import os from "os";
import path from "path";
import { getDb, resetDbForTests, schema } from "@/db";
import { ingestDocument } from "@/lib/adapters";
import {
  buildActivePageContextBlock,
  buildPinnedContextBlock,
} from "@/features/chat/document-context";
import { buildDocumentReadTools } from "@/features/chat/document-tools";

describe("Phase 2: Live Page Context Sync, @mention Pins & Agentic Document Tools", () => {
  let tmpDir: string;
  let docId: string;
  let tocJson: string;
  let totalUnits: number;
  let noteId: string;
  let hlId: string;

  beforeEach(async () => {
    tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), "pagewise-p2-doc-"));
    process.env.PAGEWISE_DATA_DIR = tmpDir;
    resetDbForTests();

    const md = [
      "# Deep Learning Guide",
      "",
      "## Chapter 1: Perceptrons",
      "A perceptron computes a weighted sum of inputs and applies a step activation.",
      "",
      "## Chapter 2: Backpropagation",
      "Backpropagation applies the chain rule to compute gradients efficiently.",
      "",
      "## Chapter 3: Transformers",
      "Self-attention lets each token attend to all other tokens in parallel.",
    ].join("\n");

    const doc = await ingestDocument({
      buffer: Buffer.from(md, "utf8"),
      fileName: "dl-guide.md",
    });
    docId = doc.id;
    const db = getDb();
    const row = db
      .select()
      .from(schema.documents)
      .all()
      .find((d) => d.id === docId)!;
    tocJson = row.tocJson;
    totalUnits = row.totalUnits;

    const now = Date.now();
    noteId = "note_p2_1";
    db.insert(schema.notes)
      .values({
        id: noteId,
        documentId: docId,
        title: "Chain rule intuition",
        content: "Remember dL/dw = dL/dy * dy/dw.",
        category: "key_idea",
        unitIndex: 2,
        unitLabel: "Section 2",
        isPinned: 0,
        sourceType: "manual",
        createdAt: now,
        updatedAt: now,
      })
      .run();

    hlId = "hl_p2_1";
    db.insert(schema.highlights)
      .values({
        id: hlId,
        documentId: docId,
        color: "yellow",
        selectedText: "Backpropagation applies the chain rule",
        note: "Key exam formula",
        unitIndex: Math.min(2, totalUnits),
        unitLabel: `Section ${Math.min(2, totalUnits)}`,
        locatorJson: "{}",
        createdAt: now,
        updatedAt: now,
      })
      .run();
  });

  afterEach(() => {
    resetDbForTests();
    fs.rmSync(tmpDir, { recursive: true, force: true });
  });

  it("injects live current-page context and highlights even in whole-book scope", () => {
    const unitIdx = Math.min(2, totalUnits);
    const res = buildActivePageContextBlock({
      documentId: docId,
      currentUnit: unitIdx,
      totalUnits,
      tocJson,
      scope: "book",
      locale: "en",
    });
    expect(res.block).toContain("CURRENT READER POSITION");
    expect(res.block).toContain("Backpropagation applies the chain rule");
    expect(res.block).toContain("Key exam formula");
    expect(res.citation?.unitIndex).toBe(unitIdx);
  });

  it("resolves @mention pinned units, notes, and highlights cleanly", () => {
    const res = buildPinnedContextBlock({
      documentId: docId,
      pinnedContexts: [
        { id: "unit:1", kind: "unit", label: "Unit 1", unitIndex: 1 },
        { id: `note:${noteId}`, kind: "note", label: "Chain rule intuition", refId: noteId },
        { id: `hl:${hlId}`, kind: "highlight", label: "HL", refId: hlId },
      ],
      locale: "en",
    });
    expect(res.block).toContain("USER-PINNED CONTEXTS");
    expect(res.block).toContain("dL/dw = dL/dy * dy/dw");
    expect(res.block).toContain("Backpropagation applies the chain rule");
    expect(res.citations.length).toBeGreaterThanOrEqual(1);
  });

  it("executes all read & navigate agentic document tools accurately", async () => {
    const tools = buildDocumentReadTools({
      documentId: docId,
      totalUnits,
      tocJson,
      locale: "en",
    });

    const runTool = async (name: string, input: Record<string, unknown>) => {
      // eslint-disable-next-line @typescript-eslint/no-explicit-any
      const t = (tools as any)[name];
      return t.execute(input, { toolCallId: "tc_1", messages: [] });
    };

    const unitsRes = await runTool("read_document_units", {
      startUnit: 1,
      endUnit: Math.min(2, totalUnits),
    });
    expect(unitsRes.ok).toBe(true);
    expect(unitsRes.units.length).toBeGreaterThanOrEqual(1);

    const exactRes = await runTool("search_document_exact", {
      query: "Self-attention",
      maxHits: 5,
    });
    expect(exactRes.ok).toBe(true);
    expect(exactRes.totalMatches).toBeGreaterThanOrEqual(1);

    const outlineRes = await runTool("get_document_outline", {});
    expect(outlineRes.ok).toBe(true);
    expect(outlineRes.totalUnits).toBe(totalUnits);

    const annRes = await runTool("read_user_annotations", { kind: "all" });
    expect(annRes.ok).toBe(true);
    expect(annRes.notes).toHaveLength(1);
    expect(annRes.highlights).toHaveLength(1);

    const navRes = await runTool("navigate_viewer_to_passage", {
      unitIndex: 1,
      exactQuote: "weighted sum",
      reason: "Show definition",
    });
    expect(navRes.ok).toBe(true);
    expect(navRes.__pwViewerNavigate.unitIndex).toBe(1);
    expect(navRes.__pwViewerNavigate.snippet).toBe("weighted sum");
  });
});
