import type {
  CanvasArrowHead,
  CanvasEdgePathStyle,
  CanvasPort,
  CanvasWaypoint,
  JsonCanvasEdge,
  JsonCanvasNode,
  JsonCanvasSide,
} from "@/contracts";
import { buildEdgePath, getNodeRect, type WorldRect } from "./canvas-geometry";
import { getShapePerimeterPointAtSide } from "./engine/perimeter";

export interface Point2D {
  x: number;
  y: number;
}

export interface ArrowMarkerSpec {
  d: string;
  filled: boolean;
  refX: number;
  width?: number;
  height?: number;
  refY?: number;
  fillColor?: "stroke" | "surface";
}

/**
 * Compute world-space anchor coordinates on a node supporting normalized
 * port offset [0..1] (default 0.5 center), true shape contour, optional
 * structured-table `rowIndex`, and node rotation (`pwRotation`).
 */
export function getPortAnchorPoint(
  node: JsonCanvasNode,
  side: JsonCanvasSide,
  offset = 0.5,
  rowIndex?: number
): Point2D {
  const pt = getShapePerimeterPointAtSide(node, side, offset, rowIndex);
  return { x: pt.x, y: pt.y };
}

export function resolveEdgePort(
  edgeSide: JsonCanvasSide | undefined,
  port: CanvasPort | undefined,
  fallbackSide: JsonCanvasSide
): { side: JsonCanvasSide; offset: number; rowIndex?: number } {
  if (port) {
    return {
      side: port.side,
      offset: port.offset ?? 0.5,
      rowIndex: port.rowIndex,
    };
  }
  return { side: edgeSide || fallbackSide, offset: 0.5 };
}

export function resolveEdgeArrowHead(
  edge: Pick<JsonCanvasEdge, "fromEnd" | "toEnd" | "pwFromArrow" | "pwToArrow">,
  end: "from" | "to"
): CanvasArrowHead {
  if (end === "from") {
    if (edge.pwFromArrow) return edge.pwFromArrow;
    return edge.fromEnd === "arrow" ? "arrow" : "none";
  }
  if (edge.pwToArrow) return edge.pwToArrow;
  return edge.toEnd === "none" ? "none" : "arrow";
}

function segmentIntersectsRect(
  a: Point2D,
  b: Point2D,
  rect: WorldRect,
  margin = 12
): boolean {
  const minX = Math.min(a.x, b.x);
  const maxX = Math.max(a.x, b.x);
  const minY = Math.min(a.y, b.y);
  const maxY = Math.max(a.y, b.y);
  const rx0 = rect.x - margin;
  const ry0 = rect.y - margin;
  const rx1 = rect.x + rect.width + margin;
  const ry1 = rect.y + rect.height + margin;

  if (Math.abs(a.x - b.x) < 0.5) {
    return a.x > rx0 && a.x < rx1 && maxY > ry0 && minY < ry1;
  }
  if (Math.abs(a.y - b.y) < 0.5) {
    return a.y > ry0 && a.y < ry1 && maxX > rx0 && minX < rx1;
  }
  return !(maxX < rx0 || minX > rx1 || maxY < ry0 || minY > ry1);
}

/**
 * Sample a point at normalized arc-length `t` in [0..1] along a polyline.
 */
export function samplePointAlongPolyline(
  pts: Point2D[],
  t = 0.5
): Point2D {
  if (pts.length === 0) return { x: 0, y: 0 };
  if (pts.length === 1) return pts[0];
  const clamped = Math.max(0.05, Math.min(0.95, t));
  const lengths: number[] = [];
  let total = 0;
  for (let i = 0; i < pts.length - 1; i++) {
    const segLen = Math.hypot(pts[i + 1].x - pts[i].x, pts[i + 1].y - pts[i].y);
    lengths.push(segLen);
    total += segLen;
  }
  if (total < 0.001) return pts[0];
  const target = total * clamped;
  let acc = 0;
  for (let i = 0; i < lengths.length; i++) {
    const len = lengths[i];
    if (acc + len >= target || i === lengths.length - 1) {
      const localT = len > 0.001 ? (target - acc) / len : 0;
      return {
        x: pts[i].x + (pts[i + 1].x - pts[i].x) * localT,
        y: pts[i].y + (pts[i + 1].y - pts[i].y) * localT,
      };
    }
    acc += len;
  }
  return pts[pts.length - 1];
}

