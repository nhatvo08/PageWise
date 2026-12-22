import type {
  CanvasShapeType,
  JsonCanvasData,
  JsonCanvasEdge,
  JsonCanvasNode,
} from "@/contracts";
import { pickAutoSides } from "./canvas-colors";
import { getEffectiveNodeHeight } from "./canvas-geometry";
import { isNodeEffectivelyLocked, isNodeEffectivelyVisible } from "./canvas-layers";
import { makeCanvasId } from "./canvas-prefs";
import {
  buildRoutedEdgePath,
  getPortAnchorPoint,
  resolveEdgePort,
} from "./canvas-routing";
import { resolveShapeDefinition } from "@/core/shapes";
import { buildCustomStencilSnapshot } from "./shapes/stencil-renderer";
import { getShapeMeta, isStructuredTableShape } from "./canvas-shape-catalog";

export interface DropHitTarget {
  kind: "node" | "edge";
  id: string;
}

function pointToSegmentDist(
  px: number,
  py: number,
  ax: number,
  ay: number,
  bx: number,
  by: number
): number {
  const vx = bx - ax;
  const vy = by - ay;
  const lenSq = vx * vx + vy * vy;
  if (lenSq < 1e-4) return Math.hypot(px - ax, py - ay);
  const t = Math.max(0, Math.min(1, ((px - ax) * vx + (py - ay) * vy) / lenSq));
  return Math.hypot(px - (ax + vx * t), py - (ay + vy * t));
}

/**
 * Hit-test a world drop coordinate against existing nodes (top-most first)
 * and existing edges (for draw.io replace-shape & split-edge interactions).
 */
export function findShapeDropTarget(
  data: Pick<JsonCanvasData, "nodes" | "edges">,
  wx: number,
  wy: number,
  options?: {
    hiddenLayerIds?: Set<string>;
    lockedLayerIds?: Set<string>;
    hiddenNodeIds?: Set<string>;
  }
): DropHitTarget | null {
  const hiddenLayers = options?.hiddenLayerIds ?? new Set<string>();
  const lockedLayers = options?.lockedLayerIds ?? new Set<string>();
  const hiddenNodes = options?.hiddenNodeIds;

  for (let i = data.nodes.length - 1; i >= 0; i--) {
    const n = data.nodes[i];
    if (n.type !== "text") continue;
    if (n.pwAssetUrl || n.pwHighlightId) continue;
    if (!isNodeEffectivelyVisible(n, hiddenLayers)) continue;
    if (hiddenNodes?.has(n.id)) continue;
    if (isNodeEffectivelyLocked(n, lockedLayers)) continue;
    if (n.pwKind === "freehand" || n.pwKind === "line") continue;
    if (
      wx >= n.x &&
      wx <= n.x + n.width &&
      wy >= n.y &&
      wy <= n.y + getEffectiveNodeHeight(n)
    ) {
      return { kind: "node", id: n.id };
    }
  }

  const nodeMap = new Map(data.nodes.map((n) => [n.id, n]));
  let bestEdgeId: string | null = null;
  let bestDist = 18;
  for (const edge of data.edges) {
    if (edge.pwLayerId && hiddenLayers.has(edge.pwLayerId)) continue;
    if (hiddenNodes && (hiddenNodes.has(edge.fromNode) || hiddenNodes.has(edge.toNode))) {
      continue;
    }
    const from = nodeMap.get(edge.fromNode);
    const to = nodeMap.get(edge.toNode);
    if (!from || !to) continue;
    if (
      !isNodeEffectivelyVisible(from, hiddenLayers) ||
      !isNodeEffectivelyVisible(to, hiddenLayers)
    ) {
      continue;
    }
    const auto = pickAutoSides(from, to);
    const fp = resolveEdgePort(edge.fromSide, edge.pwFromPort, auto.fromSide);
    const tp = resolveEdgePort(edge.toSide, edge.pwToPort, auto.toSide);
    const p1 = getPortAnchorPoint(from, fp.side, fp.offset, fp.rowIndex);
    const p2 = getPortAnchorPoint(to, tp.side, tp.offset, tp.rowIndex);
    const routed = buildRoutedEdgePath(
      p1,
      fp.side,
      p2,
      tp.side,
      edge.pwPathStyle || "bezier",
      { waypoints: edge.pwWaypoints }
    );
    const pts = routed.points;
    for (let i = 0; i < pts.length - 1; i++) {
      const d = pointToSegmentDist(
        wx,
        wy,
        pts[i].x,
        pts[i].y,
        pts[i + 1].x,
        pts[i + 1].y
      );
      if (d < bestDist) {
        bestDist = d;
        bestEdgeId = edge.id;
      }
    }
  }
  return bestEdgeId ? { kind: "edge", id: bestEdgeId } : null;
}

