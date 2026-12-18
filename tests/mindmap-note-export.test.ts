import { describe, expect, it } from "vitest";
import { Text } from "@codemirror/state";
import type { NoteItem } from "@/contracts";
import {
  addChildMindmapNode,
  buildAppendedNoteContent,
  buildSummaryNoteMarkdown,
  buildSummaryNoteProperties,
  buildSummaryNoteTags,
  buildUniqueSummaryNoteTitle,
  convertTreeToJsonCanvas,
  deleteMindmapNode,
  detectFlowchartDirection,
  extractMermaidDomNodeId,
  findMindmapNodeByMatch,
  findSavedNoteForSummary,
  formatSnapshotTimestamp,
  parseMermaidToTree,
  parseSummaryUnitIndex,
  renameMindmapNode,
  replaceMermaidBlockInMarkdown,
  serializeTreeToMermaid,
  toggleFlowchartDirection,
  type SummarySnapshotInput,
} from "@/features/mindmap";
import { noteAiSchema } from "@/features/notes";
import { findMermaidFenceBlocks } from "../src/features/notes/components/editor/cm-mermaid-preview";

const sampleRecord: SummarySnapshotInput = {
  id: "sum_123",
  scopeKey: "unit-4:overview:vi",
  scopeLabel: "Mục 4 · Tổng quan",
  format: "overview",
  summaryMarkdown: "- Ý chính 1\n- Ý chính 2",
  mermaidCode: 'flowchart TD\n  A["Gốc"] --> B["Nhánh 1"]',
  updatedAt: 1734250000000,
};

function makeNote(overrides: Partial<NoteItem> = {}): NoteItem {
  return {
    id: "note_1",
    documentId: "doc_1",
    folderId: null,
    title: "Mục 4 · Tổng quan",
    content: "",
    category: "key_idea",
    tags: [],
    aliases: [],
    properties: {},
    dailyDate: null,
    unitIndex: 4,
    unitLabel: "Mục 4",
    isPinned: false,
    sourceType: "summary",
    createdAt: 1000,
    updatedAt: 1000,
    ...overrides,
  };
}

