import { describe, expect, it } from "vitest";
import type { JsonCanvasData, JsonCanvasNode } from "@/contracts";
import {
  CANVAS_SHAPE_CATALOG,
  CANVAS_SHAPE_CATEGORIES,
} from "@/features/notes/components/canvas/canvas-shape-catalog";
import { buildShapeSvgPath } from "@/features/notes/components/canvas/canvas-shape-paths";
import {
  applyShapeControlDrag,
  getShapeControlHandles,
} from "@/features/notes/components/canvas/canvas-shape-params";
import {
  findNearestConnectionPort,
  getNodeConnectionPorts,
  getRowConnectionPorts,
} from "@/features/notes/components/canvas/engine/constraints";
import {
  findFreePerimeterPort,
  getShapePerimeterPointAtSide,
} from "@/features/notes/components/canvas/engine/perimeter";
import { computeAutosizeNodeDimensions } from "@/features/notes/components/canvas/engine/autosize";
import {
  computeDefaultOrthogonalPoints,
  dragOrthogonalSegmentToWaypoints,
  getOrthogonalSegmentHandles,
  getPortAnchorPoint,
  simplifyOrthogonalPoints,
} from "@/features/notes/components/canvas/canvas-routing";
import {
  findShapeDropTarget,
  replaceNodeShapeInData,
  splitEdgeWithNewShape,
} from "@/features/notes/components/canvas/canvas-drop-helpers";
import { createScratchpadFromSelection } from "@/features/notes/components/canvas/canvas-scratchpad";
import {
  exportCanvasToDrawioXml,
  importDrawioXmlToCanvas,
} from "@/features/notes/components/canvas/canvas-drawio-interop";
import { canvasToSvgStringV2 } from "@/features/notes/components/canvas/canvas-export-v2";
import {
  jsonCanvasEdgeSchema,
  jsonCanvasNodeSchema,
} from "@/features/notes/schemas";

describe("Canvas draw.io parity — Phase 1: True-perimeter ports & orthogonal routing", () => {
  it("projects non-cardinal ports onto the TRUE contour of diamond and ellipse", () => {
    const diamond: JsonCanvasNode = {
      id: "d1",
      type: "text",
      x: 100,
      y: 100,
      width: 200,
      height: 100,
      pwShape: "diamond",
    };
    const pTopRight = getShapePerimeterPointAtSide(diamond, "top", 0.75);
    // On a diamond, top-right offset 0.75 sits strictly INSIDE the bounding box top edge (ly > 0)
    expect(pTopRight.ly).toBeGreaterThan(5);
    expect(pTopRight.lx).toBeGreaterThan(100);
    expect(pTopRight.lx).toBeLessThan(200);

    const ellipse: JsonCanvasNode = {
      id: "e1",
      type: "text",
      x: 0,
      y: 0,
      width: 200,
      height: 100,
      pwShape: "ellipse",
    };
    const ep = getShapePerimeterPointAtSide(ellipse, "top", 0.25);
    // Ellipse arc is strictly below y=0 at x=50
    expect(ep.ly).toBeGreaterThan(5);
    expect(ep.ly).toBeLessThan(20);
  });

  it("generates row-level left/right ports for ERD/UML tables and skips separators", () => {
    const table: JsonCanvasNode = {
      id: "t1",
      type: "text",
      x: 50,
      y: 50,
      width: 220,
      height: 180,
      pwShape: "erd_table",
      pwTableRows: ["PK  id: uuid", "---", "    email: varchar"],
    };
    const rowPorts = getRowConnectionPorts(table);
    expect(rowPorts).toHaveLength(4); // 2 non-divider rows x 2 sides
    expect(rowPorts.every((p) => p.rowIndex === 0 || p.rowIndex === 2)).toBe(true);

    const r0 = getPortAnchorPoint(table, "right", 0.5, 0);
    const r2 = getPortAnchorPoint(table, "right", 0.5, 2);
    expect(r2.y).toBeGreaterThan(r0.y);
  });

  it("supports free Alt-key continuous perimeter snapping and preserves offset", () => {
    const rect: JsonCanvasNode = {
      id: "r1",
      type: "text",
      x: 100,
      y: 100,
      width: 200,
      height: 100,
      pwShape: "rect",
    };
    const free = findFreePerimeterPort(rect, 174, 102);
    expect(free.side).toBe("top");
    expect(free.offset).toBeCloseTo(0.37, 2);

    const snapped = findNearestConnectionPort(rect, 174, 102, "12", { freeAlt: true });
    expect(snapped.offset).toBeCloseTo(0.37, 2);

    const fixed = getNodeConnectionPorts(rect, "12");
    expect(fixed).toHaveLength(12);
  });

  it("computes explicit orthogonal points, segment handles, and shifts segments cleanly", () => {
    const pts = computeDefaultOrthogonalPoints(
      { x: 100, y: 100 },
      "right",
      { x: 300, y: 220 },
      "left"
    );
    expect(pts.length).toBeGreaterThanOrEqual(4);
    const handles = getOrthogonalSegmentHandles(pts);
    expect(handles.length).toBeGreaterThanOrEqual(2);

    const midV = handles.find((h) => h.orientation === "vertical" && h.segIndex > 0 && h.segIndex < pts.length - 1);
    expect(midV).toBeDefined();
    if (midV) {
      const nextWps = dragOrthogonalSegmentToWaypoints(
        pts,
        midV.segIndex,
        midV.orientation,
        240,
        midV.midY
      );
      expect(nextWps.some((p) => p.x === 240)).toBe(true);
    }

    const simplified = simplifyOrthogonalPoints([
      { x: 0, y: 0 },
      { x: 50, y: 0 },
      { x: 100, y: 0 },
      { x: 100, y: 80 },
    ]);
    expect(simplified).toHaveLength(3);
  });
});

