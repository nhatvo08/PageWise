import type {
  CanvasShapeType,
  JsonCanvasData,
  JsonCanvasEdge,
  JsonCanvasNode,
} from "@/contracts";
import { layoutHierarchicalTree } from "./canvas-layout";
import {
  defaultStyleForShape,
  parseClassMermaid,
  parseErMermaid,
  parseMindmapMermaid,
  parseSequenceMermaid,
} from "./canvas-mermaidHelpers";

export { exportCanvasToMermaid } from "./canvas-mermaid-export";

export interface MermaidImportResult {
  data: Pick<JsonCanvasData, "nodes" | "edges">;
  diagramKind: "flowchart" | "mindmap" | "class" | "er" | "sequence";
  warnings: string[];
}

function parseFlowchartNodeToken(raw: string): {
  key: string;
  label: string;
  shape: CanvasShapeType;
} | null {
  const s = raw.trim();
  if (!s) return null;
  const patterns: Array<{ re: RegExp; shape: CanvasShapeType }> = [
    { re: /^([A-Za-z0-9_-]+)\s*\(\[([\s\S]+?)\]\)$/, shape: "terminator" },
    { re: /^([A-Za-z0-9_-]+)\s*\[\(([\s\S]+?)\)\]$/, shape: "cylinder" },
    { re: /^([A-Za-z0-9_-]+)\s*\[\[([\s\S]+?)\]\]$/, shape: "predefined_process" },
    { re: /^([A-Za-z0-9_-]+)\s*\(\(([\s\S]+?)\)\)$/, shape: "ellipse" },
    { re: /^([A-Za-z0-9_-]+)\s*\{\{([\s\S]+?)\}\}$/, shape: "hexagon" },
    { re: /^([A-Za-z0-9_-]+)\s*\{([\s\S]+?)\}$/, shape: "diamond" },
    { re: /^([A-Za-z0-9_-]+)\s*\[\/([\s\S]+?)\/\]$/, shape: "parallelogram" },
    { re: /^([A-Za-z0-9_-]+)\s*\(([\s\S]+?)\)$/, shape: "rounded" },
    { re: /^([A-Za-z0-9_-]+)\s*\[([\s\S]+?)\]$/, shape: "rect" },
    { re: /^([A-Za-z0-9_-]+)$/, shape: "rounded" },
  ];
  for (const { re, shape } of patterns) {
    const m = re.exec(s);
    if (m) {
      const key = m[1];
      const label = (m[2] ?? key).replace(/^["']|["']$/g, "").replace(/<br\s*\/?>/gi, "\n").trim();
      return { key, label, shape };
    }
  }
  return null;
}

function fitSubgraphGroups(
  groupNodes: JsonCanvasNode[],
  laidNodes: JsonCanvasNode[]
): JsonCanvasNode[] {
  return groupNodes.map((grp) => {
    const members = laidNodes.filter((n) => n.pwParentId === grp.id);
    if (members.length === 0) return grp;
    const minX = Math.min(...members.map((n) => n.x)) - 28;
    const minY = Math.min(...members.map((n) => n.y)) - 48;
    const maxX = Math.max(...members.map((n) => n.x + n.width)) + 28;
    const maxY = Math.max(...members.map((n) => n.y + n.height)) + 28;
    return {
      ...grp,
      x: Math.round(minX),
      y: Math.round(minY),
      width: Math.round(maxX - minX),
      height: Math.round(maxY - minY),
    };
  });
}

function parseFlowchartMermaid(
  lines: string[],
  header: string,
  origin: { x: number; y: number },
  makeId: (prefix: string) => string
): Pick<JsonCanvasData, "nodes" | "edges"> {
  const dirMatch = /^(?:flowchart|graph|stateDiagram(?:-v2)?)\s*(TB|TD|BT|LR|RL)?/i.exec(header);
  const direction: "TB" | "LR" = dirMatch && dirMatch[1] && /LR|RL/i.test(dirMatch[1]) ? "LR" : "TB";
  const keyToNode = new Map<string, JsonCanvasNode>();
  const edges: JsonCanvasEdge[] = [];
  const groupNodes: JsonCanvasNode[] = [];
  const activeSubgraphs: Array<{ id: string; label: string; memberIds: string[] }> = [];

  const upsertNode = (token: string): JsonCanvasNode | null => {
    const parsed = parseFlowchartNodeToken(token);
    if (!parsed) return null;
    const existing = keyToNode.get(parsed.key);
    if (existing) {
      if (parsed.label !== parsed.key && existing.text === parsed.key) {
        existing.text = parsed.label;
        existing.pwShape = parsed.shape;
        existing.pwStyle = defaultStyleForShape(parsed.shape);
      }
      return existing;
    }
    const node: JsonCanvasNode = {
      id: makeId("mnode"),
      type: "text",
      x: origin.x,
      y: origin.y,
      width: parsed.shape === "diamond" ? 185 : 200,
      height: parsed.shape === "diamond" ? 126 : 86,
      text: parsed.label,
      pwShape: parsed.shape,
      pwStyle: defaultStyleForShape(parsed.shape),
      pwParentId: activeSubgraphs.length > 0 ? activeSubgraphs[activeSubgraphs.length - 1].id : undefined,
    };
    if (activeSubgraphs.length > 0) {
      activeSubgraphs[activeSubgraphs.length - 1].memberIds.push(node.id);
    }
    keyToNode.set(parsed.key, node);
    return node;
  };

  const edgeRe = /^(.+?)\s*(-->|-\.->|==>|---|-\.-)(?:\|([^|]+)\|)?\s*(.+)$/;
  for (let i = dirMatch ? 1 : 0; i < lines.length; i++) {
    const line = lines[i].trim();
    const sgMatch = /^subgraph\s+(?:([A-Za-z0-9_-]+)\s*\[)?([^\]\n]+)\]?$/i.exec(line);
    if (sgMatch) {
      activeSubgraphs.push({
        id: makeId("grp"),
        label: (sgMatch[2] || sgMatch[1] || "Group").replace(/^["']|["']$/g, "").trim(),
        memberIds: [],
      });
      continue;
    }
    if (/^end$/i.test(line) && activeSubgraphs.length > 0) {
      const done = activeSubgraphs.pop()!;
      groupNodes.push({
        id: done.id,
        type: "group",
        x: origin.x,
        y: origin.y,
        width: 320,
        height: 200,
        label: done.label,
        color: "5",
      });
      continue;
    }
    if (!line || /^(style|classDef|class|click|linkStyle)\b/i.test(line)) {
      continue;
    }
    const m = edgeRe.exec(line);
    if (m) {
      const from = upsertNode(m[1]);
      const to = upsertNode(m[4]);
      if (from && to) {
        const op = m[2];
        edges.push({
          id: makeId("medge"),
          fromNode: from.id,
          toNode: to.id,
          label: m[3]?.trim() || undefined,
          toEnd: op.includes(">") ? "arrow" : "none",
          pwLineStyle: op.includes(".") ? "dashed" : "solid",
          pwStrokeWidth: op.startsWith("==") ? 3.5 : 2,
          pwPathStyle: "orthogonal",
          pwRounded: true,
        });
      }
    } else {
      upsertNode(line);
    }
  }

  const laid = layoutHierarchicalTree({ nodes: Array.from(keyToNode.values()), edges }, direction);
  const sizedGroups = fitSubgraphGroups(groupNodes, laid.nodes);
  return { nodes: [...sizedGroups, ...laid.nodes], edges: laid.edges };
}

/**
 * Parse Mermaid syntax (flowchart/graph, mindmap, classDiagram, erDiagram, sequenceDiagram)
 * into editable Canvas nodes & edges with automatic hierarchical layout.
 */
export function parseMermaidToCanvas(
  source: string,
  origin: { x: number; y: number } = { x: 80, y: 80 },
  makeId: (prefix: string) => string = (p) => `${p}_${Math.random().toString(36).slice(2, 9)}`
): MermaidImportResult {
  const warnings: string[] = [];
  const cleaned = source
    .replace(/^```(?:mermaid)?\s*/i, "")
    .replace(/```\s*$/, "")
    .trim();
  const lines = cleaned
    .split(/\r?\n/)
    .map((l) => l.replace(/%%.*$/, "").trimEnd())
    .filter((l) => l.trim().length > 0);

  if (lines.length === 0) {
    return { data: { nodes: [], edges: [] }, diagramKind: "flowchart", warnings: ["Empty Mermaid input"] };
  }

  const header = lines[0].trim();

  if (/^sequenceDiagram\b/i.test(header)) {
    return { data: parseSequenceMermaid(lines, origin, makeId), diagramKind: "sequence", warnings };
  }
  if (/^mindmap\b/i.test(header)) {
    return { data: parseMindmapMermaid(lines, origin, makeId), diagramKind: "mindmap", warnings };
  }
  if (/^erDiagram\b/i.test(header)) {
    return { data: parseErMermaid(lines, origin, makeId), diagramKind: "er", warnings };
  }
  if (/^classDiagram\b/i.test(header)) {
    return { data: parseClassMermaid(lines, origin, makeId), diagramKind: "class", warnings };
  }

  return {
    data: parseFlowchartMermaid(lines, header, origin, makeId),
    diagramKind: "flowchart",
    warnings,
  };
}
