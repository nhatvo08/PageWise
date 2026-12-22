import { resolveShapeDefinition } from "@/core/shapes";
import type {
  CanvasShapeParams,
  CanvasShapeType,
  JsonCanvasNode,
  JsonCanvasSide,
} from "@/contracts";
import { getEffectiveNodeHeight } from "../canvas-geometry";

export interface Pt {
  x: number;
  y: number;
}

export interface LocalWorldPt {
  lx: number;
  ly: number;
  x: number;
  y: number;
}

function rotatePt(p: Pt, cx: number, cy: number, deg: number): Pt {
  if (!deg || Math.abs(deg) < 0.01) return p;
  const rad = (deg * Math.PI) / 180;
  const cos = Math.cos(rad);
  const sin = Math.sin(rad);
  const dx = p.x - cx;
  const dy = p.y - cy;
  return { x: cx + dx * cos - dy * sin, y: cy + dx * sin + dy * cos };
}

function rayIntersectSegment(
  origin: Pt,
  dir: Pt,
  a: Pt,
  b: Pt
): number | null {
  const vx = b.x - a.x;
  const vy = b.y - a.y;
  const denom = dir.x * vy - dir.y * vx;
  if (Math.abs(denom) < 1e-6) return null;
  const wx = a.x - origin.x;
  const wy = a.y - origin.y;
  const t = (wx * vy - wy * vx) / denom;
  const u = (wx * dir.y - wy * dir.x) / denom;
  if (t >= 0 && u >= -1e-6 && u <= 1 + 1e-6) return t;
  return null;
}

export function getLegacyPolygonVertices(
  shape: CanvasShapeType,
  w: number,
  h: number,
  params?: CanvasShapeParams
): Pt[] | null {
  const hw = w / 2;
  const hh = h / 2;
  switch (shape) {
    case "diamond":
    case "erd_relationship":
    case "bpmn_gateway_xor":
    case "bpmn_gateway_and":
    case "bpmn_gateway_or":
      return [
        { x: 0, y: -hh },
        { x: hw, y: 0 },
        { x: 0, y: hh },
        { x: -hw, y: 0 },
      ];
    case "triangle":
      return [
        { x: 0, y: -hh },
        { x: hw, y: hh },
        { x: -hw, y: hh },
      ];
    case "merge":
      return [
        { x: -hw, y: -hh },
        { x: hw, y: -hh },
        { x: 0, y: hh },
      ];
    case "hexagon":
    case "k8s_pod":
    case "k8s_node":
    case "k8s_cluster": {
      const insetRatio = params?.inset ?? 0.2;
      const inset = Math.min(hw * 0.9, w * insetRatio);
      return [
        { x: -hw + inset, y: -hh },
        { x: hw - inset, y: -hh },
        { x: hw, y: 0 },
        { x: hw - inset, y: hh },
        { x: -hw + inset, y: hh },
        { x: -hw, y: 0 },
      ];
    }
    case "parallelogram": {
      const skewRatio = params?.skew ?? 0.18;
      const skew = Math.min(hw * 0.85, w * skewRatio);
      return [
        { x: -hw + skew, y: -hh },
        { x: hw, y: -hh },
        { x: hw - skew, y: hh },
        { x: -hw, y: hh },
      ];
    }
    case "trapezoid": {
      const insetRatio = params?.inset ?? 0.18;
      const inset = Math.min(hw * 0.85, w * insetRatio);
      return [
        { x: -hw + inset, y: -hh },
        { x: hw - inset, y: -hh },
        { x: hw, y: hh },
        { x: -hw, y: hh },
      ];
    }
    case "pentagon":
      return [
        { x: 0, y: -hh },
        { x: hw, y: -hh + h * 0.38 },
        { x: hw - w * 0.19, y: hh },
        { x: -hw + w * 0.19, y: hh },
        { x: -hw, y: -hh + h * 0.38 },
      ];
    case "octagon": {
      const cutRatio = params?.cut ?? 0.29;
      const c = Math.min(w, h) * cutRatio;
      return [
        { x: -hw + c, y: -hh },
        { x: hw - c, y: -hh },
        { x: hw, y: -hh + c },
        { x: hw, y: hh - c },
        { x: hw - c, y: hh },
        { x: -hw + c, y: hh },
        { x: -hw, y: hh - c },
        { x: -hw, y: -hh + c },
      ];
    }
    case "chevron": {
      const head = Math.min(w * 0.45, w * (params?.headLength ?? 0.2));
      return [
        { x: -hw, y: -hh },
        { x: hw - head, y: -hh },
        { x: hw, y: 0 },
        { x: hw - head, y: hh },
        { x: -hw, y: hh },
        { x: -hw + head, y: 0 },
      ];
    }
    case "logic_not":
    case "elec_amp":
      return [
        { x: -hw, y: -hh },
        { x: hw, y: 0 },
        { x: -hw, y: hh },
      ];
    default:
      return null;
  }
}

