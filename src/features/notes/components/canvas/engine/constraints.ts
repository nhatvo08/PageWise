import { resolveShapeDefinition, type ShapeAnchor } from "@/core/shapes";
import type { CanvasPort, JsonCanvasNode, JsonCanvasSide } from "@/contracts";
import { getEffectiveNodeHeight } from "../canvas-geometry";
import { isStructuredTableShape } from "../canvas-shape-catalog";
import {
  findFreePerimeterPort,
  getShapePerimeterPointAtSide,
  getTableRowAnchorOffset,
} from "./perimeter";

export interface ConnectionConstraint {
  side: JsonCanvasSide;
  offset: number;
  rowIndex?: number;
  /** Local unrotated coordinates relative to node top-left */
  lx: number;
  ly: number;
  /** World coordinates (rotation-aware) */
  x: number;
  y: number;
}

const OFFSETS_4 = [0.5];
const OFFSETS_12 = [0.25, 0.5, 0.75];

/**
 * Generate fixed magnetic connection points (4 cardinal or 12 perimeter ports)
 * matching draw.io's green-cross constraint system along the TRUE shape contour.
 */
function inferAnchorSide(a: ShapeAnchor): JsonCanvasSide {
  if (a.side) return a.side;
  const dTop = a.y;
  const dBottom = 1 - a.y;
  const dLeft = a.x;
  const dRight = 1 - a.x;
  const m = Math.min(dTop, dBottom, dLeft, dRight);
  if (m === dTop) return "top";
  if (m === dBottom) return "bottom";
  if (m === dLeft) return "left";
  return "right";
}

function getCustomNodeAnchors(node: JsonCanvasNode): ConnectionConstraint[] | null {
  const anchors =
    node.pwCustomStencil?.anchors ?? resolveShapeDefinition(node.pwShape)?.anchors;
  if (!anchors || anchors.length === 0) return null;
  const w = node.width;
  const h = getEffectiveNodeHeight(node);
  const cx = node.x + w / 2;
  const cy = node.y + h / 2;
  const deg = node.pwRotation ?? 0;
  const rad = (deg * Math.PI) / 180;
  const cos = Math.cos(rad);
  const sin = Math.sin(rad);

  return anchors.map((a) => {
    const lx = w * Math.max(0, Math.min(1, a.x));
    const ly = h * Math.max(0, Math.min(1, a.y));
    const wx = node.x + lx;
    const wy = node.y + ly;
    const side = inferAnchorSide(a);
    const offset = side === "top" || side === "bottom" ? a.x : a.y;
    const dx = wx - cx;
    const dy = wy - cy;
    return {
      side,
      offset: Math.max(0.05, Math.min(0.95, Number(offset.toFixed(3)))),
      lx,
      ly,
      x: Math.abs(deg) < 0.01 ? wx : cx + dx * cos - dy * sin,
      y: Math.abs(deg) < 0.01 ? wy : cy + dx * sin + dy * cos,
    };
  });
}

export function getNodeConnectionPorts(
  node: JsonCanvasNode,
  density: "4" | "12" = "12"
): ConnectionConstraint[] {
  const custom = getCustomNodeAnchors(node);
  if (custom) return custom;
  const offsets = density === "4" ? OFFSETS_4 : OFFSETS_12;
  const sides: JsonCanvasSide[] = ["top", "right", "bottom", "left"];
  const result: ConnectionConstraint[] = [];
  for (const side of sides) {
    for (const offset of offsets) {
      const pt = getShapePerimeterPointAtSide(node, side, offset);
      result.push({ side, offset, lx: pt.lx, ly: pt.ly, x: pt.x, y: pt.y });
    }
  }
  return result;
}

/**
 * Generate row-level left/right connection ports for structured UML Class / ERD Table shapes.
 */
export function getRowConnectionPorts(
  node: JsonCanvasNode
): ConnectionConstraint[] {
  if (!isStructuredTableShape(node.pwShape)) return [];
  const rows = node.pwTableRows ?? [];
  if (rows.length === 0) return [];
  const result: ConnectionConstraint[] = [];
  rows.forEach((row, rowIndex) => {
    if (row.trim() === "---") return;
    const offset = getTableRowAnchorOffset(node, rowIndex);
    for (const side of ["left", "right"] as JsonCanvasSide[]) {
      const pt = getShapePerimeterPointAtSide(node, side, offset, rowIndex);
      result.push({
        side,
        offset,
        rowIndex,
        lx: pt.lx,
        ly: pt.ly,
        x: pt.x,
        y: pt.y,
      });
    }
  });
  return result;
}

/**
 * Snap a world pointer coordinate to the nearest magnetic port on a node,
 * supporting structured-table row ports and Alt-key free perimeter placement.
 */
export function findNearestConnectionPort(
  node: JsonCanvasNode,
  wx: number,
  wy: number,
  density: "4" | "12" = "12",
  opts?: { includeRows?: boolean; freeAlt?: boolean }
): CanvasPort & { lx: number; ly: number; x: number; y: number; dist: number } {
  if (opts?.freeAlt) {
    return findFreePerimeterPort(node, wx, wy);
  }
  const ports = getNodeConnectionPorts(node, density);
  if (opts?.includeRows) {
    ports.push(...getRowConnectionPorts(node));
  }
  let best = ports[0];
  let bestDist = Infinity;
  for (const p of ports) {
    const d = Math.hypot(wx - p.x, wy - p.y);
    if (d < bestDist) {
      bestDist = d;
      best = p;
    }
  }
  return {
    side: best.side,
    offset: best.offset,
    rowIndex: best.rowIndex,
    lx: best.lx,
    ly: best.ly,
    x: best.x,
    y: best.y,
    dist: bestDist,
  };
}
