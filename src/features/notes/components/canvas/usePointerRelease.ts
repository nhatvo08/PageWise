import { useCallback } from "react";
import type { CanvasPathPoint, JsonCanvasEdge, JsonCanvasNode } from "@/contracts";
import { getNodeRect, type ResizeHandle, type WorldRect } from "./canvas-geometry";
import { collectDragOrigins } from "./canvas-gesture-helpers";
import {
  initGroupResizeState, initGroupRotateState, type GroupResizeState, type GroupRotateState,
  type ParamDragState, type SegmentDragState,
} from "./canvas-drawio-gestures";
import type { ShapeControlHandle } from "./canvas-shape-params";
import { insertWaypointAt } from "./engine/geometry-helpers";
import { isNodeEffectivelyLocked } from "./canvas-layers";
import type { useCanvasController } from "./useCanvasController";
import type { DrawPreviewState } from "./useCanvasStageGestures";

interface UsePointerReleaseArgs {
  ctrlRef: React.RefObject<ReturnType<typeof useCanvasController>>;
  panStateRef: React.RefObject<{ startX: number; startY: number; origX: number; origY: number } | null>;
  setIsPanning: React.Dispatch<React.SetStateAction<boolean>>;
  clientToWorld: (clientX: number, clientY: number) => { x: number; y: number };
  drawStateRef: React.RefObject<{ kind: "pen" | "line" | "shape"; points: CanvasPathPoint[] } | null>;
  setDrawPreview: React.Dispatch<React.SetStateAction<DrawPreviewState | null>>;
  marqueeStateRef: React.RefObject<{ startWorldX: number; startWorldY: number; additive: boolean; baseSelected: Set<string> } | null>;
  dragStateRef: React.RefObject<{ startX: number; startY: number; origins: Map<string, { x: number; y: number }>; moved: boolean; historyPushed: boolean } | null>;
  resizeStateRef: React.RefObject<{ nodeId: string; handle: ResizeHandle; startX: number; startY: number; orig: WorldRect; historyPushed: boolean } | null>;
  rotateStateRef: React.RefObject<{ nodeId: string; cx: number; cy: number; startAngle: number; origRotation: number; historyPushed: boolean } | null>;
  waypointDragRef: React.RefObject<{ edgeId: string; idx: number; historyPushed: boolean } | null>;
  segmentDragRef: React.RefObject<SegmentDragState | null>;
  paramDragRef: React.RefObject<ParamDragState | null>;
  groupResizeRef: React.RefObject<GroupResizeState | null>;
  groupRotateRef: React.RefObject<GroupRotateState | null>;
}

function useBoardAndNodePointerStart({
  ctrlRef, panStateRef, setIsPanning, clientToWorld, drawStateRef, setDrawPreview,
  marqueeStateRef, dragStateRef, resizeStateRef, rotateStateRef, groupResizeRef, groupRotateRef,
}: Pick<
  UsePointerReleaseArgs,
  | "ctrlRef" | "panStateRef" | "setIsPanning" | "clientToWorld" | "drawStateRef" | "setDrawPreview"
  | "marqueeStateRef" | "dragStateRef" | "resizeStateRef" | "rotateStateRef"
  | "groupResizeRef" | "groupRotateRef"
>) {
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
    [
      clientToWorld, ctrlRef, drawStateRef, marqueeStateRef, panStateRef, setDrawPreview,
      setIsPanning,
    ]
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
    [ctrlRef, dragStateRef]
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
    [ctrlRef, resizeStateRef]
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
    [clientToWorld, ctrlRef, rotateStateRef]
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
    [ctrlRef, groupResizeRef]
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
    [clientToWorld, ctrlRef, groupRotateRef]
  );

  return {
    startBoardPointerDown,
    startDragNodes,
    startResizeNode,
    startRotateNode,
    startGroupResize,
    startGroupRotate,
  };
}

function useEdgeAndParamPointerStart({
  ctrlRef, waypointDragRef, segmentDragRef, paramDragRef,
}: Pick<
  UsePointerReleaseArgs,
  "ctrlRef" | "waypointDragRef" | "segmentDragRef" | "paramDragRef"
>) {
  const startDragWaypoint = useCallback(
    (edge: JsonCanvasEdge, idx: number) => {
      waypointDragRef.current = {
        edgeId: edge.id,
        idx,
        historyPushed: false,
      };
    },
    [waypointDragRef]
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
    [ctrlRef, waypointDragRef]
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
    [segmentDragRef]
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
    [ctrlRef, paramDragRef]
  );

  return {
    startDragWaypoint,
    startInsertAndDragWaypoint,
    startDragSegment,
    startDragShapeParam,
  };
}

export function usePointerRelease(args: UsePointerReleaseArgs) {
  const boardAndNode = useBoardAndNodePointerStart(args);
  const edgeAndParam = useEdgeAndParamPointerStart(args);

  return {
    ...boardAndNode,
    ...edgeAndParam,
  };
}
