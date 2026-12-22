import type { JsonCanvasNode } from "@/contracts";

export const CANVAS_COLLAPSED_HEIGHT = 40;

export function getEffectiveNodeHeight(node: JsonCanvasNode): number {
  return node.pwCollapsed && node.type !== "group"
    ? CANVAS_COLLAPSED_HEIGHT
    : node.height;
}
