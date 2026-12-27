import { useCallback, useEffect, useRef, useState } from "react";
import type { CanvasPathPoint } from "@/contracts";
import type { SnapGuideLine, WorldRect } from "./canvas-geometry";
import { useCanvasConnections } from "./useCanvasConnections";
import type { CanvasController } from "./useCanvasController";
import {
  finalizePointerUp,
  hasActiveGesture,
  processPointerMoveStep,
  useGestureStateRefs,
  type GestureLoopContext,
} from "./useCanvasStageGesturesHelpers";
import { useCanvasViewportInput } from "./useCanvasViewportInput";
import { usePointerRelease } from "./usePointerRelease";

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
  const refs = useGestureStateRefs();

  // Global RAF pointer move / pointer up
  useEffect(() => {
    const loopCtx: GestureLoopContext = {
      ctrlRef,
      refs,
      draftConnRef,
      clientToWorld,
      updateDraftCursor,
      finishDraftOnEmptyCanvas,
      setIsPanning,
      setSnapGuides,
      setMarqueeRect,
      setDrawPreview,
    };

    const processMove = () => processPointerMoveStep(loopCtx);

    const onMove = (e: PointerEvent) => {
      if (!hasActiveGesture(refs, draftConnRef)) return;
      refs.latestPointerRef.current = {
        clientX: e.clientX,
        clientY: e.clientY,
        shiftKey: e.shiftKey,
        altKey: e.altKey,
      };
      if (refs.rafIdRef.current === null) {
        refs.rafIdRef.current = window.requestAnimationFrame(processMove);
      }
    };

    const onUp = () => finalizePointerUp(loopCtx);

    window.addEventListener("pointermove", onMove);
    window.addEventListener("pointerup", onUp);
    window.addEventListener("pointercancel", onUp);
    return () => {
      window.removeEventListener("pointermove", onMove);
      window.removeEventListener("pointerup", onUp);
      window.removeEventListener("pointercancel", onUp);
      if (refs.rafIdRef.current !== null) {
        window.cancelAnimationFrame(refs.rafIdRef.current);
      }
      refs.rafIdRef.current = null;
    };
  }, [clientToWorld, draftConnRef, finishDraftOnEmptyCanvas, refs, updateDraftCursor]);

  useCanvasViewportInput({ boardRef, ctrlRef });

  const {
    startBoardPointerDown, startDragNodes, startResizeNode, startRotateNode,
    startDragWaypoint, startDragSegment, startDragShapeParam, startGroupResize,
    startGroupRotate, startInsertAndDragWaypoint,
  } = usePointerRelease({
    ctrlRef,
    panStateRef: refs.panStateRef,
    setIsPanning,
    clientToWorld,
    drawStateRef: refs.drawStateRef,
    setDrawPreview,
    marqueeStateRef: refs.marqueeStateRef,
    dragStateRef: refs.dragStateRef,
    resizeStateRef: refs.resizeStateRef,
    rotateStateRef: refs.rotateStateRef,
    waypointDragRef: refs.waypointDragRef,
    segmentDragRef: refs.segmentDragRef,
    paramDragRef: refs.paramDragRef,
    groupResizeRef: refs.groupResizeRef,
    groupRotateRef: refs.groupRotateRef,
  });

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
