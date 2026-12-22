import type { JsonCanvasNode } from "@/contracts";
import { getEffectiveNodeHeight } from "./canvas-dimensions";
export { CANVAS_COLLAPSED_HEIGHT, getEffectiveNodeHeight } from "./canvas-dimensions";
export {
  getNodeAnchorPoint, pickDynamicSideFromVector, pickClosestSideOnNode, buildEdgePath,
} from "./canvas-edge-geometry";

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
export const CANVAS_MIN_ZOOM = 0.15;
export const CANVAS_MAX_ZOOM = 3.0;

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
