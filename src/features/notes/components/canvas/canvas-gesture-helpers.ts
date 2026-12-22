import { resolveShapeDefinition } from "@/core/shapes";
import type { CanvasPathPoint, JsonCanvasNode } from "@/contracts";
import { normalizeStrokeToNode } from "./canvas-freehand";
import {
  computeDragSnap,
  computeNodesBounds,
  computeResizeRect,
  getEffectiveNodeHeight,
  type ResizeHandle,
  type SnapGuideLine,
  type WorldRect,
} from "./canvas-geometry";
import { isNodeEffectivelyLocked, isNodeEffectivelyVisible } from "./canvas-layers";
import { makeCanvasId } from "./canvas-prefs";
import { getCollapsedHiddenNodeIds, getContainerDescendantIds } from "./engine/container";
import { scaleStrokePoints } from "./engine/geometry-helpers";
import { isHiddenByTags } from "./engine/tags";
import type { CanvasController } from "./useCanvasController";

/** Applies one drag frame with optional snapping and returns active guide lines. */
export function applyDragGestureStep(
  d: {
    startX: number;
    startY: number;
    origins: Map<string, { x: number; y: number }>;
    moved: boolean;
    historyPushed: boolean;
  },
  ev: { clientX: number; clientY: number; altKey: boolean },
  c: CanvasController
): SnapGuideLine[] | null {
  const rawDx = (ev.clientX - d.startX) / c.camRef.current.zoom;
  const rawDy = (ev.clientY - d.startY) / c.camRef.current.zoom;
  if (!d.moved && Math.hypot(rawDx, rawDy) > 2) {
    d.moved = true;
    if (!d.historyPushed) {
      d.historyPushed = true;
      c.pushHistorySnapshot();
    }
  }
  if (!d.moved) return null;

  const movingNodes = c.latestRef.current.data.nodes
    .filter((n) => d.origins.has(n.id))
    .map((n) => {
      const orig = d.origins.get(n.id)!;
      return { ...n, x: orig.x + rawDx, y: orig.y + rawDy };
    });
  const movingBounds = computeNodesBounds(movingNodes);
  let snapDx = 0;
  let snapDy = 0;
  let guides: SnapGuideLine[] = [];
  if (movingBounds && c.prefs.snapEnabled && !ev.altKey) {
    const curData = c.latestRef.current.data;
    const collapsedHidden = getCollapsedHiddenNodeIds(curData.nodes);
    const hiddenTags = new Set(curData.pwHiddenTags ?? []);
    const otherNodes = curData.nodes.filter(
      (n) =>
        !d.origins.has(n.id) &&
        isNodeEffectivelyVisible(n, c.layerLookup.hiddenLayerIds) &&
        !collapsedHidden.has(n.id) &&
        !isHiddenByTags(n, hiddenTags)
    );
    const snap = computeDragSnap(movingBounds, otherNodes, {
      snapEnabled: true,
      zoom: c.camRef.current.zoom,
      grid: curData.pwDiagram?.gridSize ?? 20,
      manualGuides: curData.pwGuides,
    });
    snapDx = snap.dx;
    snapDy = snap.dy;
    guides = snap.guides;
  }

  const finalDx = Math.round(rawDx + snapDx);
  const finalDy = Math.round(rawDy + snapDy);
  c.mutateData(
    (prev) => ({
      ...prev,
      nodes: prev.nodes.map((n) => {
        const orig = d.origins.get(n.id);
        return orig ? { ...n, x: orig.x + finalDx, y: orig.y + finalDy } : n;
      }),
    }),
    { recordHistory: false }
  );
  return guides;
}

/** Applies one resize frame, scaling freehand/line stroke points proportionally. */
export function applyResizeGestureStep(
  rs: {
    nodeId: string;
    handle: ResizeHandle;
    startX: number;
    startY: number;
    orig: WorldRect;
    historyPushed: boolean;
  },
  ev: { clientX: number; clientY: number; altKey: boolean; shiftKey: boolean },
  c: CanvasController
) {
  const dx = (ev.clientX - rs.startX) / c.camRef.current.zoom;
  const dy = (ev.clientY - rs.startY) / c.camRef.current.zoom;
  if (!rs.historyPushed && Math.hypot(dx, dy) > 1.5) {
    rs.historyPushed = true;
    c.pushHistorySnapshot();
  }
  const targetNode = c.latestRef.current.data.nodes.find((n) => n.id === rs.nodeId);
  const shapeKeepsAspect = Boolean(
    targetNode?.pwCustomStencil?.keepAspect ??
      resolveShapeDefinition(targetNode?.pwShape)?.keepAspect
  );
  const isCompactShape = Boolean(
    targetNode?.pwShape ||
      targetNode?.pwCustomStencil ||
      targetNode?.pwKind === "freehand" ||
      targetNode?.pwKind === "line"
  );
  const keepAspect = shapeKeepsAspect ? !ev.shiftKey : ev.shiftKey;
  const nextRect = computeResizeRect(rs.orig, rs.handle, dx, dy, {
    minW: isCompactShape ? 36 : undefined,
    minH: isCompactShape ? 28 : undefined,
    snapToGrid: c.prefs.snapEnabled && !ev.altKey,
    keepAspect,
    grid: c.latestRef.current.data.pwDiagram?.gridSize ?? 20,
  });
  c.mutateData(
    (prev) => ({
      ...prev,
      nodes: prev.nodes.map((n) => {
        if (n.id !== rs.nodeId) return n;
        if (n.pwKind === "freehand" || n.pwKind === "line") {
          return {
            ...n,
            ...nextRect,
            pwPathPoints: scaleStrokePoints(
              n.pwPathPoints,
              n.width,
              n.height,
              nextRect.width,
              nextRect.height
            ),
          };
        }
        return { ...n, ...nextRect };
      }),
    }),
    { recordHistory: false }
  );
}

