export interface MindmapTreeNode {
  id: string;
  label: string;
  level: number;
  unitIndex?: number;
  children: MindmapTreeNode[];
}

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

function extractUnitIndexFromLabel(raw: string): {
  label: string;
  unitIndex?: number;
} {
  let label = raw.trim();
  let unitIndex: number | undefined;

  const wikiMatch = label.match(/\[\[unit:\s*(\d+)\s*\|([^\]]+)\]\]/);
  if (wikiMatch) {
    unitIndex = Number(wikiMatch[1]);
    label = label.replace(wikiMatch[0], wikiMatch[2]).trim();
  } else {
    const parenMatch = label.match(
      /(?:Trang|Page|Mục|Section|Slide|Unit|Chapter|Chương|Chuong|Ch\.?)\s*(\d+)/i
    );
    if (parenMatch) {
      unitIndex = Number(parenMatch[1]);
    }
  }
  return { label, unitIndex };
}

function cleanNodeLabel(raw: string): string {
  let value = raw.trim();
  const wrappers: Array<[string, string]> = [
    ["((", "))"],
    ["([", "])"],
    ["[[", "]]"],
    ["{{", "}}"],
    ['["', '"]'],
    ['("', '")'],
    ["{", "}"],
    ["[", "]"],
    ["(", ")"],
    ['"', '"'],
    ["'", "'"],
  ];
  // Only strip matching outer wrappers; a legitimate trailing `)` such as
  // "Hàm (biến)" must be preserved.
  for (let pass = 0; pass < 2; pass++) {
    let changed = false;
    for (const [open, close] of wrappers) {
      if (
        value.startsWith(open) &&
        value.endsWith(close) &&
        value.length > open.length + close.length
      ) {
        value = value.slice(open.length, value.length - close.length).trim();
        changed = true;
        break;
      }
    }
    if (!changed) break;
  }
  return value
    .replace(/^["']|["']$/g, "")
    .replace(/::icon\([^)]*\)/g, "")
    .replace(/<br\s*\/?>/gi, " ")
    .replace(/\s+/g, " ")
    .trim();
}

const MERMAID_EDGE_AT_START_RE = /^(?:-->|-\.->|==>|---|--\s+[^>\n]*?-->)/;

/**
 * Splits a Mermaid flowchart edge line on top-level arrow tokens while ignoring
 * arrow-like substrings inside quoted strings (`"..."`) or bracketed labels
 * (`[...]`, `(...)`, `{...}`).
 */
function splitMermaidEdges(line: string): string[] {
  const segments: string[] = [];
  let inQuote = false;
  let bracketDepth = 0;
  let parenDepth = 0;
  let braceDepth = 0;
  let segStart = 0;

  let i = 0;
  while (i < line.length) {
    const ch = line[i];

    if (inQuote) {
      if (ch === "\\" && i + 1 < line.length) {
        i += 2;
        continue;
      }
      if (ch === '"') {
        inQuote = false;
      }
      i += 1;
      continue;
    }

    if (ch === '"') {
      inQuote = true;
      i += 1;
      continue;
    }

    if (ch === "[") {
      bracketDepth += 1;
      i += 1;
      continue;
    }
    if (ch === "]") {
      bracketDepth = Math.max(0, bracketDepth - 1);
      i += 1;
      continue;
    }
    if (ch === "(") {
      parenDepth += 1;
      i += 1;
      continue;
    }
    if (ch === ")") {
      parenDepth = Math.max(0, parenDepth - 1);
      i += 1;
      continue;
    }
    if (ch === "{") {
      braceDepth += 1;
      i += 1;
      continue;
    }
    if (ch === "}") {
      braceDepth = Math.max(0, braceDepth - 1);
      i += 1;
      continue;
    }

    if (bracketDepth === 0 && parenDepth === 0 && braceDepth === 0) {
      const m = MERMAID_EDGE_AT_START_RE.exec(line.slice(i));
      if (m) {
        segments.push(line.slice(segStart, i).trim());
        i += m[0].length;
        segStart = i;
        continue;
      }
    }

    i += 1;
  }

  segments.push(line.slice(segStart).trim());
  return segments;
}

/**
 * Parses Mermaid `flowchart`/`graph` syntax (`A["Root"] --> B["Child"]`) or `mindmap`
 * indented syntax into a clean hierarchical `MindmapTreeNode` suitable for interactive rendering.
 */
export function parseMermaidToTree(
  mermaidCode: string,
  fallbackTitle = "Mindmap"
): MindmapTreeNode | null {
  const lines = mermaidCode
    .replace(/\r\n/g, "\n")
    .split("\n")
    .map((l) => l.replace(/\t/g, "  "))
    .filter((l) => l.trim() && !l.trim().startsWith("%%"));

  if (lines.length === 0) return null;
  const firstLine = lines[0].trim().toLowerCase();

  // 1. Indented Mermaid `mindmap` syntax
  if (firstLine.startsWith("mindmap")) {
    const stack: Array<{ indent: number; node: MindmapTreeNode }> = [];
    let root: MindmapTreeNode | null = null;
    let seq = 0;

    for (let i = 1; i < lines.length; i++) {
      const raw = lines[i];
      const trimmed = raw.trim();
      if (!trimmed || trimmed.startsWith("::icon")) continue;
      const indent = raw.length - raw.trimStart().length;
      const stripped = cleanNodeLabel(
        trimmed.replace(/^[A-Za-z0-9_-]+(?=[(\[{])/, "")
      );
      if (!stripped) continue;

      const { label, unitIndex } = extractUnitIndexFromLabel(stripped);
      const node: MindmapTreeNode = {
        id: `mm_${++seq}`,
        label,
        level: 0,
        unitIndex,
        children: [],
      };

      while (stack.length > 0 && stack[stack.length - 1].indent >= indent) {
        stack.pop();
      }
      if (stack.length === 0) {
        if (!root) {
          root = node;
        } else {
          node.level = 1;
          root.children.push(node);
        }
      } else {
        const parent = stack[stack.length - 1].node;
        node.level = parent.level + 1;
        parent.children.push(node);
      }
      stack.push({ indent, node });
    }
    return root;
  }

  // 2. Mermaid `flowchart` / `graph` syntax (`A["Label"] --> B["Child"]`)
  const labels = new Map<string, string>();
  const childrenMap = new Map<string, string[]>();
  const incomingCount = new Map<string, number>();
  const nodeOrder: string[] = [];

  const registerNode = (id: string, rawLabel?: string) => {
    if (!labels.has(id)) {
      nodeOrder.push(id);
      labels.set(id, id);
    }
    if (rawLabel) {
      const cleaned = cleanNodeLabel(rawLabel);
      if (cleaned) labels.set(id, cleaned);
    }
  };

  // Match standalone definitions `ID["Label"]` or `ID(Label)`
  const nodeTokenRe =
    /([A-Za-z0-9_-]+)\s*(\["[^"]*"\]|\(\([^)]*\)\)|\(\[[^\]]*\]\)|\[[^\]]*\]|\((?:[^()]|\([^()]*\))*\)|\{\{[^}]*\}\}|\{[^}]*\})?/g;

  for (const rawLine of lines) {
    const line = rawLine.trim();
    if (
      /^(graph|flowchart|subgraph|end|classDef|class|style|linkStyle)\b/i.test(
        line
      )
    ) {
      continue;
    }

    const arrowSplit = splitMermaidEdges(line);
    if (arrowSplit.length >= 2) {
      const idsInChain: string[] = [];
      for (const seg of arrowSplit) {
        const trimmedSeg = seg.trim().replace(/^\|[^|]*\|\s*/, "");
        nodeTokenRe.lastIndex = 0;
        const m = nodeTokenRe.exec(trimmedSeg);
        if (m && m[1]) {
          registerNode(m[1], m[2]);
          idsInChain.push(m[1]);
        }
      }
      for (let i = 0; i < idsInChain.length - 1; i++) {
        const from = idsInChain[i];
        const to = idsInChain[i + 1];
        if (from === to) continue;
        const list = childrenMap.get(from) || [];
        if (!list.includes(to)) {
          list.push(to);
          childrenMap.set(from, list);
          incomingCount.set(to, (incomingCount.get(to) || 0) + 1);
        }
      }
    } else {
      nodeTokenRe.lastIndex = 0;
      const m = nodeTokenRe.exec(line);
      if (m && m[1] && m[2]) {
        registerNode(m[1], m[2]);
      }
    }
  }

  if (nodeOrder.length === 0) return null;

  const rootCandidates = nodeOrder.filter(
    (id) => (incomingCount.get(id) || 0) === 0
  );
  const visited = new Set<string>();

  const buildNode = (id: string, level: number): MindmapTreeNode => {
    visited.add(id);
    const { label, unitIndex } = extractUnitIndexFromLabel(
      labels.get(id) || id
    );
    const kids: MindmapTreeNode[] = [];
    for (const childId of childrenMap.get(id) || []) {
      if (!visited.has(childId)) {
        kids.push(buildNode(childId, level + 1));
      }
    }
    return { id, label, level, unitIndex, children: kids };
  };

  if (rootCandidates.length === 1) {
    return buildNode(rootCandidates[0], 0);
  }

  const rootIds = rootCandidates.length > 0 ? rootCandidates : [nodeOrder[0]];
  if (rootIds.length === 1) {
    return buildNode(rootIds[0], 0);
  }

  return {
    id: "mm_root",
    label: fallbackTitle,
    level: 0,
    children: rootIds.map((rid) => buildNode(rid, 1)),
  };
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
