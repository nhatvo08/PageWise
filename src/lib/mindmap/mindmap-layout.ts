import type { MindmapTreeNode } from "./mindmap-parser";
export interface LayoutNode {
  id: string;
  label: string;
  level: number;
  unitIndex?: number;
  x: number;
  y: number;
  width: number;
  height: number;
  childCount: number;
  collapsed: boolean;
}

export interface LayoutEdge {
  fromId: string;
  toId: string;
  x1: number;
  y1: number;
  x2: number;
  y2: number;
}

/**
 * Computes a collision-free left-to-right hierarchical mindmap layout for arbitrarily large trees
 * while respecting user-collapsed branches.
 */
export function layoutMindmapTree(
  root: MindmapTreeNode,
  collapsedIds: Set<string>
): {
  nodes: LayoutNode[];
  edges: LayoutEdge[];
  width: number;
  height: number;
} {
  const nodes: LayoutNode[] = [];
  const edges: LayoutEdge[] = [];
  const NODE_HEIGHT = 38;
  const V_GAP = 14;
  const H_GAP = 56;
  const PADDING = 28;

  const measureWidth = (label: string, hasKids: boolean) => {
    const chars = Math.min(34, Math.max(8, label.length));
    return Math.round(chars * 7.2 + (hasKids ? 40 : 24));
  };

  let cursorY = PADDING;

  const place = (
    node: MindmapTreeNode,
    x: number
  ): { centerY: number; layoutNode: LayoutNode } => {
    const width = measureWidth(node.label, node.children.length > 0);
    const isCollapsed = collapsedIds.has(node.id);
    const visibleChildren = isCollapsed ? [] : node.children;

    if (visibleChildren.length === 0) {
      const y = cursorY;
      cursorY += NODE_HEIGHT + V_GAP;
      const ln: LayoutNode = {
        id: node.id,
        label: node.label,
        level: node.level,
        unitIndex: node.unitIndex,
        x,
        y,
        width,
        height: NODE_HEIGHT,
        childCount: node.children.length,
        collapsed: isCollapsed,
      };
      nodes.push(ln);
      return { centerY: y + NODE_HEIGHT / 2, layoutNode: ln };
    }

    const childX = x + width + H_GAP;
    const placedKids = visibleChildren.map((c) => place(c, childX));
    const firstY = placedKids[0].centerY;
    const lastY = placedKids[placedKids.length - 1].centerY;
    const centerY = (firstY + lastY) / 2;
    const y = centerY - NODE_HEIGHT / 2;

    const ln: LayoutNode = {
      id: node.id,
      label: node.label,
      level: node.level,
      unitIndex: node.unitIndex,
      x,
      y,
      width,
      height: NODE_HEIGHT,
      childCount: node.children.length,
      collapsed: isCollapsed,
    };
    nodes.push(ln);

    for (const pk of placedKids) {
      edges.push({
        fromId: ln.id,
        toId: pk.layoutNode.id,
        x1: ln.x + ln.width,
        y1: centerY,
        x2: pk.layoutNode.x,
        y2: pk.centerY,
      });
    }

    return { centerY, layoutNode: ln };
  };

  place(root, PADDING);

  let maxX = 400;
  let maxY = 220;
  for (const n of nodes) {
    maxX = Math.max(maxX, n.x + n.width + PADDING);
    maxY = Math.max(maxY, n.y + n.height + PADDING);
  }

  return { nodes, edges, width: maxX, height: maxY };
}

/**
 * Extracts the logical Mermaid node ID from a rendered SVG `<g class="node" id="...">`
 * attribute (e.g. `flowchart-Root-0` -> `Root`, `flowchart-A_1-12` -> `A_1`).
 */
export function extractMermaidDomNodeId(domId: string | null | undefined): string | null {
  if (!domId) return null;
  const m = /^(?:flowchart|graph|state|classid)-(.+)-\d+$/i.exec(domId.trim());
  if (m && m[1]) return m[1];
  return null;
}

function normalizeNodeMatchText(text: string): string {
  return text
    .replace(/^✓\s*/, "")
    .replace(/\s+/g, " ")
    .trim()
    .toLowerCase();
}

/**
 * Resolves a clicked Mermaid SVG node back to its parsed `MindmapTreeNode` so
 * tree operations (rename, add child, delete, jump-to-unit) work directly on
 * native Mermaid diagrams.
 */
export function findMindmapNodeByMatch(
  tree: MindmapTreeNode | null,
  query: { domId?: string | null; rawLabel: string }
): MindmapTreeNode | null {
  if (!tree) return null;

  const allNodes: MindmapTreeNode[] = [];
  const collect = (node: MindmapTreeNode) => {
    allNodes.push(node);
    for (const child of node.children) collect(child);
  };
  collect(tree);

  const logicalId = extractMermaidDomNodeId(query.domId);
  if (logicalId) {
    const exactId = allNodes.find((n) => n.id === logicalId);
    if (exactId) return exactId;
    const lowerId = logicalId.toLowerCase();
    const ciId = allNodes.find((n) => n.id.toLowerCase() === lowerId);
    if (ciId) return ciId;
  }

  const normalizedRaw = normalizeNodeMatchText(query.rawLabel);
  if (!normalizedRaw) return null;

  const exactLabel = allNodes.find(
    (n) => normalizeNodeMatchText(n.label) === normalizedRaw
  );
  if (exactLabel) return exactLabel;

  // Also check stripping trailing unit citation such as "(Mục 3)"
  const strippedRaw = normalizedRaw
    .replace(/\s*\((?:trang|page|mục|section|slide|unit|ch\.?)\s*\d+\)\s*$/i, "")
    .trim();
  if (strippedRaw) {
    const strippedMatch = allNodes.find(
      (n) =>
        normalizeNodeMatchText(n.label) === strippedRaw ||
        normalizeNodeMatchText(n.label)
          .replace(/\s*\((?:trang|page|mục|section|slide|unit|ch\.?)\s*\d+\)\s*$/i, "")
          .trim() === strippedRaw
    );
    if (strippedMatch) return strippedMatch;
  }

  return null;
}
