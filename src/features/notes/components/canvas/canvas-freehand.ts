import type {
  CanvasArrowHead,
  CanvasPathPoint,
  JsonCanvasNode,
} from "@/contracts";

function perpDistance(pt: CanvasPathPoint, a: CanvasPathPoint, b: CanvasPathPoint): number {
  const dx = b.x - a.x;
  const dy = b.y - a.y;
  const lenSq = dx * dx + dy * dy;
  if (lenSq === 0) return Math.hypot(pt.x - a.x, pt.y - a.y);
  const t = Math.max(0, Math.min(1, ((pt.x - a.x) * dx + (pt.y - a.y) * dy) / lenSq));
  return Math.hypot(pt.x - (a.x + t * dx), pt.y - (a.y + t * dy));
}

/**
 * Ramer-Douglas-Peucker simplification keeps freehand JSON payloads compact
 * while preserving visual fidelity.
 */
export function simplifyPoints(
  points: CanvasPathPoint[],
  tolerance = 2.0
): CanvasPathPoint[] {
  if (points.length <= 2) return points;
  let maxDist = 0;
  let index = 0;
  const last = points.length - 1;
  for (let i = 1; i < last; i++) {
    const dist = perpDistance(points[i], points[0], points[last]);
    if (dist > maxDist) {
      maxDist = dist;
      index = i;
    }
  }
  if (maxDist > tolerance) {
    const left = simplifyPoints(points.slice(0, index + 1), tolerance);
    const right = simplifyPoints(points.slice(index), tolerance);
    return [...left.slice(0, -1), ...right];
  }
  return [points[0], points[last]];
}

/**
 * Convert relative path points to a smooth quadratic Bezier SVG path string.
 */
export function buildFreehandSvgPath(points: CanvasPathPoint[]): string {
  if (points.length === 0) return "";
  if (points.length === 1) {
    const p = points[0];
    return `M ${p.x.toFixed(1)} ${p.y.toFixed(1)} L ${(p.x + 0.5).toFixed(1)} ${(p.y + 0.5).toFixed(1)}`;
  }
  if (points.length === 2) {
    return `M ${points[0].x.toFixed(1)} ${points[0].y.toFixed(1)} L ${points[1].x.toFixed(1)} ${points[1].y.toFixed(1)}`;
  }
  let d = `M ${points[0].x.toFixed(1)} ${points[0].y.toFixed(1)}`;
  for (let i = 1; i < points.length - 1; i++) {
    const mx = (points[i].x + points[i + 1].x) / 2;
    const my = (points[i].y + points[i + 1].y) / 2;
    d += ` Q ${points[i].x.toFixed(1)} ${points[i].y.toFixed(1)} ${mx.toFixed(1)} ${my.toFixed(1)}`;
  }
  const end = points[points.length - 1];
  d += ` L ${end.x.toFixed(1)} ${end.y.toFixed(1)}`;
  return d;
}

export function buildStrokeSvgPath(
  points: CanvasPathPoint[],
  smooth = true
): string {
  if (!smooth) {
    if (points.length === 0) return "";
    return points
      .map((p, i) => `${i === 0 ? "M" : "L"} ${p.x.toFixed(1)} ${p.y.toFixed(1)}`)
      .join(" ");
  }
  return buildFreehandSvgPath(points);
}

/**
 * Normalize world-space points into a JSON Canvas-compatible node whose
 * `pwPathPoints` are stored relative to `(x, y)` so drag/resize/culling work naturally.
 */
export function normalizeStrokeToNode(params: {
  id: string;
  kind: "freehand" | "line";
  worldPoints: CanvasPathPoint[];
  stroke?: string;
  strokeWidth?: number;
  layerId?: string;
  startArrow?: CanvasArrowHead;
  endArrow?: CanvasArrowHead;
}): JsonCanvasNode | null {
  const simplified =
    params.kind === "freehand"
      ? simplifyPoints(params.worldPoints, 2.0)
      : params.worldPoints.slice(0, 2);
  if (simplified.length < 2) return null;

  const pad = Math.max(8, (params.strokeWidth ?? 2.5) * 2);
  let minX = Infinity;
  let minY = Infinity;
  let maxX = -Infinity;
  let maxY = -Infinity;
  for (const p of simplified) {
    minX = Math.min(minX, p.x);
    minY = Math.min(minY, p.y);
    maxX = Math.max(maxX, p.x);
    maxY = Math.max(maxY, p.y);
  }
  const x = Math.round(minX - pad);
  const y = Math.round(minY - pad);
  const width = Math.max(20, Math.round(maxX - minX + pad * 2));
  const height = Math.max(20, Math.round(maxY - minY + pad * 2));

  return {
    id: params.id,
    type: "text",
    x,
    y,
    width,
    height,
    text: "",
    pwKind: params.kind,
    pwPathPoints: simplified.map((p) => ({
      x: Number((p.x - x).toFixed(1)),
      y: Number((p.y - y).toFixed(1)),
    })),
    pwStyle: {
      stroke: params.stroke || "var(--text-primary)",
      strokeWidth: params.strokeWidth ?? 2.5,
      fill: "transparent",
    },
    pwLayerId: params.layerId,
    pwStartArrow: params.startArrow,
    pwEndArrow: params.endArrow ?? (params.kind === "line" ? "arrow" : "none"),
  };
}
