import { resolveShapeDefinition } from "@/core/shapes";
import type {
  CanvasShapeParams,
  JsonCanvasNode,
} from "@/contracts";
import { dragOrthogonalSegmentToWaypoints } from "./canvas-routing";
import { computeNodesBounds, type ResizeHandle, type WorldRect } from "./canvas-geometry";
import { isNodeEffectivelyLocked } from "./canvas-layers";
import { scaleStrokePoints } from "./engine/geometry-helpers";
import {
  applyShapeControlDrag,
  type ShapeControlHandle,
} from "./canvas-shape-params";
import type { CanvasController } from "./useCanvasController";

export interface SegmentDragState {
  edgeId: string;
  basePoints: Array<{ x: number; y: number }>;
  segIndex: number;
  orientation: "horizontal" | "vertical";
  historyPushed: boolean;
}

export interface ParamDragState {
  nodeId: string;
  handle: ShapeControlHandle;
  historyPushed: boolean;
}

export interface GroupResizeState {
  handle: ResizeHandle;
  startX: number;
  startY: number;
  origBounds: WorldRect;
  origNodes: Map<string, WorldRect>;
  historyPushed: boolean;
}

export interface GroupRotateState {
  cx: number;
  cy: number;
  startAngle: number;
  origNodes: Map<string, { x: number; y: number; width: number; height: number; rot: number }>;
  historyPushed: boolean;
}

export function applySegmentDragStep(
  sd: SegmentDragState,
  worldPt: { x: number; y: number },
  c: CanvasController
) {
  if (!sd.historyPushed) {
    sd.historyPushed = true;
    c.pushHistorySnapshot();
  }
  const nextWaypoints = dragOrthogonalSegmentToWaypoints(
    sd.basePoints,
    sd.segIndex,
    sd.orientation,
    worldPt.x,
    worldPt.y
  );
  c.mutateData(
    (prev) => ({
      ...prev,
      edges: prev.edges.map((ed) =>
        ed.id === sd.edgeId ? { ...ed, pwWaypoints: nextWaypoints } : ed
      ),
    }),
    { recordHistory: false }
  );
}

export function applyParamDragStep(
  pd: ParamDragState,
  worldPt: { x: number; y: number },
  c: CanvasController
) {
  const node = c.latestRef.current.data.nodes.find((n) => n.id === pd.nodeId);
  if (!node || !node.pwShape) return;
  if (!pd.historyPushed) {
    pd.historyPushed = true;
    c.pushHistorySnapshot();
  }
  const lx = worldPt.x - node.x;
  const ly = worldPt.y - node.y;
  const def = resolveShapeDefinition(node.pwShape);
  const patch: Partial<CanvasShapeParams> =
    def && def.source !== "builtin" && def.applyControlDrag
      ? (def.applyControlDrag(
          pd.handle.id,
          lx,
          ly,
          node.width,
          node.height,
          node.pwShapeParams as Record<string, number | undefined> | undefined
        ) as Partial<CanvasShapeParams>)
      : applyShapeControlDrag(
          node.pwShape,
          pd.handle.id,
          lx,
          ly,
          node.width,
          node.height,
          node.pwShapeParams
        );
  c.mutateData(
    (prev) => ({
      ...prev,
      nodes: prev.nodes.map((n) =>
        n.id === pd.nodeId
          ? { ...n, pwShapeParams: { ...n.pwShapeParams, ...patch } }
          : n
      ),
    }),
    { recordHistory: false }
  );
}

