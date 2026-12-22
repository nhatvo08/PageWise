import type { JsonCanvasNode } from "@/contracts";
import { getEffectiveNodeHeight } from "../canvas-geometry";

export function isContainerNode(node: JsonCanvasNode): boolean {
  return (
    node.type === "group" ||
    node.pwShape === "swimlane_h" ||
    node.pwShape === "swimlane_v" ||
    node.pwShape === "container" ||
    node.pwShape === "uml_package"
  );
}

/**
 * Return true if `ancestorId` is a parent/grandparent of `nodeId` (cycle-safe).
 */
export function isDescendantOf(
  nodesById: Map<string, JsonCanvasNode>,
  nodeId: string,
  ancestorId: string
): boolean {
  let cur = nodesById.get(nodeId)?.pwParentId;
  const seen = new Set<string>([nodeId]);
  while (cur && !seen.has(cur)) {
    if (cur === ancestorId) return true;
    seen.add(cur);
    cur = nodesById.get(cur)?.pwParentId;
  }
  return false;
}

/**
 * Collect all recursive descendant node IDs belonging to a container via `pwParentId`.
 */
export function getContainerDescendantIds(
  nodes: JsonCanvasNode[],
  containerId: string
): Set<string> {
  const childrenMap = new Map<string, string[]>();
  for (const n of nodes) {
    if (!n.pwParentId) continue;
    const list = childrenMap.get(n.pwParentId) ?? [];
    list.push(n.id);
    childrenMap.set(n.pwParentId, list);
  }
  const result = new Set<string>();
  const stack = [...(childrenMap.get(containerId) ?? [])];
  while (stack.length > 0) {
    const id = stack.pop()!;
    if (result.has(id) || id === containerId) continue;
    result.add(id);
    for (const next of childrenMap.get(id) ?? []) {
      stack.push(next);
    }
  }
  return result;
}

/**
 * Return IDs of nodes hidden because an ancestor container has `pwCollapsed: true`.
 */
export function getCollapsedHiddenNodeIds(nodes: JsonCanvasNode[]): Set<string> {
  const hidden = new Set<string>();
  const stack = nodes.filter((n) => n.pwCollapsed && isContainerNode(n)).map((n) => n.id);
  if (!stack.length) return hidden;
  const children = new Map<string, string[]>();
  for (const { id, pwParentId } of nodes) {
    if (!pwParentId || id === pwParentId) continue;
    const siblings = children.get(pwParentId);
    if (siblings) siblings.push(id);
    else children.set(pwParentId, [id]);
  }
  // Expand each subtree once even with nested collapsed groups or cyclic input.
  while (stack.length) {
    const id = stack.pop()!;
    for (const child of children.get(id) ?? []) {
      hidden.add(child);
      stack.push(child);
    }
    children.delete(id);
  }
  return hidden;
}

/**
 * Find the smallest enclosing container at the center of `node` (excluding itself
 * and its own descendants) for draw.io-style drag-to-reparent.
 */
export function findEnclosingContainer(
  node: JsonCanvasNode,
  allNodes: JsonCanvasNode[]
): JsonCanvasNode | null {
  const byId = new Map(allNodes.map((n) => [n.id, n]));
  const cx = node.x + node.width / 2;
  const cy = node.y + getEffectiveNodeHeight(node) / 2;
  let best: JsonCanvasNode | null = null;
  let bestArea = Infinity;

  for (const cand of allNodes) {
    if (cand.id === node.id || !isContainerNode(cand) || cand.pwHidden || cand.pwCollapsed) {
      continue;
    }
    if (isDescendantOf(byId, cand.id, node.id)) continue;
    const ch = getEffectiveNodeHeight(cand);
    if (cx >= cand.x && cx <= cand.x + cand.width && cy >= cand.y && cy <= cand.y + ch) {
      const area = cand.width * ch;
      if (area < bestArea) {
        bestArea = area;
        best = cand;
      }
    }
  }
  return best;
}

/**
 * Auto-reparent a list of moved node IDs based on where they were dropped.
 */
export function reparentMovedNodes(
  nodes: JsonCanvasNode[],
  movedIds: Set<string>
): JsonCanvasNode[] {
  let changed = false;
  const next = nodes.map((n) => {
    if (!movedIds.has(n.id) || n.type === "group") return n;
    const parent = findEnclosingContainer(n, nodes);
    const nextParentId = parent?.id;
    if (nextParentId === n.pwParentId) return n;
    changed = true;
    return { ...n, pwParentId: nextParentId };
  });
  return changed ? next : nodes;
}
