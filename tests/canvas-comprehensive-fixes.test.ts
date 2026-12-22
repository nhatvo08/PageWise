import { describe, expect, it } from "vitest";
import type { JsonCanvasData, JsonCanvasNode } from "@/contracts";
import { jsonCanvasDataSchema, updateCanvasSchema } from "@/features/notes/schemas";
import {
  computeDragSnap,
  computeResizeRect,
} from "@/features/notes/components/canvas/canvas-geometry";
import {
  addSecondaryPage,
  updateActivePageData,
} from "@/features/notes/components/canvas/canvas-pages";
import { findShapeDropTarget } from "@/features/notes/components/canvas/canvas-drop-helpers";
import {
  initGroupResizeState,
  initGroupRotateState,
} from "@/features/notes/components/canvas/canvas-drawio-gestures";
import { buildInteractiveHtmlViewer } from "@/features/notes/components/canvas/engine/export-html";

function makeNode(overrides: Partial<JsonCanvasNode> & { id: string }): JsonCanvasNode {
  return {
    type: "text",
    x: 0,
    y: 0,
    width: 160,
    height: 80,
    text: overrides.id,
    ...overrides,
  };
}

describe("Canvas Comprehensive Fixes", () => {
  it("preserves pwHiddenTags and pwAdaptiveColors when mutating a secondary page", () => {
    const base: JsonCanvasData = {
      nodes: [makeNode({ id: "n1" })],
      edges: [],
      pwHiddenTags: ["draft"],
      pwAdaptiveColors: true,
    };
    const multi = addSecondaryPage(base, "page_2", "Page 2");
    expect(multi.pwActivePageId).toBe("page_2");

    const updated = updateActivePageData(multi, (view) => {
      expect(view.pwHiddenTags).toEqual(["draft"]);
      expect(view.pwAdaptiveColors).toBe(true);
      return {
        ...view,
        pwHiddenTags: ["draft", "internal"],
        pwAdaptiveColors: false,
      };
    });

    expect(updated.pwHiddenTags).toEqual(["draft", "internal"]);
    expect(updated.pwAdaptiveColors).toBe(false);
  });

  it("snaps dragged nodes to manual ruler guides", () => {
    const moving = { x: 96, y: 197, width: 100, height: 60 };
    const snap = computeDragSnap(moving, [], {
      snapEnabled: true,
      zoom: 1,
      grid: 20,
      manualGuides: [
        { axis: "x", pos: 100 },
        { axis: "y", pos: 200 },
      ],
    });
    expect(snap.dx).toBe(4);
    expect(snap.dy).toBe(3);
    expect(snap.guides).toHaveLength(2);
    expect(snap.guides[0]?.orientation).toBe("vertical");
    expect(snap.guides[0]?.pos).toBe(100);
    expect(snap.guides[1]?.orientation).toBe("horizontal");
    expect(snap.guides[1]?.pos).toBe(200);
  });

  it("supports custom gridSize and compact min dimensions in computeResizeRect", () => {
    const orig = { x: 0, y: 0, width: 50, height: 50 };
    const resized = computeResizeRect(orig, "se", -10, -10, {
      minW: 36,
      minH: 28,
      snapToGrid: true,
      grid: 10,
    });
    expect(resized.width).toBe(40);
    expect(resized.height).toBe(40);
  });

  it("excludes hidden layers, locked layers, and non-text cards in findShapeDropTarget", () => {
    const data: Pick<JsonCanvasData, "nodes" | "edges"> = {
      nodes: [
        makeNode({ id: "img", type: "text", x: 0, y: 0, width: 100, height: 100, pwAssetUrl: "/a.png" }),
        makeNode({ id: "locked_layer", x: 0, y: 0, width: 100, height: 100, pwLayerId: "layer_locked" }),
        makeNode({ id: "hidden_layer", x: 0, y: 0, width: 100, height: 100, pwLayerId: "layer_hidden" }),
        makeNode({ id: "file_card", type: "file", file: "note.md", x: 0, y: 0, width: 100, height: 100 }),
      ],
      edges: [],
    };
    const hit = findShapeDropTarget(data, 50, 50, {
      hiddenLayerIds: new Set(["layer_hidden"]),
      lockedLayerIds: new Set(["layer_locked"]),
    });
    expect(hit).toBeNull();

    const dataWithValid = {
      ...data,
      nodes: [
        makeNode({ id: "valid_shape", x: 0, y: 0, width: 100, height: 100, pwShape: "rounded" }),
        ...data.nodes,
      ],
    };
    const validHit = findShapeDropTarget(dataWithValid, 50, 50, {
      hiddenLayerIds: new Set(["layer_hidden"]),
      lockedLayerIds: new Set(["layer_locked"]),
    });
    expect(validHit).toEqual({ kind: "node", id: "valid_shape" });
  });

  it("filters out layer-locked nodes in group resize and group rotate state", () => {
    const nodes = [
      makeNode({ id: "n1", x: 0, y: 0, pwLayerId: "l_locked" }),
      makeNode({ id: "n2", x: 200, y: 0, pwLayerId: "l_open" }),
    ];
    const locked = new Set(["l_locked"]);
    const gr = initGroupResizeState(nodes, "se", 0, 0, locked);
    expect(gr).not.toBeNull();
    expect(Array.from(gr!.origNodes.keys())).toEqual(["n2"]);

    const rot = initGroupRotateState(nodes, { x: 100, y: 0 }, locked);
    expect(rot).not.toBeNull();
    expect(Array.from(rot!.origNodes.keys())).toEqual(["n2"]);
  });

  it("embeds real fitToViewport and cursor-centered wheel zoom in exported HTML viewer", () => {
    const html = buildInteractiveHtmlViewer(
      "Test Diagram",
      [{ id: "page_1", title: "Page 1", svg: '<svg viewBox="0 0 400 300"></svg>' }],
      { nodes: [], edges: [] }
    );
    expect(html).toContain("const fitToViewport = () =>");
    expect(html).toContain("themeBtn.textContent = isDark ? 'Light' : 'Dark'");
  });

  it("preserves svgBody, colorMode, and 120-char custom stencil IDs during canvas save validation", () => {
    const longPackId = "custom-" + "a".repeat(90);
    const longShapeId = "custom:" + "b".repeat(100);
    const payload = {
      title: "Custom Library Canvas",
      data: {
        nodes: [
          {
            id: "cst_1",
            type: "text" as const,
            x: 100,
            y: 120,
            width: 96,
            height: 96,
            text: "K8s Pod",
            pwShape: longShapeId,
            pwKind: "shape" as const,
            pwCustomStencil: {
              svgBody: '<path d="M2 2 L22 22" fill="#326ce5"/>',
              colorMode: "preserve" as const,
              viewBox: "0 0 24 24",
              name: "K8s Pod",
              packId: longPackId,
              shapeId: longShapeId,
              keepAspect: true,
            },
          },
        ],
        edges: [],
      },
    };

    const parsedData = jsonCanvasDataSchema.parse(payload.data);
    expect(parsedData.nodes[0].pwCustomStencil?.svgBody).toBe(
      '<path d="M2 2 L22 22" fill="#326ce5"/>'
    );
    expect(parsedData.nodes[0].pwCustomStencil?.colorMode).toBe("preserve");
    expect(parsedData.nodes[0].pwCustomStencil?.packId).toBe(longPackId);
    expect(parsedData.nodes[0].pwCustomStencil?.shapeId).toBe(longShapeId);

    const parsedUpdate = updateCanvasSchema.parse(payload);
    expect(parsedUpdate.data?.nodes[0].pwCustomStencil?.svgBody).toBe(
      '<path d="M2 2 L22 22" fill="#326ce5"/>'
    );
    expect(parsedUpdate.data?.nodes[0].pwCustomStencil?.colorMode).toBe("preserve");
  });
});