describe("mindmap note-export helpers", () => {
  it("parses unitIndex from scopeKey", () => {
    expect(parseSummaryUnitIndex("unit-4:overview:vi")).toBe(4);
    expect(parseSummaryUnitIndex("unit-12:glossary:en")).toBe(12);
    expect(parseSummaryUnitIndex("book:overview:vi")).toBeNull();
  });

  it("builds markdown with Mindmap above Summary in both mode", () => {
    const mdVi = buildSummaryNoteMarkdown(sampleRecord, "both", "vi");
    expect(mdVi).toContain("## Sơ đồ tư duy (Mindmap)");
    expect(mdVi).toContain("```mermaid\nflowchart TD");
    expect(mdVi).toContain("## Tóm tắt\n\n- Ý chính 1");
    expect(mdVi.indexOf("## Sơ đồ tư duy (Mindmap)")).toBeLessThan(
      mdVi.indexOf("## Tóm tắt")
    );

    const mdEn = buildSummaryNoteMarkdown(sampleRecord, "both", "en");
    expect(mdEn).toContain("## Mindmap");
    expect(mdEn).toContain("## Summary");
  });

  it("builds markdown for mindmap-only and summary-only modes", () => {
    const mindmapOnly = buildSummaryNoteMarkdown(sampleRecord, "mindmap", "vi");
    expect(mindmapOnly).toMatch(/^## Sơ đồ tư duy \(Mindmap\)\n\n```mermaid\n/);
    expect(mindmapOnly).not.toContain("Ý chính 1");

    const summaryOnly = buildSummaryNoteMarkdown(sampleRecord, "summary", "vi");
    expect(summaryOnly).toBe("- Ý chính 1\n- Ý chính 2");
    expect(summaryOnly).not.toContain("```mermaid");
  });

  it("auto-generates matching tags based on mode and available content", () => {
    expect(buildSummaryNoteTags(sampleRecord, "both")).toEqual([
      "mindmap",
      "summary",
    ]);
    expect(buildSummaryNoteTags(sampleRecord, "mindmap")).toEqual(["mindmap"]);
    expect(buildSummaryNoteTags(sampleRecord, "summary")).toEqual(["summary"]);
    expect(
      buildSummaryNoteTags({ ...sampleRecord, mermaidCode: "   " }, "both")
    ).toEqual(["summary"]);
  });

  it("creates unique snapshot titles with timestamp and sequence suffix on collisions", () => {
    const fixedNow = new Date(2026, 11, 15, 17, 30).getTime();
    const stamp = formatSnapshotTimestamp(fixedNow);
    expect(stamp).toBe("15/12 17:30");

    const first = buildUniqueSummaryNoteTitle(sampleRecord, "both", [], fixedNow);
    expect(first).toBe("Mục 4 · Tổng quan");

    const second = buildUniqueSummaryNoteTitle(
      sampleRecord,
      "both",
      [first],
      fixedNow
    );
    expect(second).toBe(`Mục 4 · Tổng quan (${stamp})`);

    const third = buildUniqueSummaryNoteTitle(
      sampleRecord,
      "both",
      [first, second],
      fixedNow
    );
    expect(third).toBe(`Mục 4 · Tổng quan (${stamp}) #2`);

    const mindmapTitle = buildUniqueSummaryNoteTitle(
      sampleRecord,
      "mindmap",
      [],
      fixedNow
    );
    expect(mindmapTitle).toBe("Mindmap · Mục 4 · Tổng quan");
  });

  it("appends to existing note content with divider, heading, and timestamp", () => {
    const fixedNow = new Date(2026, 11, 15, 17, 30).getTime();
    const appended = buildAppendedNoteContent(
      "Nội dung ghi chú ban đầu.",
      sampleRecord,
      "both",
      "vi",
      fixedNow
    );

    expect(appended).toContain(
      "Nội dung ghi chú ban đầu.\n\n---\n\n### Mục 4 · Tổng quan (15/12 17:30)"
    );
    expect(appended).toContain("```mermaid");
    expect(appended).toContain("- Ý chính 1");

    const appendedMindmapOnly = buildAppendedNoteContent(
      "Ghi chú cũ",
      sampleRecord,
      "mindmap",
      "vi",
      fixedNow
    );
    expect(appendedMindmapOnly).toContain(
      "### Mindmap · Mục 4 · Tổng quan (15/12 17:30)\n\n```mermaid"
    );
    expect(appendedMindmapOnly).not.toContain("## Sơ đồ tư duy");
  });

  it("tracks saved state via note properties and detects stale updatedAt after regenerate", () => {
    const props = buildSummaryNoteProperties(sampleRecord, "both");
    expect(props).toEqual({
      summaryId: "sum_123",
      summaryUpdatedAt: String(sampleRecord.updatedAt),
      summarySaveMode: "both",
    });

    const oldNote = makeNote({
      id: "note_old",
      properties: { summaryId: "sum_123", summaryUpdatedAt: "1000" },
      updatedAt: 2000,
    });
    const matchedNote = makeNote({
      id: "note_match",
      properties: props,
      updatedAt: 3000,
    });

    expect(findSavedNoteForSummary([oldNote, matchedNote], sampleRecord)?.id).toBe(
      "note_match"
    );

    // After regenerating, updatedAt changes -> no longer considered saved
    expect(
      findSavedNoteForSummary([oldNote, matchedNote], {
        ...sampleRecord,
        updatedAt: sampleRecord.updatedAt + 5000,
      })
    ).toBeNull();
  });
});

describe("CodeMirror Live Preview mermaid fence detection", () => {
  it("finds mermaid fenced blocks and ignores other languages or empty fences", () => {
    const doc = Text.of([
      "## Mindmap",
      "",
      "```mermaid",
      "flowchart TD",
      '  A["One"] --> B["Two"]',
      "```",
      "",
      "```ts",
      "const x = 1;",
      "```",
      "",
      "~~~mermaid",
      "graph LR",
      "  X --> Y",
      "~~~",
      "",
      "```mermaid",
      "   ",
      "```",
    ]);

    const blocks = findMermaidFenceBlocks(doc);
    expect(blocks).toHaveLength(2);
    expect(blocks[0].code).toBe('flowchart TD\n  A["One"] --> B["Two"]');
    expect(blocks[1].code).toBe("graph LR\n  X --> Y");
    expect(doc.sliceString(blocks[0].from, blocks[0].to)).toMatch(
      /^```mermaid[\s\S]*```$/
    );
  });
});

describe("mindmap visual tree ops, Canvas converter, and block replacement", () => {
  it("renames, adds children, deletes non-root branches, and serializes back to valid Mermaid", () => {
    const baseCode = [
      "flowchart TD",
      '  A["Kiến trúc"] --> B["Frontend (Mục 2)"]',
      '  A --> C["Backend"]',
    ].join("\n");

    const parsed = parseMermaidToTree(baseCode);
    expect(parsed).not.toBeNull();

    const renamed = renameMindmapNode(parsed!, parsed!.children[0].id, "Giao diện UI");
    const withChild = addChildMindmapNode(renamed, renamed.children[0].id, "React & Next.js");
    const afterDelete = deleteMindmapNode(withChild, withChild.children[1].id);
    // Root node must never be deleted
    const rootAttempt = deleteMindmapNode(afterDelete, afterDelete.id);
    expect(rootAttempt.id).toBe(afterDelete.id);

    const mermaidOut = serializeTreeToMermaid(rootAttempt, "LR");
    expect(mermaidOut).toContain("flowchart LR");
    expect(mermaidOut).toContain('N0["Kiến trúc"]');
    expect(mermaidOut).toContain('N1["Giao diện UI (Mục 2)"]');
    expect(mermaidOut).toContain('N2["React & Next.js"]');
    expect(mermaidOut).not.toContain("Backend");

    // Round-trip re-parse cleanly
    const reparsed = parseMermaidToTree(mermaidOut);
    expect(reparsed?.children).toHaveLength(1);
    expect(reparsed?.children[0].children[0].label).toBe("React & Next.js");
  });

  it("detects and toggles flowchart direction TD <-> LR", () => {
    const td = 'flowchart TD\n  A["Root"] --> B["Child"]';
    expect(detectFlowchartDirection(td)).toBe("TD");
    const lr = toggleFlowchartDirection(td);
    expect(lr.startsWith("flowchart LR")).toBe(true);
    expect(detectFlowchartDirection(lr)).toBe("LR");
    const backToTd = toggleFlowchartDirection(lr);
    expect(backToTd.startsWith("flowchart TD")).toBe(true);
  });

  it("converts a Mindmap tree to JSON Canvas 1.0 preserving doc/unit metadata", () => {
    const parsed = parseMermaidToTree(
      'flowchart TD\n  A["Hệ điều hành"] --> B["Tiến trình (Trang 12)"]\n  A --> C["Bộ nhớ"]'
    );
    expect(parsed).not.toBeNull();

    const canvas = convertTreeToJsonCanvas(parsed!, { documentId: "doc_os" });
    expect(canvas.nodes).toHaveLength(3);
    expect(canvas.edges).toHaveLength(2);

    const rootNode = canvas.nodes.find((n) => n.text?.includes("## Hệ điều hành"));
    const procNode = canvas.nodes.find((n) => n.text?.includes("### Tiến trình"));
    expect(rootNode).toBeDefined();
    expect(procNode).toBeDefined();
    expect(rootNode?.pwDocId).toBe("doc_os");
    expect(procNode?.pwUnitIndex).toBe(12);
    expect(
      canvas.edges.some(
        (e) => e.fromNode === rootNode?.id && e.toNode === procNode?.id
      )
    ).toBe(true);
  });

  it("replaces only the matching mermaid fenced block inside a multi-block note", () => {
    const md = [
      "# Ghi chú",
      "",
      "```mermaid",
      'flowchart TD\n  A["Old"] --> B["One"]',
      "```",
      "",
      "Đoạn văn giữ nguyên.",
      "",
      "```mermaid",
      'flowchart LR\n  X["Other"] --> Y["Two"]',
      "```",
    ].join("\n");

    const updated = replaceMermaidBlockInMarkdown(
      md,
      'flowchart TD\n  A["Old"] --> B["One"]',
      'flowchart LR\n  A["New"] --> B["One"]'
    );
    expect(updated).toContain('A["New"] --> B["One"]');
    expect(updated).toContain("Đoạn văn giữ nguyên.");
    expect(updated).toContain('X["Other"] --> Y["Two"]');
  });

  it("validates new mermaid actions in noteAiSchema", () => {
    const expand = noteAiSchema.parse({
      action: "expand_mermaid_node",
      mermaidCode: 'flowchart TD\n  A["Root"] --> B["Node"]',
      nodeLabel: "Node",
      locale: "vi",
    });
    expect(expand.action).toBe("expand_mermaid_node");
    expect(expand.nodeLabel).toBe("Node");

    const simplify = noteAiSchema.parse({
      action: "simplify_mermaid",
      mermaidCode: 'flowchart TD\n  A["Root"] --> B["Node"]',
    });
    expect(simplify.action).toBe("simplify_mermaid");

    const repair = noteAiSchema.parse({
      action: "repair_mermaid",
      mermaidCode: "flowchart TD\n  A[broken",
      errorMessage: "Parse error",
    });
    expect(repair.action).toBe("repair_mermaid");
  });

  it("maps clicked Mermaid SVG nodes back to parsed tree nodes by DOM id or label", () => {
    expect(extractMermaidDomNodeId("flowchart-Root-0")).toBe("Root");
    expect(extractMermaidDomNodeId("flowchart-A_1-12")).toBe("A_1");
    expect(extractMermaidDomNodeId("unrelated")).toBeNull();

    const tree = parseMermaidToTree(
      [
        "flowchart LR",
        '  Root["Kiến trúc Hệ thống"] --> A1["Bộ nhớ đệm (Mục 3)"]',
        '  A1 --> B1["Redis Cluster"]',
      ].join("\n")
    );
    expect(tree).not.toBeNull();

    const byId = findMindmapNodeByMatch(tree, {
      domId: "flowchart-A1-1",
      rawLabel: "Bộ nhớ đệm (Mục 3)",
    });
    expect(byId?.id).toBe("A1");
    expect(byId?.unitIndex).toBe(3);

    const byLabel = findMindmapNodeByMatch(tree, {
      domId: null,
      rawLabel: "✓ Redis Cluster",
    });
    expect(byLabel?.id).toBe("B1");
    expect(byLabel?.level).toBe(2);
  });
});
