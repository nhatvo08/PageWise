import type {
  CanvasEdgePathStyle,
  JsonCanvasNode,
  JsonCanvasSide,
} from "@/contracts";

export interface CanvasCamera {
  x: number;
  y: number;
  zoom: number;
}

export interface WorldRect {
  x: number;
  y: number;
  width: number;
  height: number;
}

export interface SnapGuideLine {
  orientation: "vertical" | "horizontal";
  pos: number;
  from: number;
  to: number;
}

export type ResizeHandle = "n" | "s" | "e" | "w" | "ne" | "nw" | "se" | "sw";

export const CANVAS_GRID_SIZE = 20;
export const CANVAS_MIN_NODE_W = 160;
export const CANVAS_MIN_NODE_H = 72;
export const CANVAS_COLLAPSED_HEIGHT = 40;
export const CANVAS_MIN_ZOOM = 0.15;
export const CANVAS_MAX_ZOOM = 3.0;

export function getEffectiveNodeHeight(node: JsonCanvasNode): number {
  return node.pwCollapsed && node.type !== "group"
    ? CANVAS_COLLAPSED_HEIGHT
    : node.height;
}

export function getNodeRect(node: JsonCanvasNode): WorldRect {
  return {
    x: node.x,
    y: node.y,
    width: node.width,
    height: getEffectiveNodeHeight(node),
  };
}

export function screenToWorld(
  clientX: number,
  clientY: number,
  boardRect: { left: number; top: number },
  cam: CanvasCamera
): { x: number; y: number } {
  return {
    x: (clientX - boardRect.left - cam.x) / cam.zoom,
    y: (clientY - boardRect.top - cam.y) / cam.zoom,
  };
}

export function worldToScreen(
  wx: number,
  wy: number,
  cam: CanvasCamera
): { x: number; y: number } {
  return {
    x: wx * cam.zoom + cam.x,
    y: wy * cam.zoom + cam.y,
  };
}

export function normalizeRect(
  x1: number,
  y1: number,
  x2: number,
  y2: number
): WorldRect {
  return {
    x: Math.min(x1, x2),
    y: Math.min(y1, y2),
    width: Math.abs(x2 - x1),
    height: Math.abs(y2 - y1),
  };
}

export function rectsIntersect(a: WorldRect, b: WorldRect): boolean {
  return (
    a.x <= b.x + b.width &&
    a.x + a.width >= b.x &&
    a.y <= b.y + b.height &&
    a.y + a.height >= b.y
  );
}

export function computeNodesBounds(nodes: JsonCanvasNode[]): WorldRect | null {
  if (nodes.length === 0) return null;
  let minX = Infinity;
  let minY = Infinity;
  let maxX = -Infinity;
  let maxY = -Infinity;
  for (const n of nodes) {
    const r = getNodeRect(n);
    minX = Math.min(minX, r.x);
    minY = Math.min(minY, r.y);
    maxX = Math.max(maxX, r.x + r.width);
    maxY = Math.max(maxY, r.y + r.height);
  }
  return {
    x: minX,
    y: minY,
    width: Math.max(1, maxX - minX),
    height: Math.max(1, maxY - minY),
  };
}

export function hitTestMarquee(
  nodes: JsonCanvasNode[],
  marquee: WorldRect
): string[] {
  const hits: string[] = [];
  for (const n of nodes) {
    const r = getNodeRect(n);
    if (n.type === "group") {
      // Only select groups when marquee encloses them mostly or crosses their header/bounds outside
      const enclosed =
        marquee.x <= r.x &&
        marquee.y <= r.y &&
        marquee.x + marquee.width >= r.x + r.width &&
        marquee.y + marquee.height >= r.y + r.height;
      if (enclosed) hits.push(n.id);
      continue;
    }
    if (rectsIntersect(r, marquee)) {
      hits.push(n.id);
    }
  }
  return hits;
}

export function getContainedNodeIds(
  group: JsonCanvasNode,
  nodes: JsonCanvasNode[]
): string[] {
  const ids: string[] = [];
  for (const other of nodes) {
    if (other.id === group.id) continue;
    const r = getNodeRect(other);
    const cx = r.x + r.width / 2;
    const cy = r.y + r.height / 2;
    if (
      cx >= group.x &&
      cx <= group.x + group.width &&
      cy >= group.y &&
      cy <= group.y + group.height
    ) {
      ids.push(other.id);
    }
  }
  return ids;
}

export function snapValueToGrid(value: number, grid = CANVAS_GRID_SIZE): number {
  return Math.round(value / grid) * grid;
}

/**
 * Computes smart alignment snap delta + visual guide lines when dragging a bounding box
 * against non-selected sibling nodes. Falls back to grid snap if enabled.
 */
