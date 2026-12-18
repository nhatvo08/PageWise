import { describe, it, expect, beforeEach, afterEach } from "vitest";
import fs from "fs";
import os from "os";
import path from "path";
import { resetDbForTests } from "@/db";
import {
  canvasAiSchema,
  createNoteCanvas,
  exportVaultToZip,
  getNoteCanvasById,
  importVaultFromZip,
  jsonCanvasDataSchema,
  listNoteCanvases,
  updateNoteCanvas,
} from "@/features/notes/server";

describe("Canvas schema extensions, persistence, and Obsidian ZIP compatibility", () => {
  let tmpDir: string;

  beforeEach(() => {
    tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), "pagewise-canvas-"));
    process.env.PAGEWISE_DATA_DIR = tmpDir;
    resetDbForTests();
  });

  afterEach(() => {
    resetDbForTests();
    fs.rmSync(tmpDir, { recursive: true, force: true });
  });

  it("validates both legacy JSON Canvas 1.0 and extended PageWise fields", () => {
    const legacy = jsonCanvasDataSchema.parse({
      nodes: [
        { id: "n1", type: "text", x: 10, y: 20, width: 240, height: 120, text: "Hello" },
      ],
      edges: [{ id: "e1", fromNode: "n1", toNode: "n1" }],
    });
    expect(legacy.nodes).toHaveLength(1);

    const extended = jsonCanvasDataSchema.parse({
      nodes: [
        {
          id: "n2",
          type: "text",
          x: 0,
          y: 0,
          width: 280,
          height: 150,
          text: "Locked highlight",
          pwLocked: true,
          pwCollapsed: false,
          pwHighlightId: "hl_123",
          pwHighlightColor: "yellow",
          pwZIndex: 5,
        },
        {
          id: "img1",
          type: "file",
          x: 320,
          y: 0,
          width: 300,
          height: 220,
          file: "diagram.png",
          pwAssetUrl: "/api/notes/assets/diagram.png",
        },
      ],
      edges: [
        {
          id: "e2",
          fromNode: "n2",
          fromSide: "right",
          toNode: "img1",
          toSide: "left",
          fromEnd: "arrow",
          toEnd: "arrow",
          pwPathStyle: "orthogonal",
          pwLineStyle: "dashed",
          label: "illustrates",
        },
      ],
    });
    expect(extended.nodes[0].pwLocked).toBe(true);
    expect(extended.nodes[1].pwAssetUrl).toBe("/api/notes/assets/diagram.png");
    expect(extended.edges[0].pwPathStyle).toBe("orthogonal");
    expect(extended.edges[0].pwLineStyle).toBe("dashed");
  });

  it("validates canvasAiSchema payloads cleanly", () => {
    const parsed = canvasAiSchema.parse({
      action: "synthesize",
      canvasTitle: "Distributed Systems",
      cards: [
        { id: "c1", type: "text", title: "Raft", content: "Leader election" },
        { id: "c2", type: "text", title: "Paxos", content: "Quorum consensus" },
      ],
      locale: "vi",
    });
    expect(parsed.action).toBe("synthesize");
    expect(parsed.cards).toHaveLength(2);

    expect(() =>
      canvasAiSchema.parse({
        action: "expand",
        cards: [],
      })
    ).toThrow();
  });

  it("round-trips extended canvas nodes and edges through DB and Obsidian Vault ZIP", async () => {
    const created = createNoteCanvas({
      title: "Study Board",
      folderId: null,
      data: {
        nodes: [
          {
            id: "card1",
            type: "text",
            x: 40,
            y: 40,
            width: 260,
            height: 150,
            text: "## Core Concept",
            color: "5",
            pwLocked: true,
          },
          {
            id: "card2",
            type: "link",
            x: 380,
            y: 40,
            width: 260,
            height: 140,
            url: "https://example.com",
            label: "Reference",
          },
        ],
        edges: [
          {
            id: "edge1",
            fromNode: "card1",
            fromSide: "right",
            toNode: "card2",
            toSide: "left",
            toEnd: "arrow",
            pwPathStyle: "straight",
            pwLineStyle: "dotted",
            label: "source",
          },
        ],
      },
    });

    const loaded = getNoteCanvasById(created.id);
    expect(loaded.data.nodes[0].pwLocked).toBe(true);
    expect(loaded.data.edges[0].pwPathStyle).toBe("straight");

    const updated = updateNoteCanvas(created.id, {
      title: "Study Board v2",
    });
    expect(updated.title).toBe("Study Board v2");

    const zipBuf = await exportVaultToZip();
    expect(zipBuf.length).toBeGreaterThan(0);

    // Import into a clean DB to verify round-trip
    resetDbForTests();
    const freshTmp = fs.mkdtempSync(path.join(os.tmpdir(), "pagewise-canvas-imp-"));
    process.env.PAGEWISE_DATA_DIR = freshTmp;
    resetDbForTests();
    try {
      const summary = await importVaultFromZip(zipBuf, { conflictMode: "skip" });
      expect(summary.canvasesImported).toBe(1);
      const imported = listNoteCanvases()[0];
      expect(imported.title).toBe("Study Board v2");
      expect(imported.data.edges[0].pwPathStyle).toBe("straight");
      expect(imported.data.edges[0].pwLineStyle).toBe("dotted");
      expect(imported.data.nodes[0].pwLocked).toBe(true);
    } finally {
      resetDbForTests();
      fs.rmSync(freshTmp, { recursive: true, force: true });
    }
  });
});
