"use client";

import { memo, useMemo, useRef } from "react";
import type { JsonCanvasNode } from "@/contracts";
import { resolveCanvasColor } from "./canvas-colors";
import { getEffectiveNodeHeight } from "./canvas-geometry";

interface CanvasMinimapProps {
  nodes: JsonCanvasNode[];
  selectedNodeIds: Set<string>;
  cam: { x: number; y: number; zoom: number };
  viewport: { width: number; height: number };
  onNavigateWorld?: (wx: number, wy: number) => void;
}

const pad = 80;
const mapW = 164;
const mapH = 104;

function getMapBounds(nodes: JsonCanvasNode[]) {
  let minX = Infinity;
  let minY = Infinity;
  let maxX = -Infinity;
  let maxY = -Infinity;

  for (const n of nodes) {
    const h = getEffectiveNodeHeight(n);
    minX = Math.min(minX, n.x);
    minY = Math.min(minY, n.y);
    maxX = Math.max(maxX, n.x + n.width);
    maxY = Math.max(maxY, n.y + h);
  }

  const scale = Math.min(
    mapW / Math.max(400, maxX - minX + pad * 2),
    mapH / Math.max(260, maxY - minY + pad * 2)
  );
  return { minX, minY, maxX, maxY, scale };
}

// Keep the miniature at a fixed scale relative to the diagram. Only the
// parent transform and viewport box need to change when the camera moves.
const Miniature = memo(function Miniature({
  nodes, selectedNodeIds, bounds,
}: Pick<CanvasMinimapProps, "nodes" | "selectedNodeIds"> & {
  bounds: ReturnType<typeof getMapBounds>;
}) {
  const { minX, minY, scale } = bounds;
  return nodes.map((n) => {
    const c = resolveCanvasColor(n.color);
    const selected = selectedNodeIds.has(n.id);
    const h = getEffectiveNodeHeight(n);
    return (
      <div
        key={n.id}
        className="absolute rounded-[2px]"
        style={{
          left: (n.x - minX) * scale,
          top: (n.y - minY) * scale,
          width: Math.max(4, n.width * scale),
          height: Math.max(3, h * scale),
          backgroundColor:
            n.type === "group"
              ? "transparent"
              : selected
                ? "var(--accent)"
                : c?.border || "var(--text-muted)",
          border:
            n.type === "group"
              ? `1px dashed ${c?.border || "var(--text-muted)"}`
              : selected
                ? "1px solid var(--accent)"
                : undefined,
          opacity: n.type === "group" ? 0.6 : selected ? 1 : 0.72,
        }}
      />
    );
  });
});

export function CanvasMinimap({
  nodes,
  selectedNodeIds,
  cam,
  viewport,
  onNavigateWorld,
}: CanvasMinimapProps) {
  const draggingRef = useRef(false);
  const innerRef = useRef<HTMLDivElement | null>(null);

  const bounds = useMemo(() => getMapBounds(nodes), [nodes]);
  if (nodes.length === 0) return null;
  const { minX, minY, maxX, maxY } = bounds;
  const vpLeft = -cam.x / cam.zoom;
  const vpTop = -cam.y / cam.zoom;
  const vpW = viewport.width / cam.zoom;
  const vpH = viewport.height / cam.zoom;

  const boundMinX = Math.min(minX, vpLeft);
  const boundMinY = Math.min(minY, vpTop);
  const boundMaxX = Math.max(maxX, vpLeft + vpW);
  const boundMaxY = Math.max(maxY, vpTop + vpH);

  const spanX = Math.max(400, boundMaxX - boundMinX + pad * 2);
  const spanY = Math.max(260, boundMaxY - boundMinY + pad * 2);
  const scale = Math.min(mapW / spanX, mapH / spanY);

  const panToPointer = (clientX: number, clientY: number) => {
    if (!onNavigateWorld || !innerRef.current) return;
    const rect = innerRef.current.getBoundingClientRect();
    const mx = clientX - rect.left;
    const my = clientY - rect.top;
    const wx = mx / scale + boundMinX - pad;
    const wy = my / scale + boundMinY - pad;
    onNavigateWorld(wx, wy);
  };

  return (
    <div
      onPointerDown={(e) => {
        e.stopPropagation();
        draggingRef.current = true;
        (e.currentTarget as HTMLDivElement).setPointerCapture(e.pointerId);
        panToPointer(e.clientX, e.clientY);
      }}
      onPointerMove={(e) => {
        if (!draggingRef.current) return;
        e.stopPropagation();
        panToPointer(e.clientX, e.clientY);
      }}
      onLostPointerCapture={() => { draggingRef.current = false; }}
      onPointerUp={(e) => {
        e.stopPropagation();
        draggingRef.current = false;
      }}
      className="absolute bottom-3 right-3 z-30 rounded-xl border p-1.5 shadow-md cursor-pointer select-none"
      style={{
        width: mapW + 12,
        height: mapH + 12,
        backgroundColor:
          "color-mix(in srgb, var(--bg-elevated) 92%, transparent)",
        borderColor: "var(--border-subtle)",
        backdropFilter: "blur(6px)",
      }}
      title="Click or drag minimap to pan"
    >
      <div ref={innerRef} className="relative h-full w-full overflow-hidden">
        <div
          className="absolute left-0 top-0 origin-top-left pointer-events-none"
          style={{
            transform: `translate(${(minX - boundMinX + pad) * scale}px, ${(minY - boundMinY + pad) * scale}px) scale(${scale / bounds.scale})`,
          }}
        >
          <Miniature nodes={nodes} selectedNodeIds={selectedNodeIds} bounds={bounds} />
        </div>

        {/* Current Viewport Indicator Box */}
        <div
          className="pointer-events-none absolute rounded-[2px] border"
          style={{
            left: (vpLeft - boundMinX + pad) * scale,
            top: (vpTop - boundMinY + pad) * scale,
            width: Math.max(10, vpW * scale),
            height: Math.max(8, vpH * scale),
            borderColor: "var(--accent)",
            backgroundColor:
              "color-mix(in srgb, var(--accent) 14%, transparent)",
          }}
        />
      </div>
    </div>
  );
}