export function computeDragSnap(
  movingBounds: WorldRect,
  otherNodes: JsonCanvasNode[],
  options: {
    snapEnabled: boolean;
    zoom: number;
    grid?: number;
    manualGuides?: Array<{ axis: "x" | "y"; pos: number }>;
  }
): { dx: number; dy: number; guides: SnapGuideLine[] } {
  if (!options.snapEnabled) {
    return { dx: 0, dy: 0, guides: [] };
  }

  const threshold = Math.max(5, 8 / Math.max(0.25, options.zoom));
  const grid = options.grid ?? CANVAS_GRID_SIZE;

  const movingXEdges = [
    movingBounds.x,
    movingBounds.x + movingBounds.width / 2,
    movingBounds.x + movingBounds.width,
  ];
  const movingYEdges = [
    movingBounds.y,
    movingBounds.y + movingBounds.height / 2,
    movingBounds.y + movingBounds.height,
  ];

  let bestDx: number | null = null;
  let bestDistX = threshold + 1;
  let snapGuideX: SnapGuideLine | null = null;

  let bestDy: number | null = null;
  let bestDistY = threshold + 1;
  let snapGuideY: SnapGuideLine | null = null;

  for (const other of otherNodes) {
    const r = getNodeRect(other);
    const targetXEdges = [r.x, r.x + r.width / 2, r.x + r.width];
    const targetYEdges = [r.y, r.y + r.height / 2, r.y + r.height];

    for (const mx of movingXEdges) {
      for (const tx of targetXEdges) {
        const d = Math.abs(tx - mx);
        if (d <= threshold && d < bestDistX) {
          bestDistX = d;
          bestDx = tx - mx;
          snapGuideX = {
            orientation: "vertical",
            pos: tx,
            from: Math.min(movingBounds.y, r.y) - 24,
            to: Math.max(movingBounds.y + movingBounds.height, r.y + r.height) + 24,
          };
        }
      }
    }

    for (const my of movingYEdges) {
      for (const ty of targetYEdges) {
        const d = Math.abs(ty - my);
        if (d <= threshold && d < bestDistY) {
          bestDistY = d;
          bestDy = ty - my;
          snapGuideY = {
            orientation: "horizontal",
            pos: ty,
            from: Math.min(movingBounds.x, r.x) - 24,
            to: Math.max(movingBounds.x + movingBounds.width, r.x + r.width) + 24,
          };
        }
      }
    }
  }

  if (options.manualGuides && options.manualGuides.length > 0) {
    for (const mg of options.manualGuides) {
      if (mg.axis === "x") {
        for (const mx of movingXEdges) {
          const d = Math.abs(mg.pos - mx);
          if (d <= threshold && d < bestDistX) {
            bestDistX = d;
            bestDx = mg.pos - mx;
            snapGuideX = {
              orientation: "vertical",
              pos: mg.pos,
              from: movingBounds.y - 40,
              to: movingBounds.y + movingBounds.height + 40,
            };
          }
        }
      } else {
        for (const my of movingYEdges) {
          const d = Math.abs(mg.pos - my);
          if (d <= threshold && d < bestDistY) {
            bestDistY = d;
            bestDy = mg.pos - my;
            snapGuideY = {
              orientation: "horizontal",
              pos: mg.pos,
              from: movingBounds.x - 40,
              to: movingBounds.x + movingBounds.width + 40,
            };
          }
        }
      }
    }
  }

  const guides: SnapGuideLine[] = [];
  let dx = 0;
  let dy = 0;

  if (bestDx !== null && snapGuideX) {
    dx = bestDx;
    guides.push(snapGuideX);
  } else {
    dx = snapValueToGrid(movingBounds.x, grid) - movingBounds.x;
  }

  if (bestDy !== null && snapGuideY) {
    dy = bestDy;
    guides.push(snapGuideY);
  } else {
    dy = snapValueToGrid(movingBounds.y, grid) - movingBounds.y;
  }

  return { dx, dy, guides };
}

export function computeResizeRect(
  orig: WorldRect,
  handle: ResizeHandle,
  dx: number,
  dy: number,
  options?: {
    minW?: number;
    minH?: number;
    snapToGrid?: boolean;
    keepAspect?: boolean;
    grid?: number;
  }
): WorldRect {
  const minW = options?.minW ?? CANVAS_MIN_NODE_W;
  const minH = options?.minH ?? CANVAS_MIN_NODE_H;
  const snap = options?.snapToGrid ?? false;
  const grid = options?.grid ?? CANVAS_GRID_SIZE;

  let left = orig.x;
  let top = orig.y;
  let right = orig.x + orig.width;
  let bottom = orig.y + orig.height;

  if (handle.includes("e")) right = orig.x + orig.width + dx;
  if (handle.includes("s")) bottom = orig.y + orig.height + dy;
  if (handle.includes("w")) left = orig.x + dx;
  if (handle.includes("n")) top = orig.y + dy;

  if (snap) {
    if (handle.includes("e")) right = snapValueToGrid(right, grid);
    if (handle.includes("s")) bottom = snapValueToGrid(bottom, grid);
    if (handle.includes("w")) left = snapValueToGrid(left, grid);
    if (handle.includes("n")) top = snapValueToGrid(top, grid);
  }

  if (right - left < minW) {
    if (handle.includes("w") && !handle.includes("e")) {
      left = right - minW;
    } else {
      right = left + minW;
    }
  }

  if (bottom - top < minH) {
    if (handle.includes("n") && !handle.includes("s")) {
      top = bottom - minH;
    } else {
      bottom = top + minH;
    }
  }

  let width = Math.round(right - left);
  let height = Math.round(bottom - top);

  if (options?.keepAspect && orig.width > 0 && orig.height > 0 && handle.length === 2) {
    const ratio = orig.width / orig.height;
    height = Math.round(width / ratio);
    if (height < minH) {
      height = minH;
      width = Math.max(minW, Math.round(height * ratio));
      if (handle.includes("w")) {
        left = orig.x + orig.width - width;
      }
    }
    if (handle.includes("n")) {
      top = orig.y + orig.height - height;
    }
  }

  return {
    x: Math.round(left),
    y: Math.round(top),
    width,
    height,
  };
}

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
