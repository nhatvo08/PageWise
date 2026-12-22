export interface SegPt {
  x: number;
  y: number;
}

export interface LineSegment {
  edgeId: string;
  a: SegPt;
  b: SegPt;
}

export interface JumpCrossing {
  t: number; // [0..1] along the segment
  x: number;
  y: number;
}

/**
 * Extract straight segments from a routed edge polyline.
 */
export function polylineToSegments(
  edgeId: string,
  points: SegPt[]
): LineSegment[] {
  const segs: LineSegment[] = [];
  for (let i = 0; i < points.length - 1; i++) {
    const a = points[i];
    const b = points[i + 1];
    if (Math.hypot(b.x - a.x, b.y - a.y) > 4) {
      segs.push({ edgeId, a, b });
    }
  }
  return segs;
}

function properSegmentIntersection(
  s1: LineSegment,
  s2: LineSegment
): { t1: number; t2: number; x: number; y: number } | null {
  const dx1 = s1.b.x - s1.a.x;
  const dy1 = s1.b.y - s1.a.y;
  const dx2 = s2.b.x - s2.a.x;
  const dy2 = s2.b.y - s2.a.y;
  const denom = dx1 * dy2 - dy1 * dx2;
  if (Math.abs(denom) < 1e-4) return null; // parallel or collinear

  const wx = s2.a.x - s1.a.x;
  const wy = s2.a.y - s1.a.y;
  const t1 = (wx * dy2 - wy * dx2) / denom;
  const t2 = (wx * dy1 - wy * dx1) / denom;

  // Exclude endpoints (avoid arcs at shared nodes/waypoints)
  const margin = 0.04;
  if (
    t1 > margin &&
    t1 < 1 - margin &&
    t2 > margin &&
    t2 < 1 - margin
  ) {
    return {
      t1,
      t2,
      x: s1.a.x + dx1 * t1,
      y: s1.a.y + dy1 * t1,
    };
  }
  return null;
}

/**
 * Compute jump crossings for each edge against all *earlier* edges in draw order,
 * mirroring app.diagrams.net's arc/gap bridge behavior.
 */
export function computeEdgeJumpCrossings(
  edgePolylines: Array<{ edgeId: string; points: SegPt[] }>,
  jumpRadius = 7
): Map<string, Map<number, JumpCrossing[]>> {
  const result = new Map<string, Map<number, JumpCrossing[]>>();
  const priorSegs: LineSegment[] = [];

  // Hard guard for huge graphs (> 250 edges) to maintain 60fps
  if (edgePolylines.length > 250) return result;

  for (const item of edgePolylines) {
    const segs = polylineToSegments(item.edgeId, item.points);
    for (let segIdx = 0; segIdx < segs.length; segIdx++) {
      const cur = segs[segIdx];
      const segLen = Math.hypot(cur.b.x - cur.a.x, cur.b.y - cur.a.y);
      if (segLen < jumpRadius * 3) continue;

      const hits: JumpCrossing[] = [];
      for (const other of priorSegs) {
        if (other.edgeId === cur.edgeId) continue;
        const inter = properSegmentIntersection(cur, other);
        if (inter) {
          // Deduplicate crossings that are closer than 2*jumpRadius
          if (!hits.some((h) => Math.hypot(h.x - inter.x, h.y - inter.y) < jumpRadius * 2.1)) {
            hits.push({ t: inter.t1, x: inter.x, y: inter.y });
          }
        }
      }
      if (hits.length > 0) {
        hits.sort((a, b) => a.t - b.t);
        if (!result.has(item.edgeId)) result.set(item.edgeId, new Map());
        result.get(item.edgeId)!.set(segIdx, hits);
      }
    }
    priorSegs.push(...segs);
  }

  return result;
}

/**
 * Render a polyline SVG path injecting semicircular bridge arcs (`arc`) or
 * clean breaks (`gap`) at every detected crossing.
 */
export function buildJumpAwareSvgPath(
  points: SegPt[],
  crossingsBySeg: Map<number, JumpCrossing[]> | undefined,
  style: "arc" | "gap",
  radius = 7
): string {
  if (points.length < 2) return "";
  const f = (n: number) => String(Number(n.toFixed(1)));
  const parts: string[] = [`M ${f(points[0].x)} ${f(points[0].y)}`];

  for (let i = 0; i < points.length - 1; i++) {
    const a = points[i];
    const b = points[i + 1];
    const hits = crossingsBySeg?.get(i);
    if (!hits || hits.length === 0) {
      parts.push(`L ${f(b.x)} ${f(b.y)}`);
      continue;
    }
    const len = Math.hypot(b.x - a.x, b.y - a.y);
    const ux = (b.x - a.x) / len;
    const uy = (b.y - a.y) / len;

    for (const h of hits) {
      const preX = h.x - ux * radius;
      const preY = h.y - uy * radius;
      const postX = h.x + ux * radius;
      const postY = h.y + uy * radius;
      parts.push(`L ${f(preX)} ${f(preY)}`);
      if (style === "arc") {
        parts.push(
          `A ${radius} ${radius} 0 0 1 ${f(postX)} ${f(postY)}`
        );
      } else {
        parts.push(`M ${f(postX)} ${f(postY)}`);
      }
    }
    parts.push(`L ${f(b.x)} ${f(b.y)}`);
  }

  return parts.join(" ");
}
