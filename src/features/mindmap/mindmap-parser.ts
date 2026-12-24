import { cleanNodeLabel, extractUnitIndexFromLabel, splitMermaidEdges } from "./mindmap-lexer";
export * from "./mindmap-layout";

export interface MindmapTreeNode {
  id: string;
  label: string;
  level: number;
  unitIndex?: number;
  children: MindmapTreeNode[];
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