function fmtNum(n: number): string {
  return String(Number(n.toFixed(1)));
}

/**
 * Convert a polyline into an SVG path string with optional rounded corners.
 */
function buildPolylinePath(pts: Point2D[], rounded = false, radius = 10): string {
  if (pts.length === 0) return "";
  if (!rounded || pts.length < 3) {
    return pts
      .map((pt, i) => `${i === 0 ? "M" : "L"} ${fmtNum(pt.x)} ${fmtNum(pt.y)}`)
      .join(" ");
  }
  const parts: string[] = [`M ${fmtNum(pts[0].x)} ${fmtNum(pts[0].y)}`];
  for (let i = 1; i < pts.length - 1; i++) {
    const prev = pts[i - 1];
    const curr = pts[i];
    const next = pts[i + 1];
    const d1 = Math.hypot(curr.x - prev.x, curr.y - prev.y);
    const d2 = Math.hypot(next.x - curr.x, next.y - curr.y);
    const r = Math.min(radius, d1 / 2, d2 / 2);
    if (r < 1) {
      parts.push(`L ${fmtNum(curr.x)} ${fmtNum(curr.y)}`);
      continue;
    }
    const pStart = {
      x: curr.x - ((curr.x - prev.x) / d1) * r,
      y: curr.y - ((curr.y - prev.y) / d1) * r,
    };
    const pEnd = {
      x: curr.x + ((next.x - curr.x) / d2) * r,
      y: curr.y + ((next.y - curr.y) / d2) * r,
    };
    parts.push(`L ${fmtNum(pStart.x)} ${fmtNum(pStart.y)}`);
    parts.push(
      `Q ${fmtNum(curr.x)} ${fmtNum(curr.y)} ${fmtNum(pEnd.x)} ${fmtNum(pEnd.y)}`
    );
  }
  const last = pts[pts.length - 1];
  parts.push(`L ${fmtNum(last.x)} ${fmtNum(last.y)}`);
  return parts.join(" ");
}

/**
 * Lightweight obstacle-aware orthogonal detour router with rounded corners,
 * smooth waypoint bezier, and accurate arc-length label placement.
 */
