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

export function getAnchorPoint(
  node: JsonCanvasNode,
  side: JsonCanvasSide
): { x: number; y: number } {
  switch (side) {
    case "top":
      return { x: node.x + node.width / 2, y: node.y };
    case "right":
      return { x: node.x + node.width, y: node.y + node.height / 2 };
    case "bottom":
      return { x: node.x + node.width / 2, y: node.y + node.height };
    case "left":
      return { x: node.x, y: node.y + node.height / 2 };
  }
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

export function buildBezierPath(
  p1: { x: number; y: number },
  side1: JsonCanvasSide,
  p2: { x: number; y: number },
  side2: JsonCanvasSide
): { d: string; midX: number; midY: number } {
  const dist = Math.max(48, Math.min(180, Math.hypot(p2.x - p1.x, p2.y - p1.y) * 0.4));
  const offset = (p: { x: number; y: number }, side: JsonCanvasSide) => {
    if (side === "top") return { x: p.x, y: p.y - dist };
    if (side === "right") return { x: p.x + dist, y: p.y };
    if (side === "bottom") return { x: p.x, y: p.y + dist };
    return { x: p.x - dist, y: p.y };
  };
  const c1 = offset(p1, side1);
  const c2 = offset(p2, side2);
  const d = `M ${p1.x} ${p1.y} C ${c1.x} ${c1.y}, ${c2.x} ${c2.y}, ${p2.x} ${p2.y}`;
  // Cubic midpoint at t = 0.5
  const midX = 0.125 * p1.x + 0.375 * c1.x + 0.375 * c2.x + 0.125 * p2.x;
  const midY = 0.125 * p1.y + 0.375 * c1.y + 0.375 * c2.y + 0.125 * p2.y;
  return { d, midX, midY };
}