describe("Canvas draw.io parity — Phase 2: Interactions", () => {
  it("autosizes text nodes and structured ERD tables to fit content", () => {
    const shortNode: JsonCanvasNode = {
      id: "n1",
      type: "text",
      x: 0,
      y: 0,
      width: 400,
      height: 300,
      text: "Hi",
      pwShape: "rounded",
    };
    const szShort = computeAutosizeNodeDimensions(shortNode);
    expect(szShort.width).toBeLessThan(200);
    expect(szShort.height).toBeLessThan(120);

    const tbl: JsonCanvasNode = {
      id: "t1",
      type: "text",
      x: 0,
      y: 0,
      width: 150,
      height: 80,
      text: "users_accounts",
      pwShape: "erd_table",
      pwTableRows: ["PK  id: uuid", "    very_long_column_name: varchar(255)", "    email: varchar", "    created_at: timestamp"],
    };
    const szTbl = computeAutosizeNodeDimensions(tbl);
    expect(szTbl.width).toBeGreaterThan(220);
    expect(szTbl.height).toBeGreaterThan(120);
  });

  it("supports drop-to-replace shape and drop-to-split connector", () => {
    const data: JsonCanvasData = {
      nodes: [
        { id: "a", type: "text", x: 0, y: 0, width: 160, height: 80, text: "Start", pwShape: "rounded" },
        { id: "b", type: "text", x: 360, y: 0, width: 160, height: 80, text: "End", pwShape: "rounded" },
      ],
      edges: [
        { id: "e1", fromNode: "a", fromSide: "right", toNode: "b", toSide: "left", pwPathStyle: "straight", label: "go" },
      ],
    };

    const nodeHit = findShapeDropTarget(data, 80, 40);
    expect(nodeHit).toEqual({ kind: "node", id: "a" });

    const edgeHit = findShapeDropTarget(data, 260, 40);
    expect(edgeHit).toEqual({ kind: "edge", id: "e1" });

    const replaced = replaceNodeShapeInData(data, "a", "diamond");
    expect(replaced.nodes[0].pwShape).toBe("diamond");
    expect(replaced.nodes[0].text).toBe("Start");
    expect(replaced.edges).toHaveLength(1);

    const split = splitEdgeWithNewShape(data, "e1", "bpmn_gateway_xor", { x: 260, y: 40 }, "layer_default");
    expect(split).not.toBeNull();
    expect(split!.data.nodes).toHaveLength(3);
    expect(split!.data.edges).toHaveLength(2);
    expect(split!.data.edges[0].fromNode).toBe("a");
    expect(split!.data.edges[0].toNode).toBe(split!.newNodeId);
    expect(split!.data.edges[1].fromNode).toBe(split!.newNodeId);
    expect(split!.data.edges[1].toNode).toBe("b");
  });
});