export function isLegacyEllipticalShape(shape?: CanvasShapeType): boolean {
  return (
    shape === "ellipse" ||
    shape === "uml_usecase" ||
    shape === "erd_attribute" ||
    shape === "cloud" ||
    shape === "bpmn_event_start" ||
    shape === "bpmn_event_intermediate" ||
    shape === "bpmn_event_end" ||
    shape === "venn_circle" ||
    shape === "target" ||
    shape === "globe"
  );
}

function getPolygonVertices(
  shape: CanvasShapeType,
  w: number,
  h: number,
  params?: CanvasShapeParams
): Pt[] | null {
  const def = resolveShapeDefinition(shape);
  if (def?.getPolygonVertices) {
    return def.getPolygonVertices(w, h, params as Record<string, number | undefined>);
  }
  return getLegacyPolygonVertices(shape, w, h, params);
}

export function isEllipticalShape(shape?: CanvasShapeType): boolean {
  const def = resolveShapeDefinition(shape);
  if (def?.isElliptical !== undefined) return def.isElliptical;
  return isLegacyEllipticalShape(shape);
}

/**
 * Compute exact floating perimeter intersection point on a node's true shape
 * boundary along the ray from the node center toward `target`.
 * Fully rotation-aware and parametric-aware.
 */
export function getFloatingPerimeterPoint(
  node: JsonCanvasNode,
  target: Pt,
  padding = 0
): Pt {
  const h = getEffectiveNodeHeight(node);
  const w = node.width;
  const cx = node.x + w / 2;
  const cy = node.y + h / 2;
  const rot = node.pwRotation ?? 0;

  const localTarget = rotatePt(target, cx, cy, -rot);
  const dx = localTarget.x - cx;
  const dy = localTarget.y - cy;
  const len = Math.hypot(dx, dy);
  if (len < 1e-4) {
    return rotatePt({ x: cx + w / 2 + padding, y: cy }, cx, cy, rot);
  }
  const dir = { x: dx / len, y: dy / len };
  const localHit = rayHitLocalShape(
    node.pwShape ?? "rect",
    w,
    h,
    dir,
    padding,
    node.pwShapeParams
  );
  return rotatePt({ x: cx + localHit.x, y: cy + localHit.y }, cx, cy, rot);
}

function rayHitLocalShape(
  shape: CanvasShapeType,
  w: number,
  h: number,
  dir: Pt,
  padding = 0,
  params?: CanvasShapeParams
): Pt {
  const hw = w / 2 + padding;
  const hh = h / 2 + padding;

  if (isEllipticalShape(shape)) {
    const denom = Math.sqrt(
      (dir.x * dir.x) / (hw * hw) + (dir.y * dir.y) / (hh * hh)
    );
    const t = denom > 1e-6 ? 1 / denom : hw;
    return { x: dir.x * t, y: dir.y * t };
  }

  const poly = getPolygonVertices(shape, w + padding * 2, h + padding * 2, params);
  if (poly) {
    let bestT = Infinity;
    for (let i = 0; i < poly.length; i++) {
      const a = poly[i];
      const b = poly[(i + 1) % poly.length];
      const t = rayIntersectSegment({ x: 0, y: 0 }, dir, a, b);
      if (t !== null && t < bestT) bestT = t;
    }
    if (Number.isFinite(bestT)) {
      return { x: dir.x * bestT, y: dir.y * bestT };
    }
  }

  const tx = Math.abs(dir.x) > 1e-6 ? hw / Math.abs(dir.x) : Infinity;
  const ty = Math.abs(dir.y) > 1e-6 ? hh / Math.abs(dir.y) : Infinity;
  const t = Math.min(tx, ty);
  return { x: dir.x * t, y: dir.y * t };
}

/**
 * Map a row index in a structured UML/ERD table shape to a normalized vertical
 * offset [0..1] along the node's left/right side.
 */
export function getTableRowAnchorOffset(
  node: JsonCanvasNode,
  rowIndex: number
): number {
  const h = Math.max(40, getEffectiveNodeHeight(node));
  const headerH = 34;
  const rowH = 22;
  const centerY = headerH + 6 + rowIndex * rowH + rowH / 2;
  return Math.max(0.12, Math.min(0.95, centerY / h));
}

/**
 * Compute exact port coordinates on the node's TRUE shape contour for a given
 * side + offset [0..1] (and optional structured-table `rowIndex`).
 * Returns both local unrotated coordinates (`lx`, `ly`) and world coordinates (`x`, `y`).
 */