/**
 * Replace an existing node's shape while preserving its text, style, colors,
 * size, and connected edges (draw.io signature drop-on-shape).
 */
export function replaceNodeShapeInData(
  prev: JsonCanvasData,
  nodeId: string,
  shape: CanvasShapeType
): JsonCanvasData {
  const meta = getShapeMeta(shape);
  return {
    ...prev,
    nodes: prev.nodes.map((n) => {
      if (n.id !== nodeId) return n;
      const nextTableRows = isStructuredTableShape(shape)
        ? n.pwTableRows?.length
          ? n.pwTableRows
          : meta?.defaultTableRows
            ? [...meta.defaultTableRows]
            : undefined
        : n.pwTableRows;
      return {
        ...n,
        type: "text",
        pwShape: shape,
        pwShapeParams: undefined,
        pwCustomStencil: buildCustomStencilSnapshot(resolveShapeDefinition(shape)),
        pwTableRows: nextTableRows,
      };
    }),
  };
}

/**
 * Insert a new shape node onto an existing connector, splitting it into two
 * connected edges (draw.io signature drop-on-edge).
 */
export function splitEdgeWithNewShape(
  prev: JsonCanvasData,
  edgeId: string,
  shape: CanvasShapeType,
  pos: { x: number; y: number },
  activeLayerId: string
): { data: JsonCanvasData; newNodeId: string } | null {
  const edge = prev.edges.find((e) => e.id === edgeId);
  if (!edge) return null;
  const meta = getShapeMeta(shape);
  const w = meta?.defaultW ?? 180;
  const h = meta?.defaultH ?? 100;
  const newNodeId = makeCanvasId("node");

  const newNode: JsonCanvasNode = {
    id: newNodeId,
    type: "text",
    x: Math.round(pos.x - w / 2),
    y: Math.round(pos.y - h / 2),
    width: w,
    height: h,
    text: meta?.defaultText ?? "",
    pwShape: shape,
    pwKind: "shape",
    pwCustomStencil: buildCustomStencilSnapshot(resolveShapeDefinition(shape)),
    pwLayerId: edge.pwLayerId || activeLayerId,
    pwStyle: meta?.defaultStyle ? { ...meta.defaultStyle } : undefined,
    pwTableRows: meta?.defaultTableRows ? [...meta.defaultTableRows] : undefined,
  };

  const fromNode = prev.nodes.find((n) => n.id === edge.fromNode);
  const toNode = prev.nodes.find((n) => n.id === edge.toNode);
  const sidesIn = fromNode ? pickAutoSides(fromNode, newNode) : { fromSide: "right" as const, toSide: "left" as const };
  const sidesOut = toNode ? pickAutoSides(newNode, toNode) : { fromSide: "right" as const, toSide: "left" as const };

  const edge1: JsonCanvasEdge = {
    ...edge,
    id: makeCanvasId("edge"),
    toNode: newNodeId,
    toSide: sidesIn.toSide,
    pwToPort: { side: sidesIn.toSide, offset: 0.5 },
    pwFloatingTo: undefined,
    pwWaypoints: undefined,
  };

  const edge2: JsonCanvasEdge = {
    ...edge,
    id: makeCanvasId("edge"),
    fromNode: newNodeId,
    fromSide: sidesOut.fromSide,
    pwFromPort: { side: sidesOut.fromSide, offset: 0.5 },
    pwFloatingFrom: undefined,
    label: undefined,
    pwWaypoints: undefined,
  };

  return {
    newNodeId,
    data: {
      ...prev,
      nodes: [...prev.nodes, newNode],
      edges: [
        ...prev.edges.filter((e) => e.id !== edgeId),
        edge1,
        edge2,
      ],
    },
  };
}
