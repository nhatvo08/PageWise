"use client";

import type { SnapGuideLine, WorldRect } from "./canvas-geometry";

interface CanvasGuidesWorldLayerProps {
  guides: SnapGuideLine[];
  marquee: WorldRect | null;
  zoom: number;
}

export function CanvasGuidesWorldLayer({
  guides,
  marquee,
  zoom,
}: CanvasGuidesWorldLayerProps) {
  if (guides.length === 0 && !marquee) return null;
  const invStroke = 1.25 / Math.max(0.2, zoom);
  const dash = `${5 / Math.max(0.2, zoom)} ${4 / Math.max(0.2, zoom)}`;

  return (
    <svg
      className="pointer-events-none absolute inset-0 overflow-visible"
      style={{ width: 1, height: 1, zIndex: 45 }}
    >
      {guides.map((g, idx) =>
        g.orientation === "vertical" ? (
          <line
            key={`v-${idx}`}
            x1={g.pos}
            y1={g.from}
            x2={g.pos}
            y2={g.to}
            stroke="var(--accent)"
            strokeWidth={invStroke}
            strokeDasharray={dash}
            opacity={0.85}
          />
        ) : (
          <line
            key={`h-${idx}`}
            x1={g.from}
            y1={g.pos}
            x2={g.to}
            y2={g.pos}
            stroke="var(--accent)"
            strokeWidth={invStroke}
            strokeDasharray={dash}
            opacity={0.85}
          />
        )
      )}

      {marquee && (
        <rect
          x={marquee.x}
          y={marquee.y}
          width={marquee.width}
          height={marquee.height}
          rx={4 / Math.max(0.2, zoom)}
          fill="color-mix(in srgb, var(--accent) 12%, transparent)"
          stroke="var(--accent)"
          strokeWidth={invStroke}
        />
      )}
    </svg>
  );
}