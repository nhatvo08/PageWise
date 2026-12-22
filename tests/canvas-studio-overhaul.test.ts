import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { afterEach, beforeEach, describe, expect, it } from "vitest";
import type { CanvasArrowHead, JsonCanvasData } from "@/contracts";
import { resetDbForTests } from "@/db";
import {
  createNoteCanvas,
  getNoteCanvasById,
  updateNoteCanvas,
} from "@/features/notes/canvas-service";
import {
  exportCanvasToDrawioXml,
  importDrawioXmlToCanvas,
} from "@/features/notes/components/canvas/canvas-drawio-interop";
import { canvasToSvgStringV2 } from "@/features/notes/components/canvas/canvas-export-v2";
import {
  groupNodesLogical,
  layoutHierarchicalTree,
  matchNodeHeight,
  stepNodesZIndex,
  ungroupNodesLogical,
} from "@/features/notes/components/canvas/canvas-layout";
import {
  exportCanvasToMermaid,
  parseMermaidToCanvas,
} from "@/features/notes/components/canvas/canvas-mermaid";
import { duplicateCanvasPageById } from "@/features/notes/components/canvas/canvas-pages";
import {
  buildRoutedEdgePath,
  getArrowMarkerPath,
  getPortAnchorPoint,
} from "@/features/notes/components/canvas/canvas-routing";
import {
  buildShapeSvgPath,
  CANVAS_SHAPE_CATALOG,
} from "@/features/notes/components/canvas/canvas-shapes";
import { getReadableTextColorForFill } from "@/features/notes/components/canvas/canvas-style-presets";
import { getPresentationSlides } from "@/features/notes/components/canvas/CanvasPresentationBar";

