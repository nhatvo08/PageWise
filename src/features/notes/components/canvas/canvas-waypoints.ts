import type { CanvasWaypoint, JsonCanvasSide } from "@/contracts";
import type { Point2D } from "./canvas-routing";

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
