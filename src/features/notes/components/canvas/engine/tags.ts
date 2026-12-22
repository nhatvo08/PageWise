import type { JsonCanvasData, JsonCanvasNode } from "@/contracts";

/**
 * Collect all unique sorted tags across nodes and edges in the canvas view.
 */
export function collectCanvasTags(data: Pick<JsonCanvasData, "nodes" | "edges">): string[] {
  const set = new Set<string>();
  for (const n of data.nodes) {
    for (const tag of n.pwTags ?? []) {
      const clean = tag.trim();
      if (clean) set.add(clean);
    }
  }
  for (const e of data.edges) {
    for (const tag of e.pwTags ?? []) {
      const clean = tag.trim();
      if (clean) set.add(clean);
    }
  }
  return Array.from(set).sort((a, b) => a.localeCompare(b));
}

/**
 * Return true if a node is hidden by the active tag visibility filter.
 * A node with multiple tags stays visible as long as at least one tag is NOT hidden.
 */
export function isHiddenByTags(
  node: Pick<JsonCanvasNode, "pwTags">,
  hiddenTags: Set<string>
): boolean {
  if (hiddenTags.size === 0 || !node.pwTags || node.pwTags.length === 0) {
    return false;
  }
  return node.pwTags.every((t) => hiddenTags.has(t));
}

/**
 * Compute counts per tag for display in the Tags filter tab.
 */
export function countCanvasTags(
  data: Pick<JsonCanvasData, "nodes" | "edges">
): Map<string, number> {
  const counts = new Map<string, number>();
  for (const n of data.nodes) {
    for (const tag of new Set(n.pwTags ?? [])) {
      counts.set(tag, (counts.get(tag) ?? 0) + 1);
    }
  }
  return counts;
}