export function getShapePerimeterPointAtSide(
  node: JsonCanvasNode,
  side: JsonCanvasSide,
  offset = 0.5,
  rowIndex?: number
): LocalWorldPt {
  const w = node.width;
  const h = getEffectiveNodeHeight(node);
  const hw = w / 2;
  const hh = h / 2;
  const effectiveOffset =
    rowIndex !== undefined && (side === "left" || side === "right")
      ? getTableRowAnchorOffset(node, rowIndex)
      : Math.max(0.05, Math.min(0.95, offset));

  const shape = node.pwShape ?? "rect";
  // Box-boundary point
  let bx = hw;
  let by = hh;
  switch (side) {
    case "top":
      bx = w * effectiveOffset;
      by = 0;
      break;
    case "bottom":
      bx = w * effectiveOffset;
      by = h;
      break;
    case "left":
      bx = 0;
      by = h * effectiveOffset;
      break;
    case "right":
      bx = w;
      by = h * effectiveOffset;
      break;
  }

  let lx = bx;
  let ly = by;

  // Project onto true contour for non-rectangular shapes
  if (
    rowIndex === undefined &&
    (isEllipticalShape(shape) ||
      getPolygonVertices(shape, w, h, node.pwShapeParams) !== null)
  ) {
    // At exact cardinal center on symmetric shapes, bbox == contour
    if (isEllipticalShape(shape)) {
      if (side === "top" || side === "bottom") {
        const dxNorm = Math.max(-0.98, Math.min(0.98, (bx - hw) / Math.max(1, hw)));
        const yOff = Math.sqrt(Math.max(0, 1 - dxNorm * dxNorm)) * hh;
        ly = side === "top" ? hh - yOff : hh + yOff;
      } else {
        const dyNorm = Math.max(-0.98, Math.min(0.98, (by - hh) / Math.max(1, hh)));
        const xOff = Math.sqrt(Math.max(0, 1 - dyNorm * dyNorm)) * hw;
        lx = side === "left" ? hw - xOff : hw + xOff;
      }
    } else {
      // Polygon ray cast from center toward box boundary point
      const dx = bx - hw;
      const dy = by - hh;
      const len = Math.hypot(dx, dy);
      if (len > 1e-4) {
        const hit = rayHitLocalShape(
          shape,
          w,
          h,
          { x: dx / len, y: dy / len },
          0,
          node.pwShapeParams
        );
        lx = hw + hit.x;
        ly = hh + hit.y;
      }
    }
  }

  const cx = node.x + hw;
  const cy = node.y + hh;
  const worldPt = rotatePt(
    { x: node.x + lx, y: node.y + ly },
    cx,
    cy,
    node.pwRotation ?? 0
  );
  return { lx, ly, x: worldPt.x, y: worldPt.y };
}

/**
 * Free (Alt-key) perimeter port finder: projects an arbitrary world coordinate
 * onto the closest side + continuous normalized offset [0.05..0.95] on the shape contour.
 */
export function findFreePerimeterPort(
  node: JsonCanvasNode,
  wx: number,
  wy: number
): LocalWorldPt & { side: JsonCanvasSide; offset: number; dist: number } {
  const w = node.width;
  const h = getEffectiveNodeHeight(node);
  const cx = node.x + w / 2;
  const cy = node.y + h / 2;
  const local = rotatePt({ x: wx, y: wy }, cx, cy, -(node.pwRotation ?? 0));
  const rx = Math.max(0, Math.min(w, local.x - node.x));
  const ry = Math.max(0, Math.min(h, local.y - node.y));

  const dTop = ry;
  const dBottom = h - ry;
  const dLeft = rx;
  const dRight = w - rx;
  const minD = Math.min(dTop, dBottom, dLeft, dRight);

  let side: JsonCanvasSide = "right";
  let offset = 0.5;
  if (minD === dTop) {
    side = "top";
    offset = rx / Math.max(1, w);
  } else if (minD === dBottom) {
    side = "bottom";
    offset = rx / Math.max(1, w);
  } else if (minD === dLeft) {
    side = "left";
    offset = ry / Math.max(1, h);
  } else {
    side = "right";
    offset = ry / Math.max(1, h);
  }
  const clampedOffset = Math.max(0.05, Math.min(0.95, Number(offset.toFixed(3))));
  const pt = getShapePerimeterPointAtSide(node, side, clampedOffset);
  return {
    side,
    offset: clampedOffset,
    lx: pt.lx,
    ly: pt.ly,
    x: pt.x,
    y: pt.y,
    dist: Math.hypot(wx - pt.x, wy - pt.y),
  };
}
