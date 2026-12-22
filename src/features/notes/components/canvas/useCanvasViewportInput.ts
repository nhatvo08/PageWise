"use client";

import { useEffect } from "react";
import { CANVAS_MAX_ZOOM, CANVAS_MIN_ZOOM } from "./canvas-geometry";
import type { CanvasController } from "./useCanvasController";

interface UseCanvasViewportInputOptions {
  boardRef: React.RefObject<HTMLDivElement | null>;
  ctrlRef: React.MutableRefObject<CanvasController>;
}

/** Handles wheel zoom/pan and multi-touch pinch-zoom / 2-finger pan on the canvas board. */
export function useCanvasViewportInput({
  boardRef,
  ctrlRef,
}: UseCanvasViewportInputOptions) {
  useEffect(() => {
    const el = boardRef.current;
    if (!el) return;
    const onWheel = (e: WheelEvent) => {
      e.preventDefault();
      const c = ctrlRef.current;
      const rect = el.getBoundingClientRect();
      if (e.ctrlKey || e.metaKey || c.prefs.inputMode === "mouse") {
        const factor = e.deltaY < 0 ? 1.1 : 0.9;
        const nextZoom = Math.max(
          CANVAS_MIN_ZOOM,
          Math.min(CANVAS_MAX_ZOOM, c.camRef.current.zoom * factor)
        );
        c.zoomAroundScreenPoint(
          nextZoom,
          e.clientX - rect.left,
          e.clientY - rect.top
        );
      } else {
        c.setCam((prev) => ({
          ...prev,
          x: prev.x - e.deltaX,
          y: prev.y - e.deltaY,
        }));
      }
    };
    el.addEventListener("wheel", onWheel, { passive: false });

    // Multi-touch pinch-zoom & 2-finger pan for tablets / trackpads
    let lastPinchDist: number | null = null;
    let lastMid: { x: number; y: number } | null = null;
    const onTouchStart = (e: TouchEvent) => {
      if (e.touches.length === 2) {
        const [a, b] = [e.touches[0], e.touches[1]];
        lastPinchDist = Math.hypot(b.clientX - a.clientX, b.clientY - a.clientY);
        lastMid = { x: (a.clientX + b.clientX) / 2, y: (a.clientY + b.clientY) / 2 };
      }
    };
    const onTouchMove = (e: TouchEvent) => {
      if (e.touches.length !== 2 || lastPinchDist === null || !lastMid) return;
      e.preventDefault();
      const [a, b] = [e.touches[0], e.touches[1]];
      const dist = Math.hypot(b.clientX - a.clientX, b.clientY - a.clientY);
      const mid = { x: (a.clientX + b.clientX) / 2, y: (a.clientY + b.clientY) / 2 };
      const c = ctrlRef.current;
      const rect = el.getBoundingClientRect();
      if (dist > 10 && lastPinchDist > 10) {
        const ratio = dist / lastPinchDist;
        c.zoomAroundScreenPoint(
          Math.max(CANVAS_MIN_ZOOM, Math.min(CANVAS_MAX_ZOOM, c.camRef.current.zoom * ratio)),
          mid.x - rect.left,
          mid.y - rect.top
        );
      }
      const dx = mid.x - lastMid.x;
      const dy = mid.y - lastMid.y;
      c.setCam((prev) => ({
        ...prev,
        x: prev.x + dx,
        y: prev.y + dy,
      }));
      lastPinchDist = dist;
      lastMid = mid;
    };
    const onTouchEnd = () => {
      lastPinchDist = null;
      lastMid = null;
    };
    el.addEventListener("touchstart", onTouchStart, { passive: true });
    el.addEventListener("touchmove", onTouchMove, { passive: false });
    el.addEventListener("touchend", onTouchEnd, { passive: true });
    el.addEventListener("touchcancel", onTouchEnd, { passive: true });
    return () => {
      el.removeEventListener("wheel", onWheel);
      el.removeEventListener("touchstart", onTouchStart);
      el.removeEventListener("touchmove", onTouchMove);
      el.removeEventListener("touchend", onTouchEnd);
      el.removeEventListener("touchcancel", onTouchEnd);
    };
  }, [boardRef, ctrlRef]);
}