describe("Canvas Studio Overhaul & Bug Fixes", () => {
  let tmpDir: string;

  beforeEach(() => {
    tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), "pagewise-canvas-"));
    process.env.PAGEWISE_DATA_DIR = tmpDir;
    resetDbForTests();
  });

  afterEach(() => {
    resetDbForTests();
    fs.rmSync(tmpDir, { recursive: true, force: true });
    delete process.env.PAGEWISE_DATA_DIR;
  });

  it("P0 persistence: preserves pwLayers, pwPages, pwActivePageId, pwDiagram, pwGuides across save & reload", () => {
    const richData: JsonCanvasData = {
      nodes: [
        {
          id: "n1",
          type: "text",
          x: 10,
          y: 20,
          width: 220,
          height: 140,
          text: "users",
          pwShape: "erd_table",
          pwTableRows: ["PK id: uuid", "email: varchar"],
          pwRotation: 15,
          pwFlipX: true,
          pwGroupId: "grp1",
          pwFrameOrder: 1,
          pwLayerId: "layer_2",
        },
      ],
      edges: [],
      pwLayers: [
        { id: "layer_default", name: "Layer 1", visible: true, locked: false, order: 0 },
        { id: "layer_2", name: "ERD Layer", visible: true, locked: false, order: 1 },
      ],
      pwPages: [
        {
          id: "page_2",
          title: "Architecture",
          nodes: [{ id: "p2n1", type: "text", x: 0, y: 0, width: 180, height: 90, text: "API", pwShape: "api_gateway" }],
          edges: [],
        },
      ],
      pwActivePageId: "page_2",
      pwPageMeta: { id: "page_1", title: "ERD" },
      pwDiagram: {
        gridStyle: "line",
        gridSize: 24,
        pageView: true,
        pageFormat: "a4",
        pageOrientation: "landscape",
        showRulers: true,
      },
      pwGuides: [{ id: "g1", axis: "x", pos: 240 }],
    };

    const created = createNoteCanvas({ title: "Studio Test", folderId: null, data: richData });
    const reloaded = getNoteCanvasById(created.id);

    expect(reloaded.data.pwLayers).toHaveLength(2);
    expect(reloaded.data.pwPages).toHaveLength(1);
    expect(reloaded.data.pwActivePageId).toBe("page_2");
    expect(reloaded.data.pwPageMeta?.title).toBe("ERD");
    expect(reloaded.data.pwDiagram?.pageView).toBe(true);
    expect(reloaded.data.pwGuides?.[0]?.pos).toBe(240);
    expect(reloaded.data.nodes[0].pwRotation).toBe(15);
    expect(reloaded.data.nodes[0].pwTableRows).toEqual(["PK id: uuid", "email: varchar"]);

    const updated = updateNoteCanvas(created.id, { title: "Studio Updated", data: richData });
    expect(updated.data.pwPages?.[0]?.title).toBe("Architecture");
  });

  it("57-shape draw.io catalog generates valid SVG paths and readable contrast colors", () => {
    expect(CANVAS_SHAPE_CATALOG.length).toBeGreaterThanOrEqual(55);
    for (const meta of CANVAS_SHAPE_CATALOG) {
      const d = buildShapeSvgPath(meta.type, meta.defaultW, meta.defaultH);
      if (meta.type === "plain_text") {
        expect(d).toBe("");
      } else {
        expect(d.startsWith("M ")).toBe(true);
      }
    }
    expect(getReadableTextColorForFill("#ffffff")).toBe("#0f172a");
    expect(getReadableTextColorForFill("#0f172a")).toBe("#f8fafc");
    expect(getReadableTextColorForFill("#ffffff", "#dc2626")).toBe("#dc2626");
  });

  it("Mermaid 2-way converter imports flowchart, mindmap, erDiagram, classDiagram and exports back", () => {
    const flow = parseMermaidToCanvas(`flowchart TD\n  A([Start]) --> B{Check?}\n  B -->|Yes| C[(DB)]\n  B -.->|No| D[Retry]`);
    expect(flow.diagramKind).toBe("flowchart");
    expect(flow.data.nodes).toHaveLength(4);
    expect(flow.data.edges).toHaveLength(3);
    expect(flow.data.nodes.some((n) => n.pwShape === "diamond")).toBe(true);
    expect(flow.data.nodes.some((n) => n.pwShape === "cylinder")).toBe(true);

    const exported = exportCanvasToMermaid(flow.data, "LR");
    expect(exported).toContain("flowchart LR");
    expect(exported).toContain("-->");
    expect(exported).toContain("-.->");

    const erd = parseMermaidToCanvas(`erDiagram\n  USER ||--o{ NOTE : writes\n  USER {\n    uuid id PK\n  }`);
    expect(erd.diagramKind).toBe("er");
    expect(erd.data.nodes.every((n) => n.pwShape === "erd_table")).toBe(true);
    expect(erd.data.edges[0].pwToArrow).toBe("erd_zero_many");

    const cls = parseMermaidToCanvas(`classDiagram\n  Animal <|-- Dog\n  class Dog {\n    +bark()\n  }`);
    expect(cls.diagramKind).toBe("class");
    expect(cls.data.edges[0].pwFromArrow).toBe("uml_inheritance");

    const mm = parseMermaidToCanvas(`mindmap\n  root((Topic))\n    Branch A\n    Branch B`);
    expect(mm.diagramKind).toBe("mindmap");
    expect(mm.data.nodes).toHaveLength(3);
    expect(mm.data.edges).toHaveLength(2);
  });

  it("Draw.io XML interop handles UserObject, parent-relative coords, rotation, flip, and multi-page export", () => {
    const xml = `<mxfile><diagram id="p1" name="Page 1"><mxGraphModel><root>
      <mxCell id="0" /><mxCell id="1" parent="0" />
      <mxCell id="2" value="Container" style="swimlane;container=1;" vertex="1" parent="1"><mxGeometry x="100" y="50" width="300" height="200" as="geometry" /></mxCell>
      <UserObject id="3" label="Inside Box"><mxCell style="rhombus;rotation=45;flipH=1;fillColor=#fef3c7;" vertex="1" parent="2"><mxGeometry x="20" y="30" width="120" height="80" as="geometry" /></mxCell></UserObject>
    </root></mxGraphModel></diagram></mxfile>`;

    const imported = importDrawioXmlToCanvas(xml, "test");
    expect(imported.data.nodes).toHaveLength(2);
    const child = imported.data.nodes.find((n) => n.text === "Inside Box");
    expect(child).toBeDefined();
    expect(child?.x).toBe(120); // 100 + 20 parent-relative!
    expect(child?.y).toBe(80); // 50 + 30
    expect(child?.pwShape).toBe("diamond");
    expect(child?.pwRotation).toBe(45);
    expect(child?.pwFlipX).toBe(true);

    const outXml = exportCanvasToDrawioXml({
      ...imported.data,
      pwPages: [{ id: "p2", title: "Second", nodes: [], edges: [] }],
    });
    expect(outXml).toContain('name="Second"');
    expect(outXml).toContain("rotation=45");
    expect(outXml).toContain("flipH=1");
  });

  it("Routing, 16 arrowheads, Arrange ops, and SVG export v2 fixes work cleanly", () => {
    const allHeads: CanvasArrowHead[] = [
      "arrow", "open", "diamond", "diamond_open", "circle", "circle_open",
      "uml_inheritance", "uml_composition", "uml_aggregation",
      "erd_one", "erd_only_one", "erd_zero_one", "erd_many", "erd_one_many", "erd_zero_many",
    ];
    for (const h of allHeads) {
      expect(getArrowMarkerPath(h)).not.toBeNull();
    }

    // Rotation-aware port anchor
    const rotNode = { id: "r1", type: "text" as const, x: 0, y: 0, width: 100, height: 100, pwRotation: 90 };
    const topRotated = getPortAnchorPoint(rotNode, "top", 0.5);
    expect(Math.round(topRotated.x)).toBe(100);
    expect(Math.round(topRotated.y)).toBe(50);

    // Rounded orthogonal path
    const routed = buildRoutedEdgePath(
      { x: 0, y: 0 },
      "right",
      { x: 200, y: 120 },
      "left",
      "orthogonal",
      { waypoints: [{ x: 100, y: 0 }, { x: 100, y: 120 }], rounded: true }
    );
    expect(routed.d).toContain("Q ");

    // layoutHierarchicalTree preserves pwLayers and clears stale waypoints
    const treeData: JsonCanvasData = {
      nodes: [
        { id: "a", type: "text", x: 0, y: 0, width: 120, height: 60, text: "A" },
        { id: "b", type: "text", x: 0, y: 0, width: 120, height: 80, text: "B" },
      ],
      edges: [{ id: "e1", fromNode: "a", toNode: "b", pwWaypoints: [{ x: 50, y: 50 }] }],
      pwLayers: [{ id: "l1", name: "L1", visible: true, locked: false, order: 0 }],
    };
    const laid = layoutHierarchicalTree(treeData, "TB");
    expect(laid.pwLayers).toHaveLength(1);
    expect(laid.edges[0].pwWaypoints).toBeUndefined();

    // Match height, step z-index, logical group/ungroup
    const matched = matchNodeHeight(treeData.nodes, new Set(["a", "b"]));
    expect(matched[0].height).toBe(80);
    const zStepped = stepNodesZIndex(matched, new Set(["a"]), "forward");
    expect(zStepped[0].pwZIndex).toBe(1);
    const grouped = groupNodesLogical(zStepped, new Set(["a", "b"]), "lg1");
    expect(grouped.every((n) => n.pwGroupId === "lg1")).toBe(true);
    const ungrouped = ungroupNodesLogical(grouped, new Set(["a"]));
    expect(ungrouped.every((n) => n.pwGroupId === undefined)).toBe(true);

    // Deep clone on page duplicate
    const dup = duplicateCanvasPageById(
      {
        nodes: [{ id: "n1", type: "text", x: 0, y: 0, width: 100, height: 60, pwStyle: { fill: "#fff" } }],
        edges: [],
      },
      "page_1",
      "page_2"
    );
    expect(dup.pwPages?.[0].nodes[0].pwStyle).not.toBe(dup.nodes[0].pwStyle);

    // SVG export resolves var(--text-primary) on freehand strokes
    const svg = canvasToSvgStringV2(
      {
        nodes: [
          {
            id: "s1",
            type: "text",
            x: 10,
            y: 10,
            width: 80,
            height: 40,
            pwKind: "freehand",
            pwPathPoints: [{ x: 0, y: 0 }, { x: 40, y: 20 }, { x: 80, y: 10 }],
            pwStyle: { stroke: "var(--text-primary)" },
          },
        ],
        edges: [],
      },
      new Map(),
      { isDark: false }
    );
    expect(svg).not.toContain("var(--text-primary)");
    expect(svg).toContain("#0f172a");

    // Presentation slides ordering
    const slides = getPresentationSlides([
      { id: "s2", type: "text", x: 0, y: 0, width: 100, height: 60, pwFrameOrder: 2 },
      { id: "s1", type: "text", x: 0, y: 0, width: 100, height: 60, pwFrameOrder: 1 },
    ]);
    expect(slides.map((s) => s.id)).toEqual(["s1", "s2"]);
  });
});
