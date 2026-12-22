import { describe, expect, it } from "vitest";
import type { JsonCanvasData, JsonCanvasEdge, JsonCanvasNode } from "@/contracts";
import {
  cullEdgesToViewport,
  cullNodesToViewport,
  getWorldViewport,
  getZoomBucket,
  getZoomLod,
} from "@/features/notes/components/canvas/canvas-viewport";
import {
  estimateCanvasBytes,
  pushBoundedHistory,
} from "@/features/notes/components/canvas/canvas-history";
import {
  buildLayerLookup,
  computeNodeZIndex,
  DEFAULT_LAYER_ID,
  getCanvasLayers,
  isNodeEffectivelyHidden,
  isNodeEffectivelyLocked,
  reorderLayersList,
} from "@/features/notes/components/canvas/canvas-layers";
import { jsonCanvasDataSchema } from "@/features/notes/server";

describe("Canvas Phase 2: Viewport Culling, LOD, Bounded History & Layers", () => {
  it("culls off-screen nodes and hidden layers while preserving selected/kept nodes", () => {
    const nodes: JsonCanvasNode[] = [
      { id: "in", type: "text", x: 100, y: 100, width: 200, height: 100, text: "Inside" },
      { id: "out", type: "text", x: 5000, y: 5000, width: 200, height: 100, text: "Far" },
      { id: "kept", type: "text", x: 5000, y: 5000, width: 200, height: 100, text: "Selected" },
      {
        id: "hidden-layer",
        type: "text",
        x: 100,
        y: 100,
        width: 200,
        height: 100,
        pwLayerId: "layer_2",
      },
      { id: "hidden-node", type: "text", x: 100, y: 100, width: 200, height: 100, pwHidden: true },
    ];

    const vp = getWorldViewport({ x: 0, y: 0, zoom: 1 }, { width: 800, height: 600 }, 50);
    const visible = cullNodesToViewport(nodes, vp, {
      keepIds: new Set(["kept"]),
      hiddenLayerIds: new Set(["layer_2"]),
    });
    expect(visible.map((n) => n.id)).toEqual(["in", "kept"]);
  });

  it("culls edges attached to hidden layers or completely off-screen", () => {
    const nodes: JsonCanvasNode[] = [
      { id: "a", type: "text", x: 0, y: 0, width: 100, height: 80 },
      { id: "b", type: "text", x: 300, y: 0, width: 100, height: 80 },
      { id: "c", type: "text", x: 5000, y: 5000, width: 100, height: 80 },
      { id: "d", type: "text", x: 5200, y: 5000, width: 100, height: 80 },
    ];
    const edges: JsonCanvasEdge[] = [
      { id: "e_vis", fromNode: "a", toNode: "b" },
      { id: "e_out", fromNode: "c", toNode: "d" },
      { id: "e_hid", fromNode: "a", toNode: "b", pwLayerId: "hidden" },
    ];
    const map = new Map(nodes.map((n) => [n.id, n]));
    const vp = getWorldViewport({ x: 0, y: 0, zoom: 1 }, { width: 800, height: 600 }, 50);
    const visible = cullEdgesToViewport(edges, map, vp, {
      hiddenLayerIds: new Set(["hidden"]),
    });
    expect(visible.map((e) => e.id)).toEqual(["e_vis"]);
  });

  it("computes quantized LOD and zoom buckets", () => {
    expect(getZoomLod(0.2)).toBe("far");
    expect(getZoomLod(0.5)).toBe("mid");
    expect(getZoomLod(1.0)).toBe("near");
    expect(getZoomBucket(0.91)).toBe(getZoomBucket(0.95));
  });

  it("bounds undo history by both step count and memory budget", () => {
    const mkCanvas = (text: string): JsonCanvasData => ({
      nodes: [{ id: "n1", type: "text", x: 0, y: 0, width: 200, height: 100, text }],
      edges: [],
    });

    let stack = pushBoundedHistory([], mkCanvas("a".repeat(2000)), 5, 10_000);
    for (let i = 0; i < 6; i++) {
      stack = pushBoundedHistory(stack, mkCanvas(String(i).repeat(2000)), 5, 10_000);
    }
    expect(stack.length).toBeLessThanOrEqual(2);
    expect(estimateCanvasBytes(mkCanvas("hello"))).toBeGreaterThan(100);
  });

  it("normalizes default layers, deterministic z-order, lock/hide, and pure JSON Canvas 1.0 compat", () => {
    const legacy: JsonCanvasData = {
      nodes: [{ id: "n1", type: "text", x: 0, y: 0, width: 200, height: 100, text: "Hi" }],
      edges: [],
    };
    expect(jsonCanvasDataSchema.safeParse(legacy).success).toBe(true);

    const defaultLayers = getCanvasLayers(legacy);
    expect(defaultLayers).toHaveLength(1);
    expect(defaultLayers[0].id).toBe(DEFAULT_LAYER_ID);

    const layers = reorderLayersList(
      [
        { id: "l0", name: "Back", visible: true, locked: true, order: 0 },
        { id: "l1", name: "Front", visible: false, locked: false, order: 1 },
      ],
      0,
      1
    );
    expect(layers[0].id).toBe("l1");
    expect(layers[1].id).toBe("l0");

    const lookup = buildLayerLookup(layers);
    expect(
      isNodeEffectivelyLocked({ pwLayerId: "l0" }, lookup.lockedLayerIds)
    ).toBe(true);
    expect(
      isNodeEffectivelyHidden({ pwLayerId: "l1" }, lookup.hiddenLayerIds)
    ).toBe(true);

    const zBack = computeNodeZIndex(
      { type: "text", pwLayerId: "l1", pwZIndex: 50 },
      lookup.orderMap,
      false
    );
    const zFront = computeNodeZIndex(
      { type: "text", pwLayerId: "l0", pwZIndex: 0 },
      lookup.orderMap,
      false
    );
    expect(zFront).toBeGreaterThan(zBack);
  });
});
