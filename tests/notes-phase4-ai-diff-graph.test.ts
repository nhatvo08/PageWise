import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { getDb, resetDbForTests, schema } from "@/db";
import {
  buildVaultGraph,
  computeLineDiff,
  createNote,
  createNoteSchema,
  ForceGraphSimulation,
  noteAiSchema,
  runNoteAiAction,
  summarizeLineDiff,
} from "@/features/notes/server";
import { ApiError } from "@/shared/api/route-handler";

describe("Phase 4 — Line Diff, Selection AI & Graph Engine", () => {
  let tmpDir = "";

  beforeEach(() => {
    tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), "pagewise-phase4-"));
    process.env.PAGEWISE_DATA_DIR = tmpDir;
    resetDbForTests();
    getDb();
  });

  afterEach(() => {
    resetDbForTests();
    if (tmpDir && fs.existsSync(tmpDir)) {
      fs.rmSync(tmpDir, { recursive: true, force: true });
    }
  });

  it("computes accurate LCS line diffs and summaries including CRLF and large fallback", () => {
    expect(computeLineDiff("", "")).toEqual([]);

    const addedOnly = computeLineDiff("", "Line 1\nLine 2");
    expect(summarizeLineDiff(addedOnly)).toEqual({
      added: 2,
      removed: 0,
      unchanged: 0,
    });

    const removedOnly = computeLineDiff("Line 1\r\nLine 2", "");
    expect(summarizeLineDiff(removedOnly)).toEqual({
      added: 0,
      removed: 2,
      unchanged: 0,
    });

    const diff = computeLineDiff(
      "Header\nOld line\nShared\nFooter",
      "Header\nNew line A\nNew line B\nShared\nFooter"
    );
    expect(diff).toEqual([
      { kind: "unchanged", text: "Header" },
      { kind: "removed", text: "Old line" },
      { kind: "added", text: "New line A" },
      { kind: "added", text: "New line B" },
      { kind: "unchanged", text: "Shared" },
      { kind: "unchanged", text: "Footer" },
    ]);
    expect(summarizeLineDiff(diff)).toEqual({
      added: 2,
      removed: 1,
      unchanged: 3,
    });

    // Large fallback (> 500 middle lines) still preserves common prefix/suffix cleanly
    const bigA = [
      "PREFIX",
      ...Array.from({ length: 520 }, (_, i) => `old-${i}`),
      "SUFFIX",
    ].join("\n");
    const bigB = [
      "PREFIX",
      ...Array.from({ length: 520 }, (_, i) => `new-${i}`),
      "SUFFIX",
    ].join("\n");
    const bigDiff = computeLineDiff(bigA, bigB);
    expect(bigDiff[0]).toEqual({ kind: "unchanged", text: "PREFIX" });
    expect(bigDiff[bigDiff.length - 1]).toEqual({
      kind: "unchanged",
      text: "SUFFIX",
    });
    expect(summarizeLineDiff(bigDiff)).toEqual({
      added: 520,
      removed: 520,
      unchanged: 2,
    });
  });

  it("validates selection AI schema actions and rejects empty selectedText", async () => {
    const parsed = noteAiSchema.parse({
      action: "explain_selection",
      selectedText: "Gradient descent minimizes loss.",
      title: "ML Basics",
      locale: "en",
    });
    expect(parsed.action).toBe("explain_selection");
    expect(parsed.selectedText).toBe("Gradient descent minimizes loss.");

    const emptyParsed = noteAiSchema.parse({
      action: "rewrite_selection",
      selectedText: "   ",
      locale: "en",
    });
    await expect(runNoteAiAction(emptyParsed)).rejects.toThrow(ApiError);
    await expect(runNoteAiAction(emptyParsed)).rejects.toMatchObject({
      status: 400,
    });
  });

  it("deduplicates overlapping wikilink + embed and mutual edges in buildVaultGraph", () => {
    const db = getDb();
    const now = Date.now();
    db.insert(schema.documents)
      .values({
        id: "doc-graph-1",
        title: "Linear Algebra",
        fileType: "md",
        fileName: "linear.md",
        filePath: "linear.md",
        fileSize: 100,
        createdAt: now,
        lastOpenedAt: now,
      })
      .run();

    const noteA = createNote(
      createNoteSchema.parse({
        title: "Note Alpha",
        documentId: "doc-graph-1",
        content:
          "Links to [[Note Beta]] and embeds ![[Note Beta]] and cites [[doc:doc-graph-1]].",
      })
    );
    const noteB = createNote(
      createNoteSchema.parse({
        title: "Note Beta",
        content: "Links back to [[Note Alpha]].",
      })
    );

    const graph = buildVaultGraph({
      includeDocuments: true,
      includeTags: false,
      includeGhosts: false,
    });

    // Only ONE edge between Note Alpha and Note Beta (wikilink takes priority over embed)
    const abEdges = graph.edges.filter(
      (e) =>
        (e.source === `note:${noteA.id}` && e.target === `note:${noteB.id}`) ||
        (e.source === `note:${noteB.id}` && e.target === `note:${noteA.id}`)
    );
    expect(abEdges).toHaveLength(1);
    expect(abEdges[0].type).toBe("wikilink");

    // Only ONE edge between Note Alpha and doc-graph-1 (doc_attach takes priority over doc_ref)
    const docEdges = graph.edges.filter(
      (e) =>
        (e.source === `note:${noteA.id}` && e.target === "doc:doc-graph-1") ||
        (e.source === "doc:doc-graph-1" && e.target === `note:${noteA.id}`)
    );
    expect(docEdges).toHaveLength(1);
    expect(docEdges[0].type).toBe("doc_attach");

    // Accurate degrees (not double-counted)
    const nodeA = graph.nodes.find((n) => n.id === `note:${noteA.id}`)!;
    const nodeB = graph.nodes.find((n) => n.id === `note:${noteB.id}`)!;
    expect(nodeA.degree).toBe(2); // 1 to Note Beta + 1 to doc-graph-1
    expect(nodeB.degree).toBe(1); // 1 to Note Alpha
  });

  it("performs warm updates in ForceGraphSimulation without resetting positions or exploding alpha", () => {
    const initialData = {
      nodes: [
        { id: "note:1", type: "note" as const, label: "One", degree: 1 },
        { id: "note:2", type: "note" as const, label: "Two", degree: 1 },
      ],
      edges: [{ source: "note:1", target: "note:2", type: "wikilink" as const }],
    };

    const sim = new ForceGraphSimulation(initialData);
    sim.nodes[0].x = 42;
    sim.nodes[0].y = -18;
    sim.alpha = 0.01;

    // Metadata-only update (renamed label, same topology)
    sim.setData({
      nodes: [
        { id: "note:1", type: "note" as const, label: "One Renamed", degree: 1 },
        { id: "note:2", type: "note" as const, label: "Two", degree: 1 },
      ],
      edges: [{ source: "note:1", target: "note:2", type: "wikilink" as const }],
    });
    expect(sim.nodes[0].x).toBe(42);
    expect(sim.nodes[0].y).toBe(-18);
    expect(sim.alpha).toBeLessThan(0.15);

    // Warm topology addition (one new neighbor node)
    sim.alpha = 0.01;
    sim.setData({
      nodes: [
        { id: "note:1", type: "note" as const, label: "One Renamed", degree: 2 },
        { id: "note:2", type: "note" as const, label: "Two", degree: 1 },
        { id: "note:3", type: "note" as const, label: "Three", degree: 1 },
      ],
      edges: [
        { source: "note:1", target: "note:2", type: "wikilink" as const },
        { source: "note:1", target: "note:3", type: "wikilink" as const },
      ],
    });
    expect(sim.nodes[0].x).toBe(42);
    expect(sim.nodes[0].y).toBe(-18);
    expect(sim.alpha).toBeLessThan(0.5);
    // New node spawns close to its connected neighbor note:1
    const node3 = sim.nodes.find((n) => n.id === "note:3")!;
    expect(Math.abs(node3.x - 42)).toBeLessThanOrEqual(20);
    expect(Math.abs(node3.y - -18)).toBeLessThanOrEqual(20);
  });
});
