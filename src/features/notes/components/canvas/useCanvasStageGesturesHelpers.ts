import { useMemo, useRef } from "react";
import type { CanvasPathPoint } from "@/contracts";
import {
  getNodeRect, rectsIntersect, type ResizeHandle, type SnapGuideLine, type WorldRect,
} from "./canvas-geometry";
import {
  applyDragGestureStep, applyResizeGestureStep, applyRotateGestureStep, commitDrawGesture,
} from "./canvas-gesture-helpers";
import {
  applyGroupResizeStep, applyGroupRotateStep, applyParamDragStep, applySegmentDragStep,
  type GroupResizeState, type GroupRotateState, type ParamDragState, type SegmentDragState,
} from "./canvas-drawio-gestures";
import { reparentMovedNodes, getCollapsedHiddenNodeIds } from "./engine/container";
import { isHiddenByTags } from "./engine/tags";
import { isNodeEffectivelyVisible } from "./canvas-layers";
import type { DraftConnection } from "./CanvasEdgesLayer";
import type { CanvasController } from "./useCanvasController";

interface PointerSample {
  clientX: number;
  clientY: number;
  shiftKey: boolean;
  altKey: boolean;
}

export function useGestureStateRefs() {
  const panStateRef = useRef<{
    startX: number;
    startY: number;
    origX: number;
    origY: number;
  } | null>(null);

  const dragStateRef = useRef<{
    startX: number;
    startY: number;
    origins: Map<string, { x: number; y: number }>;
    moved: boolean;
    historyPushed: boolean;
  } | null>(null);

  const resizeStateRef = useRef<{
    nodeId: string;
    handle: ResizeHandle;
    startX: number;
    startY: number;
    orig: WorldRect;
    historyPushed: boolean;
  } | null>(null);

  const rotateStateRef = useRef<{
    nodeId: string;
    cx: number;
    cy: number;
    startAngle: number;
    origRotation: number;
    historyPushed: boolean;
  } | null>(null);

  const waypointDragRef = useRef<{
    edgeId: string;
    idx: number;
    historyPushed: boolean;
  } | null>(null);

  const segmentDragRef = useRef<SegmentDragState | null>(null);
  const paramDragRef = useRef<ParamDragState | null>(null);
  const groupResizeRef = useRef<GroupResizeState | null>(null);
  const groupRotateRef = useRef<GroupRotateState | null>(null);

  const marqueeStateRef = useRef<{
    startWorldX: number;
    startWorldY: number;
    additive: boolean;
    baseSelected: Set<string>;
  } | null>(null);

  const drawStateRef = useRef<{
    kind: "pen" | "line" | "shape";
    points: CanvasPathPoint[];
  } | null>(null);

  const latestPointerRef = useRef<PointerSample | null>(null);
  const rafIdRef = useRef<number | null>(null);

  return useMemo(
    () => ({
      panStateRef,
      dragStateRef,
      resizeStateRef,
      rotateStateRef,
      waypointDragRef,
      segmentDragRef,
      paramDragRef,
      groupResizeRef,
      groupRotateRef,
      marqueeStateRef,
      drawStateRef,
      latestPointerRef,
      rafIdRef,
    }),
    []
  );
}

type GestureStateRefs = ReturnType<typeof useGestureStateRefs>;

export interface GestureLoopContext {
  ctrlRef: React.MutableRefObject<CanvasController>;
  refs: GestureStateRefs;
  draftConnRef: React.MutableRefObject<DraftConnection | null>;
  clientToWorld: (clientX: number, clientY: number) => { x: number; y: number };
  updateDraftCursor: (worldX: number, worldY: number, altKey: boolean) => void;
  finishDraftOnEmptyCanvas: (draft: DraftConnection) => void;
  setIsPanning: React.Dispatch<React.SetStateAction<boolean>>;
  setSnapGuides: React.Dispatch<React.SetStateAction<SnapGuideLine[]>>;
  setMarqueeRect: React.Dispatch<React.SetStateAction<WorldRect | null>>;
  setDrawPreview: React.Dispatch<
    React.SetStateAction<{ kind: "pen" | "line" | "shape"; points: CanvasPathPoint[] } | null>
  >;
}