/** Applies one rotation frame (with 15° snap when holding Shift). */
export function applyRotateGestureStep(
  rs: {
    nodeId: string;
    cx: number;
    cy: number;
    startAngle: number;
    origRotation: number;
    historyPushed: boolean;
  },
  worldPt: { x: number; y: number },
  shiftKey: boolean,
  c: CanvasController
) {
  const curAngle = (Math.atan2(worldPt.y - rs.cy, worldPt.x - rs.cx) * 180) / Math.PI;
  let deg = rs.origRotation + (curAngle - rs.startAngle);
  if (shiftKey) deg = Math.round(deg / 15) * 15;
  deg = Math.round((((deg + 180) % 360) + 360) % 360 - 180);
  if (!rs.historyPushed) {
    rs.historyPushed = true;
    c.pushHistorySnapshot();
  }
  c.mutateData(
    (prev) => ({
      ...prev,
      nodes: prev.nodes.map((n) =>
        n.id === rs.nodeId ? { ...n, pwRotation: deg } : n
      ),
    }),
    { recordHistory: false }
  );
}

/** Collects world origin positions for dragged nodes plus their container and group descendants. */
export function collectDragOrigins(
  nodes: JsonCanvasNode[],
  targetIds: Set<string>,
  lockedLayers: Set<string>
): Map<string, { x: number; y: number }> {
  const origins = new Map<string, { x: number; y: number }>();
  for (const n of nodes) {
    if (!targetIds.has(n.id) || isNodeEffectivelyLocked(n, lockedLayers)) continue;
    origins.set(n.id, { x: n.x, y: n.y });
    for (const descId of getContainerDescendantIds(nodes, n.id)) {
      const desc = nodes.find((x) => x.id === descId);
      if (desc && !isNodeEffectivelyLocked(desc, lockedLayers)) {
        origins.set(desc.id, { x: desc.x, y: desc.y });
      }
    }
    if (n.type === "group") {
      for (const inner of nodes) {
        if (
          inner.id === n.id ||
          inner.type === "group" ||
          isNodeEffectivelyLocked(inner, lockedLayers)
        ) {
          continue;
        }
        const cx = inner.x + inner.width / 2;
        const cy = inner.y + getEffectiveNodeHeight(inner) / 2;
        if (
          cx >= n.x &&
          cx <= n.x + n.width &&
          cy >= n.y &&
          cy <= n.y + n.height
        ) {
          origins.set(inner.id, { x: inner.x, y: inner.y });
        }
      }
    }
  }
  return origins;
}

/** Finalizes a pen, line, or shape draw gesture into a canvas node. */
export function commitDrawGesture(
  ds: { kind: "pen" | "line" | "shape"; points: CanvasPathPoint[] },
  ctrl: CanvasController
) {
  if (ds.kind === "shape" && ds.points.length >= 1) {
    const p0 = ds.points[0];
    const p1 = ds.points[ds.points.length - 1];
    const dragDist = Math.hypot(p1.x - p0.x, p1.y - p0.y);
    if (ds.points.length < 2 || dragDist < 6) {
      ctrl.addShapeNodeAt(ctrl.activeShape, { x: p0.x, y: p0.y });
    } else {
      const w = Math.max(40, Math.abs(p1.x - p0.x));
      const h = Math.max(32, Math.abs(p1.y - p0.y));
      ctrl.addShapeNodeAt(
        ctrl.activeShape,
        { x: (p0.x + p1.x) / 2, y: (p0.y + p1.y) / 2 },
        { width: w, height: h }
      );
    }
    ctrl.setToolMode("select");
  } else if (ds.kind === "pen" || ds.kind === "line") {
    const norm = normalizeStrokeToNode({
      id: makeCanvasId(ds.kind === "line" ? "line" : "pen"),
      kind: ds.kind === "pen" ? "freehand" : "line",
      worldPoints: ds.points,
      layerId: ctrl.activeLayerId,
      endArrow: ds.kind === "line" ? "arrow" : "none",
    });
    if (norm) {
      ctrl.addStrokeNode({
        kind: ds.kind === "pen" ? "freehand" : "line",
        x: norm.x,
        y: norm.y,
        width: norm.width,
        height: norm.height,
        points: norm.pwPathPoints || [],
        style: norm.pwStyle,
        endArrow: ds.kind === "line" ? "arrow" : "none",
      });
    }
  }
}
