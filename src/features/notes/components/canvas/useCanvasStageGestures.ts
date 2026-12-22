"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import type {
  CanvasPathPoint,
  JsonCanvasEdge,
  JsonCanvasNode,
} from "@/contracts";
import {
  getNodeRect,
  rectsIntersect,
  type ResizeHandle,
  type SnapGuideLine,
  type WorldRect,
} from "./canvas-geometry";
import {
  applyDragGestureStep,
  applyResizeGestureStep,
  applyRotateGestureStep,
  collectDragOrigins,
  commitDrawGesture,
} from "./canvas-gesture-helpers";
import {
  applyGroupResizeStep,
  applyGroupRotateStep,
  applyParamDragStep,
  applySegmentDragStep,
  initGroupResizeState,
  initGroupRotateState,
  type GroupResizeState,
  type GroupRotateState,
  type ParamDragState,
  type SegmentDragState,
} from "./canvas-drawio-gestures";
import type { ShapeControlHandle } from "./canvas-shape-params";
import { reparentMovedNodes, getCollapsedHiddenNodeIds } from "./engine/container";
import { insertWaypointAt } from "./engine/geometry-helpers";
import { isHiddenByTags } from "./engine/tags";
import { isNodeEffectivelyLocked, isNodeEffectivelyVisible } from "./canvas-layers";
import { useCanvasConnections } from "./useCanvasConnections";
import type { CanvasController } from "./useCanvasController";
import { useCanvasViewportInput } from "./useCanvasViewportInput";

export interface DrawPreviewState {
  kind: "pen" | "line" | "shape";
  points: CanvasPathPoint[];
}

interface UseCanvasStageGesturesOptions {
  boardRef: React.RefObject<HTMLDivElement | null>;
  ctrl: CanvasController;
}