function applyDrawMoveStep(ev: PointerSample, ctx: GestureLoopContext) {
  const ds = ctx.refs.drawStateRef.current;
  if (!ds) return;
  const w = ctx.clientToWorld(ev.clientX, ev.clientY);
  if (ds.kind === "pen") {
    const last = ds.points[ds.points.length - 1];
    if (!last || Math.hypot(w.x - last.x, w.y - last.y) >= 3) {
      ds.points.push(w);
    }
  } else {
    ds.points = [ds.points[0], w];
  }
  ctx.setDrawPreview({ kind: ds.kind, points: [...ds.points] });
}

function applyWaypointMoveStep(
  ev: PointerSample,
  ctx: GestureLoopContext,
  c: CanvasController
) {
  const wd = ctx.refs.waypointDragRef.current;
  if (!wd) return;
  const w = ctx.clientToWorld(ev.clientX, ev.clientY);
  if (!wd.historyPushed) {
    wd.historyPushed = true;
    c.pushHistorySnapshot();
  }
  c.mutateData(
    (prev) => ({
      ...prev,
      edges: prev.edges.map((ed) => {
        if (ed.id !== wd.edgeId) return ed;
        const next = (ed.pwWaypoints || []).map((pt, i) =>
          i === wd.idx ? { x: Math.round(w.x), y: Math.round(w.y) } : pt
        );
        return { ...ed, pwWaypoints: next };
      }),
    }),
    { recordHistory: false }
  );
}

function applyMarqueeMoveStep(
  ev: PointerSample,
  ctx: GestureLoopContext,
  c: CanvasController
) {
  const ms = ctx.refs.marqueeStateRef.current;
  if (!ms) return;
  const w = ctx.clientToWorld(ev.clientX, ev.clientY);
  const rect: WorldRect = {
    x: Math.min(ms.startWorldX, w.x),
    y: Math.min(ms.startWorldY, w.y),
    width: Math.abs(w.x - ms.startWorldX),
    height: Math.abs(w.y - ms.startWorldY),
  };
  ctx.setMarqueeRect(rect);
  const nextSelected = ms.additive
    ? new Set(ms.baseSelected)
    : new Set<string>();
  const collapsedHidden = getCollapsedHiddenNodeIds(c.latestRef.current.data.nodes);
  const hiddenTags = new Set(c.latestRef.current.data.pwHiddenTags ?? []);
  for (const n of c.latestRef.current.data.nodes) {
    if (!isNodeEffectivelyVisible(n, c.layerLookup.hiddenLayerIds)) continue;
    if (collapsedHidden.has(n.id) || isHiddenByTags(n, hiddenTags)) continue;
    const nr = getNodeRect(n);
    if (n.type === "group") {
      const enclosed =
        rect.x <= nr.x &&
        rect.y <= nr.y &&
        rect.x + rect.width >= nr.x + nr.width &&
        rect.y + rect.height >= nr.y + nr.height;
      if (enclosed) nextSelected.add(n.id);
    } else if (rectsIntersect(rect, nr)) {
      nextSelected.add(n.id);
    }
  }
  c.setSelectedNodeIds(nextSelected);
}

export function hasActiveGesture(
  refs: GestureStateRefs,
  draftConnRef: React.MutableRefObject<DraftConnection | null>
): boolean {
  return Boolean(
    refs.panStateRef.current ||
      refs.dragStateRef.current ||
      refs.resizeStateRef.current ||
      refs.rotateStateRef.current ||
      refs.waypointDragRef.current ||
      refs.segmentDragRef.current ||
      refs.paramDragRef.current ||
      refs.groupResizeRef.current ||
      refs.groupRotateRef.current ||
      refs.marqueeStateRef.current ||
      draftConnRef.current ||
      refs.drawStateRef.current
  );
}

