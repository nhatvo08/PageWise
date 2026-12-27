import type { JsonCanvasNode, JsonCanvasSide } from "@/contracts";

export const CANVAS_COLOR_PRESETS: Record<
  string,
  { border: string; bg: string; label: string }
> = {
  "1": { border: "#ef4444", bg: "rgba(239, 68, 68, 0.08)", label: "Red" },
  "2": { border: "#f97316", bg: "rgba(249, 115, 22, 0.08)", label: "Orange" },
  "3": { border: "#eab308", bg: "rgba(234, 179, 8, 0.10)", label: "Yellow" },
  "4": { border: "#22c55e", bg: "rgba(34, 197, 94, 0.08)", label: "Green" },
  "5": { border: "#06b6d4", bg: "rgba(6, 182, 212, 0.08)", label: "Cyan" },
  "6": { border: "#8b5cf6", bg: "rgba(139, 92, 246, 0.08)", label: "Purple" },
};

export function resolveCanvasColor(color?: string) {
  if (!color) return null;
  if (CANVAS_COLOR_PRESETS[color]) return CANVAS_COLOR_PRESETS[color];
  return {
    border: color,
    bg: `color-mix(in srgb, ${color} 10%, transparent)`,
    label: color,
  };
}
export function pickAutoSides(
  from: JsonCanvasNode,
  to: JsonCanvasNode
): { fromSide: JsonCanvasSide; toSide: JsonCanvasSide } {
  const fcX = from.x + from.width / 2;
  const fcY = from.y + from.height / 2;
  const tcX = to.x + to.width / 2;
  const tcY = to.y + to.height / 2;
  const dx = tcX - fcX;
  const dy = tcY - fcY;
  if (Math.abs(dx) >= Math.abs(dy)) {
    return dx >= 0
      ? { fromSide: "right", toSide: "left" }
      : { fromSide: "left", toSide: "right" };
  }
  return dy >= 0
    ? { fromSide: "bottom", toSide: "top" }
    : { fromSide: "top", toSide: "bottom" };
}