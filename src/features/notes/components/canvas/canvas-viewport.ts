import type { JsonCanvasEdge, JsonCanvasNode } from "@/contracts";
import {
  getNodeRect,
  rectsIntersect,
  type CanvasCamera,
  type WorldRect,
} from "./canvas-geometry";

export type CanvasZoomLod = "far" | "mid" | "near";

const CANVAS_LOD_FAR_THRESHOLD = 0.35;
const CANVAS_LOD_MID_THRESHOLD = 0.65;

/**
 * Compute visible world-space rectangle expanded by `marginScreenPx` so cards
 * and edges pre-mount smoothly just before entering the screen.
 */
export function getWorldViewport(
  cam: CanvasCamera,
  boardSize: { width: number; height: number },
  marginScreenPx = 240
): WorldRect {
  const zoom = Math.max(0.05, cam.zoom);
  const marginWorld = marginScreenPx / zoom;
  return {
    x: -cam.x / zoom - marginWorld,
    y: -cam.y / zoom - marginWorld,
    width: boardSize.width / zoom + marginWorld * 2,
    height: boardSize.height / zoom + marginWorld * 2,
  };
}

// Snap only the culling window. The CSS transform still tracks every pixel.
// At either edge of a bucket there are at least 144 screen pixels of overscan.
export function getPanViewport(cam: CanvasCamera, size: { width: number; height: number }) {
  const step = 192;
  return getWorldViewport({
    x: Math.round(cam.x / step) * step,
    y: Math.round(cam.y / step) * step,
    zoom: cam.zoom,
  }, size);
}

export function getZoomLod(zoom: number): CanvasZoomLod {
  if (zoom < CANVAS_LOD_FAR_THRESHOLD) return "far";
  if (zoom < CANVAS_LOD_MID_THRESHOLD) return "mid";
  return "near";
}

/**
 * Coarse zoom bucket passed to memoized cards so small continuous wheel ticks
 * do not bust React.memo on every card.
 */
export function getZoomBucket(zoom: number): number {
  if (zoom < 0.25) return 0.2;
  if (zoom < 0.35) return 0.3;
  if (zoom < 0.5) return 0.45;
  if (zoom < 0.75) return 0.65;
  if (zoom < 1.1) return 1;
  if (zoom < 1.6) return 1.4;
  return 2;
}

/**
 * Return only nodes that are not hidden and intersect `viewport`
 * (or are explicitly pinned via `keepIds` such as selected/editing/dragged nodes).
 */
export function cullNodesToViewport(
  nodes: JsonCanvasNode[],
  viewport: WorldRect,
  options?: {
    keepIds?: Set<string>;
    hiddenLayerIds?: Set<string>;
    defaultLayerId?: string;
  }
): JsonCanvasNode[] {
  const keepIds = options?.keepIds;
  const hiddenLayerIds = options?.hiddenLayerIds;
  const defaultLayerId = options?.defaultLayerId ?? "layer_default";

  return nodes.filter((node) => {
    if (node.pwHidden) return false;
    const layerId = node.pwLayerId || defaultLayerId;
    if (hiddenLayerIds?.has(layerId)) return false;
    if (keepIds?.has(node.id)) return true;
    return rectsIntersect(getNodeRect(node), viewport);
  });
}

const EDGE_PADDING = 80;

function getEdgeBoundingRect(
  from: JsonCanvasNode,
  to: JsonCanvasNode,
  edge: JsonCanvasEdge,
  padding = EDGE_PADDING
): WorldRect {
  const r1 = getNodeRect(from);
  const r2 = getNodeRect(to);
  let minX = Math.min(r1.x, r2.x);
  let minY = Math.min(r1.y, r2.y);
  let maxX = Math.max(r1.x + r1.width, r2.x + r2.width);
  let maxY = Math.max(r1.y + r1.height, r2.y + r2.height);

  if (edge.pwWaypoints?.length) {
    for (const wp of edge.pwWaypoints) {
      minX = Math.min(minX, wp.x);
      minY = Math.min(minY, wp.y);
      maxX = Math.max(maxX, wp.x);
      maxY = Math.max(maxY, wp.y);
    }
  }

  return {
    x: minX - padding,
    y: minY - padding,
    width: maxX - minX + padding * 2,
    height: maxY - minY + padding * 2,
  };
}

/**
 * Return only edges whose endpoints are visible (not hidden) and whose
 * bounding box intersects `viewport` (or that are selected/editing).
 */
export function cullEdgesToViewport(
  edges: JsonCanvasEdge[],
  nodeMap: Map<string, JsonCanvasNode>,
  viewport: WorldRect,
  options?: {
    keepEdgeIds?: Set<string>;
    hiddenLayerIds?: Set<string>;
    defaultLayerId?: string;
  }
): JsonCanvasEdge[] {
  const keepEdgeIds = options?.keepEdgeIds;
  const hiddenLayerIds = options?.hiddenLayerIds;
  const defaultLayerId = options?.defaultLayerId ?? "layer_default";

  const right = viewport.x + viewport.width + EDGE_PADDING;
  const bottom = viewport.y + viewport.height + EDGE_PADDING;
  const left = viewport.x - EDGE_PADDING;
  return edges.filter((edge) => {
    const edgeLayerId = edge.pwLayerId || defaultLayerId;
    if (hiddenLayerIds?.has(edgeLayerId)) return false;

    const from = nodeMap.get(edge.fromNode);
    const to = nodeMap.get(edge.toNode);
    if (!from || !to) return false;
    if (from.pwHidden || to.pwHidden) return false;
    if (
      hiddenLayerIds?.has(from.pwLayerId || defaultLayerId) ||
      hiddenLayerIds?.has(to.pwLayerId || defaultLayerId)
    ) {
      return false;
    }

    if (keepEdgeIds?.has(edge.id)) return true;
    // Most edges during a pan lie entirely outside the viewport. Avoid
    // calculating effective heights for those, keeping routed edges intact.
    if (!edge.pwWaypoints?.length && (
      (from.x > right && to.x > right) || (from.y > bottom && to.y > bottom) ||
      (from.x + from.width < left && to.x + to.width < left)
    )) return false;
    return rectsIntersect(getEdgeBoundingRect(from, to, edge), viewport);
  });
}
