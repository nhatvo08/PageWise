import type { CanvasEdgePathStyle, JsonCanvasNode, JsonCanvasSide } from "@/contracts";
import { getEffectiveNodeHeight } from "./canvas-dimensions";

export function getNodeAnchorPoint(
  node: JsonCanvasNode,
  side: JsonCanvasSide
): { x: number; y: number } {
  const h = getEffectiveNodeHeight(node);
  switch (side) {
    case "top":
      return { x: node.x + node.width / 2, y: node.y };
    case "right":
      return { x: node.x + node.width, y: node.y + h / 2 };
    case "bottom":
      return { x: node.x + node.width / 2, y: node.y + h };
    case "left":
      return { x: node.x, y: node.y + h / 2 };
  }
}

export function pickDynamicSideFromVector(
  dx: number,
  dy: number
): JsonCanvasSide {
  if (Math.abs(dx) >= Math.abs(dy)) {
    return dx >= 0 ? "left" : "right";
  }
  return dy >= 0 ? "top" : "bottom";
}

export function pickClosestSideOnNode(
  node: JsonCanvasNode,
  wx: number,
  wy: number
): JsonCanvasSide {
  const sides: JsonCanvasSide[] = ["top", "right", "bottom", "left"];
  let bestSide: JsonCanvasSide = "left";
  let bestDist = Infinity;
  for (const s of sides) {
    const pt = getNodeAnchorPoint(node, s);
    const d = Math.hypot(wx - pt.x, wy - pt.y);
    if (d < bestDist) {
      bestDist = d;
      bestSide = s;
    }
  }
  return bestSide;
}

export function buildEdgePath(
  p1: { x: number; y: number },
  side1: JsonCanvasSide,
  p2: { x: number; y: number },
  side2: JsonCanvasSide,
  style: CanvasEdgePathStyle = "bezier"
): { d: string; midX: number; midY: number } {
  if (style === "straight") {
    return {
      d: `M ${p1.x} ${p1.y} L ${p2.x} ${p2.y}`,
      midX: (p1.x + p2.x) / 2,
      midY: (p1.y + p2.y) / 2,
    };
  }

  if (style === "orthogonal") {
    return buildOrthogonalPath(p1, side1, p2, side2);
  }

  const dist = Math.max(
    44,
    Math.min(180, Math.hypot(p2.x - p1.x, p2.y - p1.y) * 0.4)
  );
  const offset = (p: { x: number; y: number }, side: JsonCanvasSide) => {
    if (side === "top") return { x: p.x, y: p.y - dist };
    if (side === "right") return { x: p.x + dist, y: p.y };
    if (side === "bottom") return { x: p.x, y: p.y + dist };
    return { x: p.x - dist, y: p.y };
  };
  const c1 = offset(p1, side1);
  const c2 = offset(p2, side2);
  const d = `M ${p1.x} ${p1.y} C ${c1.x} ${c1.y}, ${c2.x} ${c2.y}, ${p2.x} ${p2.y}`;
  const midX = 0.125 * p1.x + 0.375 * c1.x + 0.375 * c2.x + 0.125 * p2.x;
  const midY = 0.125 * p1.y + 0.375 * c1.y + 0.375 * c2.y + 0.125 * p2.y;
  return { d, midX, midY };
}

function buildOrthogonalPath(
  p1: { x: number; y: number },
  side1: JsonCanvasSide,
  p2: { x: number; y: number },
  side2: JsonCanvasSide
): { d: string; midX: number; midY: number } {
  const stub = 28;
  const stepOut = (p: { x: number; y: number }, side: JsonCanvasSide) => {
    if (side === "top") return { x: p.x, y: p.y - stub };
    if (side === "right") return { x: p.x + stub, y: p.y };
    if (side === "bottom") return { x: p.x, y: p.y + stub };
    return { x: p.x - stub, y: p.y };
  };

  const s1 = stepOut(p1, side1);
  const s2 = stepOut(p2, side2);
  const pts: Array<{ x: number; y: number }> = [p1, s1];

  const isHoriz1 = side1 === "left" || side1 === "right";
  const isHoriz2 = side2 === "left" || side2 === "right";

  if (isHoriz1 && isHoriz2) {
    const midX = (s1.x + s2.x) / 2;
    pts.push({ x: midX, y: s1.y }, { x: midX, y: s2.y });
  } else if (!isHoriz1 && !isHoriz2) {
    const midY = (s1.y + s2.y) / 2;
    pts.push({ x: s1.x, y: midY }, { x: s2.x, y: midY });
  } else if (isHoriz1) {
    pts.push({ x: s2.x, y: s1.y });
  } else {
    pts.push({ x: s1.x, y: s2.y });
  }

  pts.push(s2, p2);

  // Build rounded polyline path
  const radius = 10;
  let d = `M ${pts[0].x} ${pts[0].y}`;
  for (let i = 1; i < pts.length - 1; i++) {
    const prev = pts[i - 1];
    const curr = pts[i];
    const next = pts[i + 1];
    const d1 = Math.hypot(curr.x - prev.x, curr.y - prev.y);
    const d2 = Math.hypot(next.x - curr.x, next.y - curr.y);
    const r = Math.min(radius, d1 / 2, d2 / 2);
    if (r < 1) {
      d += ` L ${curr.x} ${curr.y}`;
      continue;
    }
    const ax = curr.x - ((curr.x - prev.x) / d1) * r;
    const ay = curr.y - ((curr.y - prev.y) / d1) * r;
    const bx = curr.x + ((next.x - curr.x) / d2) * r;
    const by = curr.y + ((next.y - curr.y) / d2) * r;
    d += ` L ${ax} ${ay} Q ${curr.x} ${curr.y}, ${bx} ${by}`;
  }
  const last = pts[pts.length - 1];
  d += ` L ${last.x} ${last.y}`;

  // Midpoint on longest middle segment
  const midIdx = Math.floor(pts.length / 2);
  const a = pts[midIdx - 1];
  const b = pts[midIdx];
  return {
    d,
    midX: (a.x + b.x) / 2,
    midY: (a.y + b.y) / 2,
  };
}