describe("Canvas draw.io parity — Phase 3: Shape diversity, parametric handles, custom blocks & interop", () => {
  it("generates valid SVG paths for all 112+ catalog shapes and 12 categories", () => {
    expect(CANVAS_SHAPE_CATEGORIES.length).toBeGreaterThanOrEqual(12);
    expect(CANVAS_SHAPE_CATALOG.length).toBeGreaterThanOrEqual(110);

    for (const meta of CANVAS_SHAPE_CATALOG) {
      const parsed = jsonCanvasNodeSchema.safeParse({
        id: `n_${meta.type}`,
        type: "text",
        x: 0,
        y: 0,
        width: meta.defaultW,
        height: meta.defaultH,
        pwShape: meta.type,
      });
      expect(parsed.success).toBe(true);

      if (meta.type !== "plain_text") {
        const d = buildShapeSvgPath(meta.type, meta.defaultW, meta.defaultH, 12);
        expect(d.length, `Expected SVG path for ${meta.type}`).toBeGreaterThan(4);
      }
    }
  });

  it("exposes and updates orange diamond parametric handles", () => {
    const cases: Array<{ shape: JsonCanvasNode["pwShape"]; handleId: string; lx: number; ly: number }> = [
      { shape: "parallelogram", handleId: "skew", lx: 60, ly: 2 },
      { shape: "cylinder", handleId: "capDepth", lx: 80, ly: 40 },
      { shape: "star", handleId: "innerRadius", lx: 80, ly: 60 },
      { shape: "callout", handleId: "tail", lx: 140, ly: 120 },
      { shape: "swimlane_h", handleId: "headerSize", lx: 64, ly: 90 },
    ];
    for (const c of cases) {
      const handles = getShapeControlHandles(c.shape, 200, 140);
      expect(handles.some((h) => h.id === c.handleId)).toBe(true);
      const patch = applyShapeControlDrag(c.shape!, c.handleId, c.lx, c.ly, 200, 140);
      expect(Object.keys(patch).length).toBeGreaterThan(0);
    }
  });

  it("saves multi-node selection as composite Custom Block in Scratchpad", () => {
    const block = createScratchpadFromSelection(
      [
        { id: "n1", type: "text", x: 100, y: 200, width: 120, height: 60, pwShape: "bpmn_task", text: "A" },
        { id: "n2", type: "text", x: 260, y: 240, width: 100, height: 60, pwShape: "bpmn_gateway_xor", text: "B" },
      ],
      "sp_test"
    );
    expect(block).not.toBeNull();
    expect(block!.groupNodes).toHaveLength(2);
    expect(block!.groupNodes![0].x).toBe(0);
    expect(block!.groupNodes![0].y).toBe(0);
    expect(block!.groupNodes![1].x).toBe(160);
    expect(block!.groupNodes![1].y).toBe(40);
  });

  it("round-trips doubleBorder, ports, and new shapes in draw.io XML & SVG v2 export", () => {
    const sample: JsonCanvasData = {
      nodes: [
        {
          id: "n1",
          type: "text",
          x: 40,
          y: 60,
          width: 200,
          height: 100,
          text: "Task 1",
          pwShape: "bpmn_task",
          pwShapeParams: { cornerRadius: 20 },
          pwStyle: { fill: "#dbeafe", stroke: "#2563eb", doubleBorder: true },
        },
        {
          id: "n2",
          type: "text",
          x: 340,
          y: 60,
          width: 140,
          height: 110,
          text: "Files",
          pwShape: "folder_shape",
        },
      ],
      edges: [
        {
          id: "e1",
          fromNode: "n1",
          fromSide: "right",
          pwFromPort: { side: "right", offset: 0.25 },
          toNode: "n2",
          toSide: "left",
          pwToPort: { side: "left", offset: 0.75 },
          pwPathStyle: "orthogonal",
          pwRounded: true,
        },
      ],
    };

    expect(jsonCanvasEdgeSchema.safeParse(sample.edges[0]).success).toBe(true);

    const xml = exportCanvasToDrawioXml(sample, "Parity Test");
    expect(xml).toContain("double=1;");
    expect(xml).toContain("exitX=1.00;exitY=0.25");
    expect(xml).toContain("entryX=0.00;entryY=0.75");
    expect(xml).toContain("shape=folder");

    const imported = importDrawioXmlToCanvas(xml, "rt");
    expect(imported.data.nodes).toHaveLength(2);
    expect(imported.data.nodes[0].pwStyle?.doubleBorder).toBe(true);
    expect(imported.data.nodes[1].pwShape).toBe("folder_shape");
    expect(imported.data.edges[0].pwFromPort?.offset).toBeCloseTo(0.25, 2);
    expect(imported.data.edges[0].pwToPort?.offset).toBeCloseTo(0.75, 2);

    const svg = canvasToSvgStringV2(sample, new Map());
    expect(svg).toContain("<svg");
    expect(svg).toContain('transform="translate(5, 5)"');
  });
});
