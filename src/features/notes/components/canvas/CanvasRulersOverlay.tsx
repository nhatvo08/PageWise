"use client";

import type { CanvasDiagramSettings, CanvasManualGuide } from "@/contracts";
import type { CanvasCamera } from "./canvas-geometry";

export function getPageSheetDimensions(
  format: NonNullable<CanvasDiagramSettings["pageFormat"]> = "a4",
  orientation: NonNullable<CanvasDiagramSettings["pageOrientation"]> = "landscape"
): { width: number; height: number } {
  const base: Record<string, { w: number; h: number }> = {
    a4: { w: 794, h: 1123 },
    letter: { w: 816, h: 1056 },
    a3: { w: 1123, h: 1587 },
    "16_9": { w: 1280, h: 720 },
  };
  const dim = base[format] ?? base.a4;
  if (format === "16_9") {
    return orientation === "portrait"
      ? { width: dim.h, height: dim.w }
      : { width: dim.w, height: dim.h };
  }
  return orientation === "landscape"
    ? { width: dim.h, height: dim.w }
    : { width: dim.w, height: dim.h };
}

interface CanvasPageViewOverlayProps {
  diagram?: CanvasDiagramSettings;
}

export function CanvasPageViewOverlay({ diagram }: CanvasPageViewOverlayProps) {
  if (!diagram?.pageView) return null;
  const { width, height } = getPageSheetDimensions(
    diagram.pageFormat ?? "a4",
    diagram.pageOrientation ?? "landscape"
  );
  return (
    <div
      className="pointer-events-none absolute"
      style={{
        left: 0,
        top: 0,
        width,
        height,
        border: "1.5px dashed color-mix(in srgb, var(--accent) 50%, var(--border-subtle))",
        backgroundColor: "color-mix(in srgb, var(--bg-elevated) 55%, transparent)",
        boxShadow: "0 4px 28px rgba(0,0,0,0.08)",
        borderRadius: 4,
        zIndex: 1,
      }}
    >
      <span
        className="absolute left-2 -top-5 rounded px-1.5 py-0.5 text-[10px] font-semibold uppercase"
        style={{
          backgroundColor: "var(--bg-elevated)",
          color: "var(--text-muted)",
        }}
      >
        {(diagram.pageFormat ?? "a4").replace("_", ":")} ·{" "}
        {diagram.pageOrientation ?? "landscape"} ({width}×{height})
      </span>
    </div>
  );
}

interface CanvasManualGuidesWorldProps {
  guides?: CanvasManualGuide[];
  onRemoveGuide: (id: string) => void;
}

export function CanvasManualGuidesWorld({
  guides,
  onRemoveGuide,
}: CanvasManualGuidesWorldProps) {
  if (!guides || guides.length === 0) return null;
  return (
    <>
      {guides.map((g) =>
        g.axis === "x" ? (
          <div
            key={g.id}
            onDoubleClick={(e) => {
              e.stopPropagation();
              onRemoveGuide(g.id);
            }}
            title="Double-click to remove guide"
            className="pointer-events-auto absolute cursor-ew-resize"
            style={{
              left: g.pos - 2,
              top: -10000,
              width: 5,
              height: 20000,
              zIndex: 99980,
            }}
          >
            <div
              className="mx-auto h-full w-px"
              style={{ backgroundColor: "#06b6d4", opacity: 0.75 }}
            />
          </div>
        ) : (
          <div
            key={g.id}
            onDoubleClick={(e) => {
              e.stopPropagation();
              onRemoveGuide(g.id);
            }}
            title="Double-click to remove guide"
            className="pointer-events-auto absolute cursor-ns-resize"
            style={{
              top: g.pos - 2,
              left: -10000,
              height: 5,
              width: 20000,
              zIndex: 99980,
            }}
          >
            <div
              className="my-auto w-full h-px"
              style={{ backgroundColor: "#06b6d4", opacity: 0.75 }}
            />
          </div>
        )
      )}
    </>
  );
}

interface CanvasRulersBarProps {
  visible: boolean;
  cam: CanvasCamera;
  boardSize: { width: number; height: number };
  onAddGuide: (axis: "x" | "y", worldPos: number) => void;
}

export function CanvasRulersBar({
  visible,
  cam,
  boardSize,
  onAddGuide,
}: CanvasRulersBarProps) {
  if (!visible) return null;

  const step = cam.zoom < 0.4 ? 200 : cam.zoom < 0.8 ? 100 : 50;
  const startWorldX = Math.floor((-cam.x / cam.zoom) / step) * step;
  const endWorldX = Math.ceil(((boardSize.width - cam.x) / cam.zoom) / step) * step;
  const startWorldY = Math.floor((-cam.y / cam.zoom) / step) * step;
  const endWorldY = Math.ceil(((boardSize.height - cam.y) / cam.zoom) / step) * step;

  const xTicks: number[] = [];
  for (let x = startWorldX; x <= endWorldX && xTicks.length < 120; x += step) {
    xTicks.push(x);
  }
  const yTicks: number[] = [];
  for (let y = startWorldY; y <= endWorldY && yTicks.length < 120; y += step) {
    yTicks.push(y);
  }

  return (
    <>
      {/* Corner */}
      <div
        className="pointer-events-none absolute left-0 top-0 z-30 h-5 w-5 border-b border-r"
        style={{
          backgroundColor: "var(--bg-elevated)",
          borderColor: "var(--border-subtle)",
        }}
      />

      {/* Top Horizontal Ruler (click to add horizontal guide) */}
      <div
        onPointerDown={(e) => {
          e.stopPropagation();
          const rect = e.currentTarget.getBoundingClientRect();
          const sx = e.clientX - rect.left + 20;
          const wx = (sx - cam.x) / cam.zoom;
          onAddGuide("x", wx);
        }}
        title="Click ruler to add vertical guide"
        className="absolute left-5 right-0 top-0 z-30 h-5 overflow-hidden border-b select-none cursor-crosshair"
        style={{
          backgroundColor: "var(--bg-elevated)",
          borderColor: "var(--border-subtle)",
        }}
      >
        {xTicks.map((wx) => {
          const sx = wx * cam.zoom + cam.x - 20;
          return (
            <div
              key={wx}
              className="pointer-events-none absolute top-0 bottom-0 border-l pl-0.5 text-[9px] tabular-nums"
              style={{
                left: sx,
                borderColor: "var(--border-subtle)",
                color: "var(--text-muted)",
              }}
            >
              {wx}
            </div>
          );
        })}
      </div>

      {/* Left Vertical Ruler (click to add horizontal guide) */}
      <div
        onPointerDown={(e) => {
          e.stopPropagation();
          const rect = e.currentTarget.getBoundingClientRect();
          const sy = e.clientY - rect.top + 20;
          const wy = (sy - cam.y) / cam.zoom;
          onAddGuide("y", wy);
        }}
        title="Click ruler to add horizontal guide"
        className="absolute bottom-0 left-0 top-5 z-30 w-5 overflow-hidden border-r select-none cursor-crosshair"
        style={{
          backgroundColor: "var(--bg-elevated)",
          borderColor: "var(--border-subtle)",
        }}
      >
        {yTicks.map((wy) => {
          const sy = wy * cam.zoom + cam.y - 20;
          return (
            <div
              key={wy}
              className="pointer-events-none absolute left-0 right-0 border-t pt-0.5 text-[8px] tabular-nums"
              style={{
                top: sy,
                borderColor: "var(--border-subtle)",
                color: "var(--text-muted)",
                writingMode: "vertical-rl",
              }}
            >
              {wy}
            </div>
          );
        })}
      </div>
    </>
  );
}
