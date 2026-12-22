import { useCallback } from "react";
import type { JsonCanvasData, JsonCanvasNode } from "@/contracts";
import { CANVAS_MAX_ZOOM, CANVAS_MIN_ZOOM, computeNodesBounds, type CanvasCamera } from "./canvas-geometry";

interface UseCanvasZoomArgs {
  setCam: React.Dispatch<React.SetStateAction<CanvasCamera>>;
  camRef: React.RefObject<CanvasCamera>;
  boardSize: { width: number; height: number; };
  latestRef: React.RefObject<{ id: string; title: string; data: JsonCanvasData; }>;
}

export function useCanvasZoom({ setCam, camRef, boardSize, latestRef }: UseCanvasZoomArgs) {
  const zoomAroundScreenPoint = useCallback(
    (nextZoom: number, screenX: number, screenY: number) => {
      const clamped = Math.max(
        CANVAS_MIN_ZOOM,
        Math.min(CANVAS_MAX_ZOOM, nextZoom)
      );
      setCam((prev) => {
        const worldX = (screenX - prev.x) / prev.zoom;
        const worldY = (screenY - prev.y) / prev.zoom;
        return {
          x: screenX - worldX * clamped,
          y: screenY - worldY * clamped,
          zoom: clamped,
        };
      });
    },
    [setCam]
  );

  const zoomByStep = useCallback(
    (factor: number) => {
      zoomAroundScreenPoint(
        camRef.current.zoom * factor,
        boardSize.width / 2,
        boardSize.height / 2
      );
    },
    [boardSize.height, boardSize.width, camRef, zoomAroundScreenPoint]
  );

  const resetZoom100 = useCallback(() => {
    zoomAroundScreenPoint(1, boardSize.width / 2, boardSize.height / 2);
  }, [boardSize.height, boardSize.width, zoomAroundScreenPoint]);

  const fitView = useCallback(
    (targetNodes?: JsonCanvasNode[]) => {
      const list =
        targetNodes && targetNodes.length > 0
          ? targetNodes
          : latestRef.current.data.nodes;
      const bounds = computeNodesBounds(list);
      if (!bounds) {
        setCam({ x: 80, y: 80, zoom: 1 });
        return;
      }
      const pad = 72;
      const zoom = Math.max(
        CANVAS_MIN_ZOOM,
        Math.min(
          1.25,
          Math.min(
            (boardSize.width - pad * 2) / Math.max(1, bounds.width),
            (boardSize.height - pad * 2) / Math.max(1, bounds.height)
          )
        )
      );
      setCam({
        x: boardSize.width / 2 - (bounds.x + bounds.width / 2) * zoom,
        y: boardSize.height / 2 - (bounds.y + bounds.height / 2) * zoom,
        zoom,
      });
    },
    [boardSize.height, boardSize.width, latestRef, setCam]
  );

  const panToWorld = useCallback(
    (wx: number, wy: number, targetZoom?: number) => {
      setCam((prev) => {
        const z = targetZoom ?? prev.zoom;
        return {
          x: boardSize.width / 2 - wx * z,
          y: boardSize.height / 2 - wy * z,
          zoom: z,
        };
      });
    },
    [boardSize.height, boardSize.width, setCam]
  );

  const getViewportCenter = useCallback(() => {
    const c = camRef.current;
    return {
      x: Math.round((boardSize.width / 2 - c.x) / c.zoom),
      y: Math.round((boardSize.height / 2 - c.y) / c.zoom),
    };
  }, [boardSize.height, boardSize.width, camRef]);

  return {
    getViewportCenter, fitView, zoomAroundScreenPoint, zoomByStep, resetZoom100, panToWorld,
  };
}