export function applyGroupResizeStep(
  gr: GroupResizeState,
  clientX: number,
  clientY: number,
  c: CanvasController
) {
  const zoom = c.camRef.current.zoom;
  const dx = (clientX - gr.startX) / zoom;
  const dy = (clientY - gr.startY) / zoom;
  const ob = gr.origBounds;
  let nx = ob.x;
  let ny = ob.y;
  let nw = ob.width;
  let nh = ob.height;

  if (gr.handle.includes("e")) nw = Math.max(40, ob.width + dx);
  if (gr.handle.includes("s")) nh = Math.max(40, ob.height + dy);
  if (gr.handle.includes("w")) {
    const nextW = Math.max(40, ob.width - dx);
    nx = ob.x + (ob.width - nextW);
    nw = nextW;
  }
  if (gr.handle.includes("n")) {
    const nextH = Math.max(40, ob.height - dy);
    ny = ob.y + (ob.height - nextH);
    nh = nextH;
  }

  const sx = nw / Math.max(1, ob.width);
  const sy = nh / Math.max(1, ob.height);

  if (!gr.historyPushed && (Math.abs(dx) > 1 || Math.abs(dy) > 1)) {
    gr.historyPushed = true;
    c.pushHistorySnapshot();
  }

  c.mutateData(
    (prev) => ({
      ...prev,
      nodes: prev.nodes.map((n) => {
        const orig = gr.origNodes.get(n.id);
        if (!orig) return n;
        const nextW = Math.max(36, Math.round(orig.width * sx));
        const nextH = Math.max(28, Math.round(orig.height * sy));
        if (n.pwKind === "freehand" || n.pwKind === "line") {
          return {
            ...n,
            x: Math.round(nx + (orig.x - ob.x) * sx),
            y: Math.round(ny + (orig.y - ob.y) * sy),
            width: nextW,
            height: nextH,
            pwPathPoints: scaleStrokePoints(
              n.pwPathPoints,
              n.width,
              n.height,
              nextW,
              nextH
            ),
          };
        }
        return {
          ...n,
          x: Math.round(nx + (orig.x - ob.x) * sx),
          y: Math.round(ny + (orig.y - ob.y) * sy),
          width: nextW,
          height: nextH,
        };
      }),
    }),
    { recordHistory: false }
  );
}

export function applyGroupRotateStep(
  gr: GroupRotateState,
  worldPt: { x: number; y: number },
  shiftKey: boolean,
  c: CanvasController
) {
  let deltaDeg =
    (Math.atan2(worldPt.y - gr.cy, worldPt.x - gr.cx) * 180) / Math.PI -
    gr.startAngle;
  if (shiftKey) {
    deltaDeg = Math.round(deltaDeg / 15) * 15;
  }
  const rad = (deltaDeg * Math.PI) / 180;
  const cos = Math.cos(rad);
  const sin = Math.sin(rad);

  if (!gr.historyPushed && Math.abs(deltaDeg) > 0.5) {
    gr.historyPushed = true;
    c.pushHistorySnapshot();
  }

  c.mutateData(
    (prev) => ({
      ...prev,
      nodes: prev.nodes.map((n) => {
        const orig = gr.origNodes.get(n.id);
        if (!orig) return n;
        const ocx = orig.x + orig.width / 2;
        const ocy = orig.y + orig.height / 2;
        const dx = ocx - gr.cx;
        const dy = ocy - gr.cy;
        const ncx = gr.cx + dx * cos - dy * sin;
        const ncy = gr.cy + dx * sin + dy * cos;
        const nextRot = ((orig.rot + deltaDeg + 540) % 360) - 180;
        return {
          ...n,
          x: Math.round(ncx - orig.width / 2),
          y: Math.round(ncy - orig.height / 2),
          pwRotation: Math.round(nextRot),
        };
      }),
    }),
    { recordHistory: false }
  );
}

export function initGroupResizeState(
  nodes: JsonCanvasNode[],
  handle: ResizeHandle,
  clientX: number,
  clientY: number,
  lockedLayerIds?: Set<string>
): GroupResizeState | null {
  const unlocked = nodes.filter(
    (n) => !isNodeEffectivelyLocked(n, lockedLayerIds ?? new Set())
  );
  const bounds = computeNodesBounds(unlocked);
  if (!bounds) return null;
  const origNodes = new Map<string, WorldRect>();
  for (const n of unlocked) {
    origNodes.set(n.id, { x: n.x, y: n.y, width: n.width, height: n.height });
  }
  return {
    handle,
    startX: clientX,
    startY: clientY,
    origBounds: bounds,
    origNodes,
    historyPushed: false,
  };
}

export function initGroupRotateState(
  nodes: JsonCanvasNode[],
  worldPt: { x: number; y: number },
  lockedLayerIds?: Set<string>
): GroupRotateState | null {
  const unlocked = nodes.filter(
    (n) => !isNodeEffectivelyLocked(n, lockedLayerIds ?? new Set())
  );
  const bounds = computeNodesBounds(unlocked);
  if (!bounds) return null;
  const cx = bounds.x + bounds.width / 2;
  const cy = bounds.y + bounds.height / 2;
  const origNodes = new Map<
    string,
    { x: number; y: number; width: number; height: number; rot: number }
  >();
  for (const n of unlocked) {
    origNodes.set(n.id, {
      x: n.x,
      y: n.y,
      width: n.width,
      height: n.height,
      rot: n.pwRotation ?? 0,
    });
  }
  return {
    cx,
    cy,
    startAngle: (Math.atan2(worldPt.y - cy, worldPt.x - cx) * 180) / Math.PI,
    origNodes,
    historyPushed: false,
  };
}