export function useCanvasStageGestures({
  boardRef,
  ctrl,
}: UseCanvasStageGesturesOptions) {
  const ctrlRef = useRef(ctrl);
  ctrlRef.current = ctrl;

  const [isPanning, setIsPanning] = useState(false);
  const [snapGuides, setSnapGuides] = useState<SnapGuideLine[]>([]);
  const [marqueeRect, setMarqueeRect] = useState<WorldRect | null>(null);
  const [drawPreview, setDrawPreview] = useState<DrawPreviewState | null>(null);

  const clientToWorld = useCallback(
    (clientX: number, clientY: number) => {
      const rect = boardRef.current?.getBoundingClientRect();
      if (!rect) return { x: 0, y: 0 };
      const c = ctrlRef.current.camRef.current;
      return {
        x: (clientX - rect.left - c.x) / c.zoom,
        y: (clientY - rect.top - c.y) / c.zoom,
      };
    },
    [boardRef]
  );

  const conn = useCanvasConnections({ ctrlRef, clientToWorld });
  const { draftConnRef, updateDraftCursor, finishDraftOnEmptyCanvas } = conn;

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

  const latestPointerRef = useRef<{
    clientX: number;
    clientY: number;
    shiftKey: boolean;
    altKey: boolean;
  } | null>(null);
  const rafIdRef = useRef<number | null>(null);

  // Global RAF pointer move / pointer up
  useEffect(() => {
    const processMove = () => {
      rafIdRef.current = null;
      const ev = latestPointerRef.current;
      if (!ev) return;
      const c = ctrlRef.current;

      if (panStateRef.current) {
        const p = panStateRef.current;
        c.setCam((prev) => ({
          ...prev,
          x: p.origX + (ev.clientX - p.startX),
          y: p.origY + (ev.clientY - p.startY),
        }));
        return;
      }

      if (drawStateRef.current) {
        const w = clientToWorld(ev.clientX, ev.clientY);
        const ds = drawStateRef.current;
        if (ds.kind === "pen") {
          const last = ds.points[ds.points.length - 1];
          if (!last || Math.hypot(w.x - last.x, w.y - last.y) >= 3) {
            ds.points.push(w);
          }
        } else {
          ds.points = [ds.points[0], w];
        }
        setDrawPreview({ kind: ds.kind, points: [...ds.points] });
        return;
      }

      if (waypointDragRef.current) {
        const wd = waypointDragRef.current;
        const w = clientToWorld(ev.clientX, ev.clientY);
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
        return;
      }

      if (segmentDragRef.current) {
        const w = clientToWorld(ev.clientX, ev.clientY);
        applySegmentDragStep(segmentDragRef.current, w, c);
        return;
      }

      if (paramDragRef.current) {
        const w = clientToWorld(ev.clientX, ev.clientY);
        applyParamDragStep(paramDragRef.current, w, c);
        return;
      }

      if (groupResizeRef.current) {
        applyGroupResizeStep(groupResizeRef.current, ev.clientX, ev.clientY, c);
        return;
      }

      if (groupRotateRef.current) {
        const w = clientToWorld(ev.clientX, ev.clientY);
        applyGroupRotateStep(groupRotateRef.current, w, ev.shiftKey, c);
        return;
      }

      if (rotateStateRef.current) {
        const w = clientToWorld(ev.clientX, ev.clientY);
        applyRotateGestureStep(rotateStateRef.current, w, ev.shiftKey, c);
        return;
      }

      if (dragStateRef.current) {
        const guides = applyDragGestureStep(dragStateRef.current, ev, c);
        if (guides !== null) setSnapGuides(guides);
        return;
      }

      if (resizeStateRef.current) {
        applyResizeGestureStep(resizeStateRef.current, ev, c);
        return;
      }

      if (marqueeStateRef.current) {
        const ms = marqueeStateRef.current;
        const w = clientToWorld(ev.clientX, ev.clientY);
        const rect: WorldRect = {
          x: Math.min(ms.startWorldX, w.x),
          y: Math.min(ms.startWorldY, w.y),
          width: Math.abs(w.x - ms.startWorldX),
          height: Math.abs(w.y - ms.startWorldY),
        };
        setMarqueeRect(rect);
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
        return;
      }

      if (draftConnRef.current) {
        const w = clientToWorld(ev.clientX, ev.clientY);
        updateDraftCursor(w.x, w.y, ev.altKey);
      }
    };

    const onMove = (e: PointerEvent) => {
      if (
        !panStateRef.current &&
        !dragStateRef.current &&
        !resizeStateRef.current &&
        !rotateStateRef.current &&
        !waypointDragRef.current &&
        !segmentDragRef.current &&
        !paramDragRef.current &&
        !groupResizeRef.current &&
        !groupRotateRef.current &&
        !marqueeStateRef.current &&
        !draftConnRef.current &&
        !drawStateRef.current
      ) {
        return;
      }
      latestPointerRef.current = {
        clientX: e.clientX,
        clientY: e.clientY,
        shiftKey: e.shiftKey,
        altKey: e.altKey,
      };
      if (rafIdRef.current === null) {
        rafIdRef.current = window.requestAnimationFrame(processMove);
      }
    };

    const onUp = () => {
      if (rafIdRef.current !== null) {
        window.cancelAnimationFrame(rafIdRef.current);
        // Commit the last sampled position even if pointerup beats the next frame.
        processMove();
      }
      if (panStateRef.current) {
        panStateRef.current = null;
        setIsPanning(false);
      }
      if (drawStateRef.current) {
        const ds = drawStateRef.current;
        drawStateRef.current = null;
        setDrawPreview(null);
        commitDrawGesture(ds, ctrlRef.current);
      }
      if (dragStateRef.current) {
        const movedIds = new Set(dragStateRef.current.origins.keys());
        const moved = dragStateRef.current.moved;
        dragStateRef.current = null;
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
      if (resizeStateRef.current) resizeStateRef.current = null;
      if (rotateStateRef.current) rotateStateRef.current = null;
      if (waypointDragRef.current) waypointDragRef.current = null;
      if (segmentDragRef.current) segmentDragRef.current = null;
      if (paramDragRef.current) paramDragRef.current = null;
      if (groupResizeRef.current) groupResizeRef.current = null;
      if (groupRotateRef.current) groupRotateRef.current = null;
      if (marqueeStateRef.current) {
        marqueeStateRef.current = null;
        setMarqueeRect(null);
      }
      if (draftConnRef.current) {
        finishDraftOnEmptyCanvas(draftConnRef.current);
      }
    };

    window.addEventListener("pointermove", onMove);
    window.addEventListener("pointerup", onUp);
    window.addEventListener("pointercancel", onUp);
    return () => {
      window.removeEventListener("pointermove", onMove);
      window.removeEventListener("pointerup", onUp);
      window.removeEventListener("pointercancel", onUp);
      if (rafIdRef.current !== null) window.cancelAnimationFrame(rafIdRef.current);
      rafIdRef.current = null;
    };
  }, [clientToWorld, draftConnRef, finishDraftOnEmptyCanvas, updateDraftCursor]);

  useCanvasViewportInput({ boardRef, ctrlRef });

  const startBoardPointerDown = useCallback(
    (e: React.PointerEvent) => {
      const c = ctrlRef.current;
      const mode = c.effectiveToolMode;
      if (e.button === 1 || (e.button === 0 && mode === "pan")) {
        e.preventDefault();
        panStateRef.current = {
          startX: e.clientX,
          startY: e.clientY,
          origX: c.camRef.current.x,
          origY: c.camRef.current.y,
        };
        setIsPanning(true);
        return;
      }
      if (e.button !== 0) return;

      if (mode === "pen" || mode === "line" || mode === "shape") {
        const w = clientToWorld(e.clientX, e.clientY);
        drawStateRef.current = { kind: mode, points: [w] };
        setDrawPreview({ kind: mode, points: [w] });
        return;
      }

      if (!e.shiftKey) c.clearSelection();
      const w = clientToWorld(e.clientX, e.clientY);
      marqueeStateRef.current = {
        startWorldX: w.x,
        startWorldY: w.y,
        additive: e.shiftKey,
        baseSelected: new Set(c.selectedNodeIds),
      };
    },
    [clientToWorld]
  );

  const startDragNodes = useCallback(
    (targetIds: Set<string>, e: React.PointerEvent) => {
      const c = ctrlRef.current;
      const origins = collectDragOrigins(
        c.latestRef.current.data.nodes,
        targetIds,
        c.layerLookup.lockedLayerIds
      );
      if (origins.size === 0) return;
      dragStateRef.current = {
        startX: e.clientX,
        startY: e.clientY,
        origins,
        moved: false,
        historyPushed: false,
      };
    },
    []
  );

  const startResizeNode = useCallback(
    (node: JsonCanvasNode, handle: ResizeHandle, e: React.PointerEvent) => {
      if (isNodeEffectivelyLocked(node, ctrlRef.current.layerLookup.lockedLayerIds)) return;
      resizeStateRef.current = {
        nodeId: node.id,
        handle,
        startX: e.clientX,
        startY: e.clientY,
        orig: getNodeRect(node),
        historyPushed: false,
      };
    },
    []
  );

  const startRotateNode = useCallback(
    (node: JsonCanvasNode, e: React.PointerEvent) => {
      if (isNodeEffectivelyLocked(node, ctrlRef.current.layerLookup.lockedLayerIds)) return;
      const r = getNodeRect(node);
      const cx = r.x + r.width / 2;
      const cy = r.y + r.height / 2;
      const w = clientToWorld(e.clientX, e.clientY);
      rotateStateRef.current = {
        nodeId: node.id,
        cx,
        cy,
        startAngle: (Math.atan2(w.y - cy, w.x - cx) * 180) / Math.PI,
        origRotation: node.pwRotation ?? 0,
        historyPushed: false,
      };
    },
    [clientToWorld]
  );

  const startDragWaypoint = useCallback(
    (edge: JsonCanvasEdge, idx: number) => {
      waypointDragRef.current = {
        edgeId: edge.id,
        idx,
        historyPushed: false,
      };
    },
    []
  );

  const startInsertAndDragWaypoint = useCallback(
    (edge: JsonCanvasEdge, point: { x: number; y: number }, insertIdx: number) => {
      const c = ctrlRef.current;
      c.pushHistorySnapshot();
      const next = insertWaypointAt(edge.pwWaypoints, point, insertIdx);
      c.mutateData(
        (prev) => ({
          ...prev,
          edges: prev.edges.map((ed) =>
            ed.id === edge.id ? { ...ed, pwWaypoints: next } : ed
          ),
        }),
        { recordHistory: false }
      );
      waypointDragRef.current = {
        edgeId: edge.id,
        idx: Math.min(insertIdx, next.length - 1),
        historyPushed: true,
      };
    },
    []
  );

  const startDragSegment = useCallback(
    (
      edge: JsonCanvasEdge,
      points: Array<{ x: number; y: number }>,
      segIndex: number,
      orientation: "horizontal" | "vertical"
    ) => {
      segmentDragRef.current = {
        edgeId: edge.id,
        basePoints: points.map((p) => ({ x: p.x, y: p.y })),
        segIndex,
        orientation,
        historyPushed: false,
      };
    },
    []
  );

  const startDragShapeParam = useCallback(
    (nodeId: string, handle: ShapeControlHandle) => {
      const target = ctrlRef.current.latestRef.current.data.nodes.find((n) => n.id === nodeId);
      if (!target || isNodeEffectivelyLocked(target, ctrlRef.current.layerLookup.lockedLayerIds)) {
        return;
      }
      paramDragRef.current = {
        nodeId,
        handle,
        historyPushed: false,
      };
    },
    []
  );

  const startGroupResize = useCallback(
    (nodes: JsonCanvasNode[], handle: ResizeHandle, e: React.PointerEvent) => {
      groupResizeRef.current = initGroupResizeState(
        nodes,
        handle,
        e.clientX,
        e.clientY,
        ctrlRef.current.layerLookup.lockedLayerIds
      );
    },
    []
  );

  const startGroupRotate = useCallback(
    (nodes: JsonCanvasNode[], e: React.PointerEvent) => {
      const w = clientToWorld(e.clientX, e.clientY);
      groupRotateRef.current = initGroupRotateState(
        nodes,
        w,
        ctrlRef.current.layerLookup.lockedLayerIds
      );
    },
    [clientToWorld]
  );

  return {
    isPanning,
    snapGuides,
    marqueeRect,
    draftConn: conn.draftConn,
    drawPreview,
    clientToWorld,
    startBoardPointerDown,
    startDragNodes,
    startResizeNode,
    startRotateNode,
    startDragWaypoint,
    startDragSegment,
    startDragShapeParam,
    startGroupResize,
    startGroupRotate,
    startInsertAndDragWaypoint,
    startConnect: conn.startConnect,
    startReconnectEdge: conn.startReconnectEdge,
    completeConnectOnNode: conn.completeConnectOnNode,
  };
}
