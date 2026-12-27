import type { JsonCanvasData, JsonCanvasEdge, JsonCanvasNode } from "@/contracts";
import {
  layoutMindmapTree,
  parseMermaidToTree,
  type MindmapTreeNode,
} from "./mindmap-parser";

export type FlowchartDirection = "TD" | "LR";

const CANVAS_LEVEL_COLORS = ["5", "4", "3", "6", "2"] as const;

export function detectFlowchartDirection(mermaidCode: string): FlowchartDirection {
  const firstLine = mermaidCode
    .replace(/\r\n/g, "\n")
    .split("\n")
    .map((l) => l.trim())
    .find((l) => l && !l.startsWith("%%"));

  if (!firstLine) return "TD";
  if (/^(?:flowchart|graph)\s+(?:LR|RL)\b/i.test(firstLine)) {
    return "LR";
  }
  return "TD";
}

function sanitizeMermaidLabel(label: string): string {
  return label
    .replace(/[\r\n]+/g, " ")
    .replace(/"/g, "'")
    .replace(/[[\]{}]/g, (ch) => (ch === "[" || ch === "{" ? "(" : ")"))
    .replace(/(?:-->|-\.->|==>)/g, "→")
    .replace(/--+/g, "—")
    .replace(/[<>`]/g, "")
    .replace(/\s+/g, " ")
    .trim();
}

export function serializeTreeToMermaid(
  tree: MindmapTreeNode,
  direction: FlowchartDirection = "TD"
): string {
  const lines: string[] = [`flowchart ${direction}`];
  let seq = 0;

  const visit = (node: MindmapTreeNode, parentKey: string | null) => {
    const key = `N${seq++}`;
    let display = sanitizeMermaidLabel(node.label) || "Node";
    if (
      node.unitIndex &&
      !/(?:Trang|Page|Mục|Section|Slide|Unit|Chapter|Chương|Chuong|Ch\.?)\s*\d+/i.test(
        display
      )
    ) {
      display = `${display} (Mục ${node.unitIndex})`;
    }

    if (parentKey === null) {
      lines.push(`  ${key}["${display}"]`);
    } else {
      lines.push(`  ${parentKey} --> ${key}["${display}"]`);
    }

    for (const child of node.children) {
      visit(child, key);
    }
  };

  visit(tree, null);
  return lines.join("\n");
}

export function toggleFlowchartDirection(mermaidCode: string): string {
  const normalized = mermaidCode.replace(/\r\n/g, "\n");
  const current = detectFlowchartDirection(normalized);
  const nextDir: FlowchartDirection = current === "TD" ? "LR" : "TD";

  const headerRe = /^([ \t]*(?:flowchart|graph)[ \t]+)(TD|TB|BT|LR|RL)\b/im;
  if (headerRe.test(normalized)) {
    return normalized.replace(headerRe, `$1${nextDir}`);
  }

  const parsed = parseMermaidToTree(normalized);
  if (parsed) {
    return serializeTreeToMermaid(parsed, nextDir);
  }
  return normalized;
}

export function renameMindmapNode(
  tree: MindmapTreeNode,
  nodeId: string,
  nextLabel: string
): MindmapTreeNode {
  const clean = nextLabel.trim();
  if (!clean) return tree;

  const walk = (node: MindmapTreeNode): MindmapTreeNode => {
    if (node.id === nodeId) {
      return { ...node, label: clean };
    }
    if (node.children.length === 0) return node;
    let changed = false;
    const nextChildren = node.children.map((child) => {
      const updated = walk(child);
      if (updated !== child) changed = true;
      return updated;
    });
    return changed ? { ...node, children: nextChildren } : node;
  };

  return walk(tree);
}

export function addChildMindmapNode(
  tree: MindmapTreeNode,
  parentId: string,
  childLabel: string
): MindmapTreeNode {
  const clean = childLabel.trim();
  if (!clean) return tree;

  const existingIds = new Set<string>();
  const collectIds = (n: MindmapTreeNode) => {
    existingIds.add(n.id);
    for (const c of n.children) collectIds(c);
  };
  collectIds(tree);

  let idx = existingIds.size + 1;
  while (existingIds.has(`node_${idx}`)) idx += 1;
  const newId = `node_${idx}`;

  const walk = (node: MindmapTreeNode): MindmapTreeNode => {
    if (node.id === parentId) {
      return {
        ...node,
        children: [
          ...node.children,
          {
            id: newId,
            label: clean,
            level: node.level + 1,
            children: [],
          },
        ],
      };
    }
    if (node.children.length === 0) return node;
    let changed = false;
    const nextChildren = node.children.map((child) => {
      const updated = walk(child);
      if (updated !== child) changed = true;
      return updated;
    });
    return changed ? { ...node, children: nextChildren } : node;
  };

  return walk(tree);
}

export function deleteMindmapNode(
  tree: MindmapTreeNode,
  nodeId: string
): MindmapTreeNode {
  if (tree.id === nodeId) return tree;

  const walk = (node: MindmapTreeNode): MindmapTreeNode => {
    if (node.children.length === 0) return node;
    const filtered = node.children.filter((c) => c.id !== nodeId);
    let changed = filtered.length !== node.children.length;
    const nextChildren = filtered.map((child) => {
      const updated = walk(child);
      if (updated !== child) changed = true;
      return updated;
    });
    return changed ? { ...node, children: nextChildren } : node;
  };

  return walk(tree);
}

export function convertTreeToJsonCanvas(
  tree: MindmapTreeNode,
  opts?: { documentId?: string | null }
): JsonCanvasData {
  const layout = layoutMindmapTree(tree, new Set());
  const idMap = new Map<string, string>();
  const nodes: JsonCanvasNode[] = [];
  const edges: JsonCanvasEdge[] = [];

  layout.nodes.forEach((ln, idx) => {
    const cid = `mm_${idx + 1}`;
    idMap.set(ln.id, cid);
    const width = Math.max(210, Math.round(ln.width * 1.15));
    const height = Math.max(66, Math.round(ln.height * 1.65));
    const x = Math.round(ln.x * 1.25);
    const y = Math.round(ln.y * 1.65);

    const textPrefix = ln.level === 0 ? "## " : ln.level === 1 ? "### " : "";
    const node: JsonCanvasNode = {
      id: cid,
      type: "text",
      x,
      y,
      width,
      height,
      color: CANVAS_LEVEL_COLORS[Math.min(ln.level, CANVAS_LEVEL_COLORS.length - 1)],
      text: `${textPrefix}${ln.label}`,
    };
    if (opts?.documentId) node.pwDocId = opts.documentId;
    if (ln.unitIndex) node.pwUnitIndex = ln.unitIndex;
    nodes.push(node);
  });

  layout.edges.forEach((le, idx) => {
    const fromNode = idMap.get(le.fromId);
    const toNode = idMap.get(le.toId);
    if (!fromNode || !toNode) return;
    edges.push({
      id: `mme_${idx + 1}`,
      fromNode,
      fromSide: "right",
      fromEnd: "none",
      toNode,
      toSide: "left",
      toEnd: "arrow",
    });
  });

  return { nodes, edges };
}

export function replaceMermaidBlockInMarkdown(
  markdown: string,
  oldCode: string,
  nextCode: string
): string {
  const target = oldCode.replace(/\r\n/g, "\n").trim();
  const replacement = nextCode.replace(/\r\n/g, "\n").trim();
  if (!target || !replacement || target === replacement) return markdown;

  const lines = markdown.replace(/\r\n/g, "\n").split("\n");
  let fenceChar: "`" | "~" | null = null;
  let fenceLen = 0;
  let openIdx = -1;
  let openLine = "";
  let isMermaid = false;
  let innerLines: string[] = [];

  for (let i = 0; i < lines.length; i++) {
    const line = lines[i];
    if (!fenceChar) {
      const m = /^[ \t]*(`{3,}|~{3,})[ \t]*([^\s`~]*)(.*)$/.exec(line);
      if (m) {
        const marker = m[1];
        const ch = marker[0] as "`" | "~";
        if (!(ch === "`" && (m[2] + m[3]).includes("`"))) {
          fenceChar = ch;
          fenceLen = marker.length;
          openIdx = i;
          openLine = line;
          isMermaid = (m[2] || "").toLowerCase() === "mermaid";
          innerLines = [];
        }
      }
      continue;
    }

    const closeRe = new RegExp(`^[ \\t]*${fenceChar}{${fenceLen},}[ \\t]*$`);
    if (closeRe.test(line)) {
      if (isMermaid && innerLines.join("\n").trim() === target) {
        const before = lines.slice(0, openIdx);
        const after = lines.slice(i + 1);
        return [...before, openLine, replacement, line, ...after].join("\n");
      }
      fenceChar = null;
      fenceLen = 0;
      openIdx = -1;
      isMermaid = false;
      innerLines = [];
    } else if (isMermaid) {
      innerLines.push(line);
    }
  }

  return markdown;
}

/**
 * Transforms a Mermaid flowchart so non-root node labels are masked (`? #1`, `? #2`...)
 * unless their 1-based index is present in `revealedIndices` (Occlusion Self-Test mode).
 */
export function buildOccludedMermaid(
  code: string,
  revealedIndices: Set<number>
): { occludedCode: string; totalMasks: number } {
  let maskIdx = 0;
  let rootId: string | null = null;
  const nodeMaskMap = new Map<string, number>();

  const occludedCode = code.replace(
    /(\b[A-Za-z0-9_-]+)\s*\["([^"\n]+)"\]/g,
    (full, nodeId: string, label: string) => {
      if (rootId === null) {
        rootId = nodeId;
        return full;
      }
      if (nodeId === rootId) {
        return full;
      }
      let idx = nodeMaskMap.get(nodeId);
      if (idx === undefined) {
        idx = ++maskIdx;
        nodeMaskMap.set(nodeId, idx);
      }
      if (revealedIndices.has(idx)) {
        return `${nodeId}["✓ ${label}"]`;
      }
      return `${nodeId}["? #${idx}"]`;
    }
  );

  return { occludedCode, totalMasks: maskIdx };
}