export function processPointerMoveStep(ctx: GestureLoopContext) {
  const { refs, ctrlRef, clientToWorld, draftConnRef, updateDraftCursor, setSnapGuides } = ctx;
  refs.rafIdRef.current = null;
  const ev = refs.latestPointerRef.current;
  if (!ev) return;
  const c = ctrlRef.current;

  if (refs.panStateRef.current) {
    const p = refs.panStateRef.current;
    c.setCam((prev) => ({
      ...prev,
      x: p.origX + (ev.clientX - p.startX),
      y: p.origY + (ev.clientY - p.startY),
    }));
    return;
  }
  if (refs.drawStateRef.current) {
    applyDrawMoveStep(ev, ctx);
    return;
  }
  if (refs.waypointDragRef.current) {
    applyWaypointMoveStep(ev, ctx, c);
    return;
  }
  if (refs.segmentDragRef.current) {
    applySegmentDragStep(refs.segmentDragRef.current, clientToWorld(ev.clientX, ev.clientY), c);
    return;
  }
  if (refs.paramDragRef.current) {
    applyParamDragStep(refs.paramDragRef.current, clientToWorld(ev.clientX, ev.clientY), c);
    return;
  }
  if (refs.groupResizeRef.current) {
    applyGroupResizeStep(refs.groupResizeRef.current, ev.clientX, ev.clientY, c);
    return;
  }
  if (refs.groupRotateRef.current) {
    applyGroupRotateStep(
      refs.groupRotateRef.current,
      clientToWorld(ev.clientX, ev.clientY),
      ev.shiftKey,
      c
    );
    return;
  }
  if (refs.rotateStateRef.current) {
    applyRotateGestureStep(
      refs.rotateStateRef.current,
      clientToWorld(ev.clientX, ev.clientY),
      ev.shiftKey,
      c
    );
    return;
  }
  if (refs.dragStateRef.current) {
    const guides = applyDragGestureStep(refs.dragStateRef.current, ev, c);
    if (guides !== null) setSnapGuides(guides);
    return;
  }
  if (refs.resizeStateRef.current) {
    applyResizeGestureStep(refs.resizeStateRef.current, ev, c);
    return;
  }
  if (refs.marqueeStateRef.current) {
    applyMarqueeMoveStep(ev, ctx, c);
    return;
  }
  if (draftConnRef.current) {
    const w = clientToWorld(ev.clientX, ev.clientY);
    updateDraftCursor(w.x, w.y, ev.altKey);
  }
}

export function finalizePointerUp(ctx: GestureLoopContext) {
  const { refs, ctrlRef, draftConnRef, finishDraftOnEmptyCanvas, setIsPanning, setDrawPreview, setSnapGuides, setMarqueeRect } = ctx;
  if (refs.rafIdRef.current !== null) {
    window.cancelAnimationFrame(refs.rafIdRef.current);
    // Commit the last sampled position even if pointerup beats the next frame.
    processPointerMoveStep(ctx);
  }
  if (refs.panStateRef.current) {
    refs.panStateRef.current = null;
    setIsPanning(false);
  }
  if (refs.drawStateRef.current) {
    const ds = refs.drawStateRef.current;
    refs.drawStateRef.current = null;
    setDrawPreview(null);
    commitDrawGesture(ds, ctrlRef.current);
  }
  if (refs.dragStateRef.current) {
    const movedIds = new Set(refs.dragStateRef.current.origins.keys());
    const moved = refs.dragStateRef.current.moved;
    refs.dragStateRef.current = null;
    setSnapGuides([]);
    if (moved && movedIds.size > 0) {
      ctrlRef.current.mutateData(
        (prev) => {
          const nextNodes = reparentMovedNodes(prev.nodes, movedIds);
          const changed = nextNodes.some(
            (n, i) => n.pwParentId !== prev.nodes[i]?.pwParentId
          );
          return changed ? { ...prev, nodes: nextNodes } : prev;
        },
        { recordHistory: false }
      );
    }
  }
  refs.resizeStateRef.current = null;
  refs.rotateStateRef.current = null;
  refs.waypointDragRef.current = null;
  refs.segmentDragRef.current = null;
  refs.paramDragRef.current = null;
  refs.groupResizeRef.current = null;
  refs.groupRotateRef.current = null;
  if (refs.marqueeStateRef.current) {
    refs.marqueeStateRef.current = null;
    setMarqueeRect(null);
  }
  if (draftConnRef.current) {
    finishDraftOnEmptyCanvas(draftConnRef.current);
  }
}