export function buildRoutedEdgePath(
  p1: Point2D,
  s1: JsonCanvasSide,
  p2: Point2D,
  s2: JsonCanvasSide,
  style: CanvasEdgePathStyle = "bezier",
  options?: {
    waypoints?: CanvasWaypoint[];
    obstacles?: JsonCanvasNode[];
    autoRoute?: boolean;
    rounded?: boolean;
    labelOffset?: number;
  }
): { d: string; midX: number; midY: number; points: Point2D[] } {
  const rounded = options?.rounded ?? false;
  const labelT = options?.labelOffset ?? 0.5;
  const waypoints = options?.waypoints;

  if (waypoints && waypoints.length > 0) {
    const pts: Point2D[] = [p1, ...waypoints, p2];
    let d: string;
    let routePts = pts;
    if (style === "orthogonal") {
      const ortho: Point2D[] = [pts[0]];
      for (let i = 0; i < pts.length - 1; i++) {
        const a = pts[i];
        const b = pts[i + 1];
        if (Math.abs(a.x - b.x) > 1 && Math.abs(a.y - b.y) > 1) {
          ortho.push({ x: b.x, y: a.y });
        }
        ortho.push(b);
      }
      routePts = ortho;
      d = buildPolylinePath(ortho, rounded, 10);
    } else if (style === "bezier" && pts.length >= 3) {
      d = `M ${pts[0].x.toFixed(1)} ${pts[0].y.toFixed(1)}`;
      for (let i = 1; i < pts.length - 2; i++) {
        const xc = (pts[i].x + pts[i + 1].x) / 2;
        const yc = (pts[i].y + pts[i + 1].y) / 2;
        d += ` Q ${pts[i].x.toFixed(1)} ${pts[i].y.toFixed(1)} ${xc.toFixed(1)} ${yc.toFixed(1)}`;
      }
      const ctrl = pts[pts.length - 2];
      const end = pts[pts.length - 1];
      d += ` Q ${ctrl.x.toFixed(1)} ${ctrl.y.toFixed(1)} ${end.x.toFixed(1)} ${end.y.toFixed(1)}`;
    } else {
      d = buildPolylinePath(pts, rounded, 8);
    }
    const labelPt = samplePointAlongPolyline(routePts, labelT);
    return { d, midX: labelPt.x, midY: labelPt.y, points: routePts };
  }

  if (
    style === "orthogonal" &&
    options?.autoRoute &&
    options.obstacles &&
    options.obstacles.length <= 300
  ) {
    const pad = 28;
    const isH1 = s1 === "left" || s1 === "right";
    const isH2 = s2 === "left" || s2 === "right";
    const out1: Point2D = {
      x: p1.x + (s1 === "right" ? pad : s1 === "left" ? -pad : 0),
      y: p1.y + (s1 === "bottom" ? pad : s1 === "top" ? -pad : 0),
    };
    const out2: Point2D = {
      x: p2.x + (s2 === "right" ? pad : s2 === "left" ? -pad : 0),
      y: p2.y + (s2 === "bottom" ? pad : s2 === "top" ? -pad : 0),
    };
    const rects = options.obstacles.map((n) => getNodeRect(n));

    const findBlockingRects = (pts: Point2D[]) => {
      const hits: WorldRect[] = [];
      for (const r of rects) {
        for (let i = 0; i < pts.length - 1; i++) {
          if (segmentIntersectsRect(pts[i], pts[i + 1], r, 10)) {
            hits.push(r);
            break;
          }
        }
      }
      return hits;
    };

    const midX = (out1.x + out2.x) / 2;
    const midY = (out1.y + out2.y) / 2;
    const primary: Point2D[] =
      isH1 && isH2
        ? [p1, out1, { x: midX, y: out1.y }, { x: midX, y: out2.y }, out2, p2]
        : [p1, out1, { x: out1.x, y: midY }, { x: out2.x, y: midY }, out2, p2];

    const blocking = findBlockingRects(primary.slice(1, -1));
    let chosen = primary;

    if (blocking.length > 0) {
      const minY = Math.min(out1.y, out2.y, ...blocking.map((r) => r.y)) - 34;
      const maxY =
        Math.max(out1.y, out2.y, ...blocking.map((r) => r.y + r.height)) + 34;
      const minX = Math.min(out1.x, out2.x, ...blocking.map((r) => r.x)) - 34;
      const maxX =
        Math.max(out1.x, out2.x, ...blocking.map((r) => r.x + r.width)) + 34;

      const detours: Point2D[][] = [
        [p1, out1, { x: out1.x, y: minY }, { x: out2.x, y: minY }, out2, p2],
        [p1, out1, { x: out1.x, y: maxY }, { x: out2.x, y: maxY }, out2, p2],
        [p1, out1, { x: minX, y: out1.y }, { x: minX, y: out2.y }, out2, p2],
        [p1, out1, { x: maxX, y: out1.y }, { x: maxX, y: out2.y }, out2, p2],
      ];
      const clear = detours.find(
        (cand) => findBlockingRects(cand.slice(1, -1)).length === 0
      );
      if (clear) chosen = clear;
    }

    const d = buildPolylinePath(chosen, rounded, 10);
    const labelPt = samplePointAlongPolyline(chosen, labelT);
    return { d, midX: labelPt.x, midY: labelPt.y, points: chosen };
  }

  if (style === "orthogonal") {
    const orthoPts = computeDefaultOrthogonalPoints(p1, s1, p2, s2);
    const d = buildPolylinePath(orthoPts, rounded, 10);
    const labelPt = samplePointAlongPolyline(orthoPts, labelT);
    return { d, midX: labelPt.x, midY: labelPt.y, points: orthoPts };
  }

  const base = buildEdgePath(p1, s1, p2, s2, style);
  const pts = [p1, { x: base.midX, y: base.midY }, p2];
  if (Math.abs(labelT - 0.5) > 0.01) {
    const sampled = samplePointAlongPolyline(pts, labelT);
    return { d: base.d, midX: sampled.x, midY: sampled.y, points: pts };
  }
  return { ...base, points: pts };
}

/**
 * Compute explicit orthogonal polyline vertices matching draw.io's step routing.
 */
