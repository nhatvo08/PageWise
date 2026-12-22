import { describe, expect, it } from "vitest";
import type { JsonCanvasData } from "@/contracts";
import { buildShapeSvgPath, CANVAS_SHAPE_CATALOG } from "@/features/notes/components/canvas/canvas-shapes";
import {
  buildRoutedEdgePath,
  getArrowMarkerPath,
  getPortAnchorPoint,
  resolveEdgeArrowHead,
} from "@/features/notes/components/canvas/canvas-routing";
import {
  buildFreehandSvgPath,
  normalizeStrokeToNode,
  simplifyPoints,
} from "@/features/notes/components/canvas/canvas-freehand";
import {
  addSecondaryPage,
  deleteCanvasPageById,
  duplicateCanvasPageById,
  getActivePageView,
  listCanvasPages,
  renameCanvasPageById,
  updateActivePageData,
} from "@/features/notes/components/canvas/canvas-pages";
import { buildExtendedCanvasTemplate } from "@/features/notes/components/canvas/canvas-templates";
import {
  exportCanvasToDrawioXml,
  importDrawioXmlToCanvas,
} from "@/features/notes/components/canvas/canvas-drawio-interop";
import { canvasToSvgStringV2 } from "@/features/notes/components/canvas/canvas-export-v2";
import { jsonCanvasDataSchema } from "@/features/notes/server";

describe("Canvas Phases 3 & 4: Shapes, Routing, Freehand, Multi-page, Templates & draw.io Interop", () => {
  it("generates SVG paths for all catalog shapes", () => {
    expect(CANVAS_SHAPE_CATALOG.length).toBeGreaterThanOrEqual(12);
    for (const meta of CANVAS_SHAPE_CATALOG) {
      const d = buildShapeSvgPath(meta.type, meta.defaultW, meta.defaultH);
      if (meta.type === "plain_text") {
        expect(d).toBe("");
      } else {
        expect(d.startsWith("M ")).toBe(true);
      }
    }
  });

  it("supports port offsets, waypoints, orthogonal routing, and 5 arrow heads", () => {
    const n1 = { id: "a", type: "text" as const, x: 0, y: 0, width: 100, height: 80 };
    const pTopLeft = getPortAnchorPoint(n1, "top", 0.25);
    expect(pTopLeft).toEqual({ x: 25, y: 0 });

    const routed = buildRoutedEdgePath(
      { x: 0, y: 0 },
      "right",
      { x: 200, y: 120 },
      "left",
      "orthogonal",
      { waypoints: [{ x: 100, y: 0 }, { x: 100, y: 120 }] }
    );
    expect(routed.d).toContain("L 100 0");
    expect(routed.points).toHaveLength(4);

    for (const head of ["none", "arrow", "open", "diamond", "circle"] as const) {
      const spec = getArrowMarkerPath(head);
      if (head === "none") expect(spec).toBeNull();
      else expect(spec?.d.length).toBeGreaterThan(5);
    }
    expect(resolveEdgeArrowHead({ pwToArrow: "diamond" }, "to")).toBe("diamond");
    expect(resolveEdgeArrowHead({ fromEnd: "arrow" }, "from")).toBe("arrow");
  });

  it("simplifies freehand strokes and normalizes them into bounded canvas nodes", () => {
    const pts = Array.from({ length: 40 }, (_, i) => ({ x: i * 10, y: 100 }));
    const simple = simplifyPoints(pts, 2);
    expect(simple).toHaveLength(2);

    const node = normalizeStrokeToNode({
      id: "ink_1",
      kind: "freehand",
      worldPoints: [
        { x: 100, y: 100 },
        { x: 150, y: 140 },
        { x: 200, y: 100 },
      ],
    });
    expect(node).not.toBeNull();
    expect(node!.pwKind).toBe("freehand");
    expect(buildFreehandSvgPath(node!.pwPathPoints!)).toContain("M ");
    expect(jsonCanvasDataSchema.safeParse({ nodes: [node!], edges: [] }).success).toBe(true);
  });

  it("keeps Page 1 at root for JSON Canvas 1.0 compat across multi-page edits and promotes Page 2 on delete", () => {
    let data: JsonCanvasData = {
      nodes: [{ id: "p1_n1", type: "text", x: 0, y: 0, width: 100, height: 80, text: "Root" }],
      edges: [],
    };
    data = addSecondaryPage(data, "page_2", "Architecture");
    expect(listCanvasPages(data)).toHaveLength(2);

    data = updateActivePageData(data, (view) => ({
      ...view,
      nodes: [{ id: "p2_n1", type: "text", x: 20, y: 20, width: 120, height: 80, text: "Sec" }],
    }));
    // Root Page 1 remains untouched!
    expect(data.nodes[0].id).toBe("p1_n1");
    expect(getActivePageView(data).nodes[0].id).toBe("p2_n1");

    data = renameCanvasPageById(data, "page_2", "System Arch");
    expect(listCanvasPages(data)[1].title).toBe("System Arch");

    data = duplicateCanvasPageById(data, "page_2", "page_3");
    expect(listCanvasPages(data)).toHaveLength(3);

    data = deleteCanvasPageById(data, "page_1");
    expect(data.nodes[0].id).toBe("p2_n1");
    expect(listCanvasPages(data)).toHaveLength(2);
    expect(jsonCanvasDataSchema.safeParse(data).success).toBe(true);
  });

  it("builds extended templates and round-trips basic draw.io XML + SVG v2", () => {
    let seq = 0;
    const mkId = (p: string) => `${p}_${++seq}`;
    const tpl = buildExtendedCanvasTemplate("flowchart", "vi", { x: 0, y: 0 }, mkId);
    expect(tpl.nodes.some((n) => n.pwShape === "diamond")).toBe(true);
    expect(tpl.nodes.some((n) => n.pwShape === "cylinder")).toBe(true);

    const xml = exportCanvasToDrawioXml(tpl, "Flow Test");
    expect(xml).toContain("<mxGraphModel");
    expect(xml).toContain("rhombus");
    expect(xml).toContain("cylinder3");

    const imported = importDrawioXmlToCanvas(xml);
    expect(imported.data.nodes).toHaveLength(tpl.nodes.length);
    expect(imported.data.edges).toHaveLength(tpl.edges.length);
    expect(imported.data.nodes.some((n) => n.pwShape === "diamond")).toBe(true);

    const svg = canvasToSvgStringV2(tpl, new Map(), { isDark: false });
    expect(svg).toContain("<svg");
    expect(svg).toContain("<marker");

    expect(() =>
      importDrawioXmlToCanvas('<mxfile><diagram>eJzzy</diagram></mxfile>')
    ).toThrow(/Compressed draw\.io/);
  });
});
