import { describe, it, expect } from "vitest";
import type { JsonCanvasData, JsonCanvasNode, NoteItem } from "@/contracts";
import {
  alignNodes,
  buildCanvasTemplate,
  buildEdgePath,
  canvasToMarkdownOutline,
  canvasToSvgString,
  computeDragSnap,
  computeResizeRect,
  distributeNodes,
  fitGroupToInnerNodes,
  hitTestMarquee,
  layoutCleanGrid,
  layoutHierarchicalTree,
  matchNodeWidth,
  screenToWorld,
  worldToScreen,
} from "@/features/notes";

function makeNode(
  id: string,
  x: number,
  y: number,
  width = 200,
  height = 120,
  extra: Partial<JsonCanvasNode> = {}
): JsonCanvasNode {
  return {
    id,
    type: "text",
    x,
    y,
    width,
    height,
    text: `Card ${id}`,
    ...extra,
  };
}

describe("Canvas geometry, layout, and export utilities", () => {
  it("round-trips screen <-> world coordinates accurately", () => {
    const cam = { x: 120, y: -45, zoom: 1.5 };
    const board = { left: 20, top: 10 };
    const world = screenToWorld(320, 160, board, cam);
    const back = worldToScreen(world.x, world.y, cam);
    expect(back.x).toBeCloseTo(300, 4);
    expect(back.y).toBeCloseTo(150, 4);
  });

  it("hit-tests marquee against cards and only selects fully enclosed groups", () => {
    const nodes: JsonCanvasNode[] = [
      makeNode("g1", 0, 0, 500, 400, { type: "group", label: "Zone" }),
      makeNode("a", 40, 60, 140, 100),
      makeNode("b", 260, 60, 140, 100),
    ];

    // Partial marquee inside group selects card 'a' but NOT the enclosing group
    const partial = hitTestMarquee(nodes, { x: 30, y: 50, width: 160, height: 120 });
    expect(partial).toEqual(["a"]);

    // Full marquee encompassing the group selects group + both cards
    const full = hitTestMarquee(nodes, { x: -10, y: -10, width: 520, height: 420 });
    expect(full).toEqual(["g1", "a", "b"]);
  });

  it("snaps dragged bounds to sibling alignment edges and emits guide lines", () => {
    const sibling = makeNode("s1", 300, 200, 200, 100);
    const snap = computeDragSnap(
      { x: 304, y: 400, width: 200, height: 100 },
      [sibling],
      { snapEnabled: true, zoom: 1 }
    );
    expect(snap.dx).toBe(-4);
    expect(snap.guides.some((g) => g.orientation === "vertical" && g.pos === 300)).toBe(
      true
    );
  });

  it("computes 8-handle resize with minimum bounds and northwest anchoring", () => {
    const orig = { x: 100, y: 100, width: 240, height: 160 };
    const resized = computeResizeRect(orig, "nw", 40, 20, {
      minW: 160,
      minH: 80,
      snapToGrid: false,
    });
    expect(resized).toEqual({ x: 140, y: 120, width: 200, height: 140 });

    // Clamping to min width when dragging too far right from west edge
    const clamped = computeResizeRect(orig, "w", 200, 0, { minW: 160, minH: 80 });
    expect(clamped.width).toBe(160);
    expect(clamped.x + clamped.width).toBe(orig.x + orig.width);
  });

  it("builds bezier, straight, and orthogonal SVG edge paths", () => {
    const p1 = { x: 100, y: 100 };
    const p2 = { x: 400, y: 260 };
    const bez = buildEdgePath(p1, "right", p2, "left", "bezier");
    const str = buildEdgePath(p1, "right", p2, "left", "straight");
    const ort = buildEdgePath(p1, "right", p2, "left", "orthogonal");

    expect(bez.d).toContain("C ");
    expect(str.d).toBe("M 100 100 L 400 260");
    expect(str.midX).toBe(250);
    expect(str.midY).toBe(180);
    expect(ort.d).toContain("Q ");
  });

  it("aligns, distributes, matches width, and fits groups cleanly", () => {
    const nodes = [
      makeNode("n1", 20, 10, 180, 100),
      makeNode("n2", 160, 80, 240, 100),
      makeNode("n3", 500, 40, 200, 100),
    ];
    const all = new Set(["n1", "n2", "n3"]);

    const aligned = alignNodes(nodes, all, "left");
    expect(aligned.every((n) => n.x === 20)).toBe(true);

    const distributed = distributeNodes(nodes, all, "horizontal");
    const gap1 = distributed[1].x - (distributed[0].x + distributed[0].width);
    const gap2 = distributed[2].x - (distributed[1].x + distributed[1].width);
    expect(Math.abs(gap1 - gap2)).toBeLessThanOrEqual(1);

    const matched = matchNodeWidth(nodes, all);
    expect(matched.every((n) => n.width === 240)).toBe(true);

    const withGroup = [
      makeNode("g", 0, 0, 800, 500, { type: "group", label: "Cluster" }),
      makeNode("c1", 100, 100, 200, 100),
      makeNode("c2", 340, 220, 200, 100),
    ];
    const fitted = fitGroupToInnerNodes(withGroup, "g", 30);
    const grp = fitted.find((n) => n.id === "g")!;
    expect(grp.x).toBe(70);
    expect(grp.width).toBe(500);
  });

  it("runs cycle-safe hierarchical tree layout and tidy grid layout", () => {
    const cyclicData: JsonCanvasData = {
      nodes: [
        makeNode("r", 0, 0, 200, 100),
        makeNode("c1", 0, 0, 200, 100),
        makeNode("c2", 0, 0, 200, 100),
      ],
      edges: [
        { id: "e1", fromNode: "r", toNode: "c1", toEnd: "arrow" },
        { id: "e2", fromNode: "c1", toNode: "c2", toEnd: "arrow" },
        { id: "e3", fromNode: "c2", toNode: "r", toEnd: "arrow" }, // cycle!
      ],
    };

    const treeTB = layoutHierarchicalTree(cyclicData, "TB");
    expect(treeTB.nodes).toHaveLength(3);
    expect(treeTB.edges.every((e) => e.fromSide === "bottom" && e.toSide === "top")).toBe(
      true
    );
    const ys = new Set(treeTB.nodes.map((n) => n.y));
    expect(ys.size).toBeGreaterThanOrEqual(2);

    const grid = layoutCleanGrid(cyclicData);
    expect(grid.nodes[1].x).toBeGreaterThan(grid.nodes[0].x);
  });

  it("generates starter templates, Markdown outline, and standalone SVG", () => {
    let seq = 0;
    const tpl = buildCanvasTemplate("concept_map", "vi", { x: 0, y: 0 }, (p) => `${p}_${++seq}`);
    expect(tpl.nodes.length).toBe(4);
    expect(tpl.edges.length).toBe(3);

    const md = canvasToMarkdownOutline("My Map", tpl, new Map<string, NoteItem>());
    expect(md).toContain("# My Map");
    expect(md).toContain("Chủ đề trung tâm");
    expect(md).toContain("→ (nền tảng)");

    const { svg, width, height } = canvasToSvgString(
      tpl,
      new Map<string, NoteItem>(),
      {
        bg: "#111",
        cardBg: "#222",
        border: "#444",
        text: "#fff",
        muted: "#999",
        accent: "#6366f1",
      }
    );
    expect(svg).toContain("<svg");
    expect(svg).toContain("</svg>");
    expect(width).toBeGreaterThan(400);
    expect(height).toBeGreaterThan(300);
  });
});