export function computeDefaultOrthogonalPoints(
  p1: Point2D,
  s1: JsonCanvasSide,
  p2: Point2D,
  s2: JsonCanvasSide,
  stub = 24
): Point2D[] {
  const isH1 = s1 === "left" || s1 === "right";
  const isH2 = s2 === "left" || s2 === "right";
  const out1: Point2D = {
    x: p1.x + (s1 === "right" ? stub : s1 === "left" ? -stub : 0),
    y: p1.y + (s1 === "bottom" ? stub : s1 === "top" ? -stub : 0),
  };
  const out2: Point2D = {
    x: p2.x + (s2 === "right" ? stub : s2 === "left" ? -stub : 0),
    y: p2.y + (s2 === "bottom" ? stub : s2 === "top" ? -stub : 0),
  };
  const raw: Point2D[] = [p1, out1];
  if (isH1 && isH2) {
    const midX = (out1.x + out2.x) / 2;
    raw.push({ x: midX, y: out1.y }, { x: midX, y: out2.y });
  } else if (!isH1 && !isH2) {
    const midY = (out1.y + out2.y) / 2;
    raw.push({ x: out1.x, y: midY }, { x: out2.x, y: midY });
  } else if (isH1) {
    raw.push({ x: out2.x, y: out1.y });
  } else {
    raw.push({ x: out1.x, y: out2.y });
  }
  raw.push(out2, p2);
  return simplifyOrthogonalPoints(raw, 2);
}

/**
 * Remove duplicate and collinear points from an orthogonal polyline.
 */
export function simplifyOrthogonalPoints(
  pts: Point2D[],
  tolerance = 4
): Point2D[] {
  const deduped: Point2D[] = [];
  for (const pt of pts) {
    const prev = deduped[deduped.length - 1];
    if (!prev || Math.hypot(pt.x - prev.x, pt.y - prev.y) > tolerance) {
      deduped.push({ x: Math.round(pt.x), y: Math.round(pt.y) });
    }
  }
  if (deduped.length <= 2) return deduped;
  const out: Point2D[] = [deduped[0]];
  for (let i = 1; i < deduped.length - 1; i++) {
    const a = out[out.length - 1];
    const b = deduped[i];
    const c = deduped[i + 1];
    const sameX =
      Math.abs(a.x - b.x) <= tolerance && Math.abs(b.x - c.x) <= tolerance;
    const sameY =
      Math.abs(a.y - b.y) <= tolerance && Math.abs(b.y - c.y) <= tolerance;
    if (sameX || sameY) continue;
    out.push(b);
  }
  out.push(deduped[deduped.length - 1]);
  return out;
}

export interface OrthogonalSegmentHandle {
  segIndex: number;
  orientation: "horizontal" | "vertical";
  midX: number;
  midY: number;
  length: number;
}

/**
 * Extract draggable interior segment handles for orthogonal connectors (draw.io style).
 */
export function getOrthogonalSegmentHandles(
  points: Point2D[]
): OrthogonalSegmentHandle[] {
  if (points.length < 3) return [];
  const handles: OrthogonalSegmentHandle[] = [];
  for (let i = 0; i < points.length - 1; i++) {
    const a = points[i];
    const b = points[i + 1];
    const dx = Math.abs(b.x - a.x);
    const dy = Math.abs(b.y - a.y);
    const isH = dy <= 3 && dx >= 24;
    const isV = dx <= 3 && dy >= 24;
    if (!isH && !isV) continue;
    handles.push({
      segIndex: i,
      orientation: isH ? "horizontal" : "vertical",
      midX: (a.x + b.x) / 2,
      midY: (a.y + b.y) / 2,
      length: isH ? dx : dy,
    });
  }
  return handles;
}

/**
 * Shift a horizontal or vertical segment of an orthogonal polyline to `(wx, wy)`
 * and return the updated interior waypoints array (`points.slice(1, -1)`).
 */
export function dragOrthogonalSegmentToWaypoints(
  points: Point2D[],
  segIndex: number,
  orientation: "horizontal" | "vertical",
  wx: number,
  wy: number
): CanvasWaypoint[] {
  if (points.length < 3 || segIndex < 0 || segIndex >= points.length - 1) {
    return points.slice(1, -1);
  }
  const next = points.map((p) => ({ x: Math.round(p.x), y: Math.round(p.y) }));
  const targetCoord = Math.round(orientation === "horizontal" ? wy : wx);
  const aIdx = segIndex;
  const bIdx = segIndex + 1;

  if (aIdx === 0) {
    // First segment connected to node: insert a movable bend right after start
    const anchor = next[0];
    if (orientation === "horizontal") {
      next.splice(1, 0, { x: anchor.x, y: targetCoord });
      next[2] = { x: next[2].x, y: targetCoord };
    } else {
      next.splice(1, 0, { x: targetCoord, y: anchor.y });
      next[2] = { x: targetCoord, y: next[2].y };
    }
  } else if (bIdx === next.length - 1) {
    // Last segment connected to target node: insert a movable bend right before end
    const anchor = next[next.length - 1];
    if (orientation === "horizontal") {
      next[aIdx] = { x: next[aIdx].x, y: targetCoord };
      next.splice(next.length - 1, 0, { x: anchor.x, y: targetCoord });
    } else {
      next[aIdx] = { x: targetCoord, y: next[aIdx].y };
      next.splice(next.length - 1, 0, { x: targetCoord, y: anchor.y });
    }
  } else {
    if (orientation === "horizontal") {
      next[aIdx].y = targetCoord;
      next[bIdx].y = targetCoord;
    } else {
      next[aIdx].x = targetCoord;
      next[bIdx].x = targetCoord;
    }
  }

  return simplifyOrthogonalPoints(next, 2).slice(1, -1);
}

export function getArrowMarkerPath(head: CanvasArrowHead): ArrowMarkerSpec | null {
  switch (head) {
    case "none":
      return null;
    case "arrow":
      return { d: "M 0 1.5 L 9 5 L 0 8.5 z", filled: true, refX: 8.5 };
    case "open":
      return { d: "M 1 1.5 L 8.5 5 L 1 8.5", filled: false, refX: 8 };
    case "diamond":
    case "uml_composition":
      return { d: "M 0 5 L 5 1.5 L 10 5 L 5 8.5 z", filled: true, refX: 9.5 };
    case "diamond_open":
    case "uml_aggregation":
      return {
        d: "M 0 5 L 5 1.5 L 10 5 L 5 8.5 z",
        filled: true,
        fillColor: "surface",
        refX: 9.5,
      };
    case "circle":
      return {
        d: "M 5 1.5 A 3.5 3.5 0 1 0 5 8.5 A 3.5 3.5 0 1 0 5 1.5 z",
        filled: true,
        refX: 5,
      };
    case "circle_open":
      return {
        d: "M 5 1.5 A 3.5 3.5 0 1 0 5 8.5 A 3.5 3.5 0 1 0 5 1.5 z",
        filled: true,
        fillColor: "surface",
        refX: 5,
      };
    case "uml_inheritance":
      return {
        d: "M 0 1 L 9.5 5 L 0 9 z",
        filled: true,
        fillColor: "surface",
        refX: 9,
      };
    case "erd_one":
      return { d: "M 6 1 L 6 9", filled: false, refX: 9 };
    case "erd_only_one":
      return { d: "M 4 1 L 4 9 M 7 1 L 7 9", filled: false, refX: 9 };
    case "erd_zero_one":
      return {
        d: "M 3 5 m -2.2 0 a 2.2 2.2 0 1 0 4.4 0 a 2.2 2.2 0 1 0 -4.4 0 M 7.5 1 L 7.5 9",
        filled: false,
        refX: 9.5,
      };
    case "erd_many":
      return { d: "M 10 1 L 2 5 L 10 9 M 2 5 L 10 5", filled: false, refX: 9.5 };
    case "erd_one_many":
      return {
        d: "M 10 1 L 3 5 L 10 9 M 2.5 1 L 2.5 9 M 3 5 L 10 5",
        filled: false,
        refX: 9.5,
      };
    case "erd_zero_many":
      return {
        d: "M 10 1 L 4.5 5 L 10 9 M 2 5 m -1.8 0 a 1.8 1.8 0 1 0 3.6 0 a 1.8 1.8 0 1 0 -3.6 0 M 4.5 5 L 10 5",
        filled: false,
        refX: 9.5,
      };
  }
}
