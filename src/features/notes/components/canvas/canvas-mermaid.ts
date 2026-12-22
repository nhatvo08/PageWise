import type {
  CanvasShapeType,
  JsonCanvasData,
  JsonCanvasEdge,
  JsonCanvasNode,
} from "@/contracts";
import { layoutHierarchicalTree } from "./canvas-layout";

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

function defaultStyleForShape(shape: CanvasShapeType): JsonCanvasNode["pwStyle"] {
  const darkInk = "#0f172a";
  if (shape === "terminator") return { fill: "#dcfce7", stroke: "#16a34a", textColor: darkInk, strokeWidth: 2, textAlign: "center" };
  if (shape === "diamond") return { fill: "#fef3c7", stroke: "#d97706", textColor: darkInk, strokeWidth: 2, textAlign: "center" };
  if (shape === "cylinder" || shape === "erd_table") return { fill: "#e0f2fe", stroke: "#0284c7", textColor: darkInk, strokeWidth: 2, textAlign: "center" };
  if (shape === "uml_class") return { fill: "#f3e8ff", stroke: "#7c3aed", textColor: darkInk, strokeWidth: 1.8 };
  return { fill: "#dbeafe", stroke: "#2563eb", textColor: darkInk, strokeWidth: 1.8, textAlign: "center" };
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

  // 0. Sequence Diagram
  if (/^sequenceDiagram\b/i.test(header)) {
    const actorMap = new Map<string, string>();
    const nodes: JsonCanvasNode[] = [];
    const edges: JsonCanvasEdge[] = [];
    const ensureActor = (raw: string) => {
      const name = raw.replace(/^["']|["']$/g, "").trim();
      if (!actorMap.has(name)) {
        const id = makeId("seq");
        actorMap.set(name, id);
        nodes.push({
          id,
          type: "text",
          x: origin.x + nodes.length * 220,
          y: origin.y,
          width: 150,
          height: 240,
          text: name,
          pwShape: "uml_lifeline",
          pwStyle: {
            fill: "var(--bg-elevated)",
            stroke: "var(--accent)",
            textColor: "var(--text-primary)",
            strokeWidth: 1.8,
            textAlign: "center",
          },
        });
      }
      return actorMap.get(name)!;
    };
    for (let i = 1; i < lines.length; i++) {
      const l = lines[i].trim();
      const decl = /^(?:participant|actor)\s+([A-Za-z0-9_-]+)(?:\s+as\s+(.+))?$/i.exec(l);
      if (decl) {
        ensureActor(decl[1]);
        continue;
      }
      const msg = /^([A-Za-z0-9_-]+)\s*(->>|-->>|->|-->|-x|--x)\s*([A-Za-z0-9_-]+)\s*:\s*(.+)$/i.exec(l);
      if (msg) {
        const a = ensureActor(msg[1]);
        const b = ensureActor(msg[3]);
        edges.push({
          id: makeId("medge"),
          fromNode: a,
          toNode: b,
          label: msg[4].trim(),
          toEnd: "arrow",
          pwLineStyle: msg[2].startsWith("--") ? "dashed" : "solid",
          pwPathStyle: "straight",
        });
      }
    }
    return { data: { nodes, edges }, diagramKind: "sequence", warnings };
  }

  // 1. Mindmap
  if (/^mindmap\b/i.test(header)) {
    const nodes: JsonCanvasNode[] = [];
    const edges: JsonCanvasEdge[] = [];
    const stack: Array<{ indent: number; id: string }> = [];
    for (let i = 1; i < lines.length; i++) {
      const raw = lines[i];
      const indent = raw.search(/\S/);
      const text = raw.trim().replace(/^root\s*/, "").replace(/^[\(\[\{]+|[\)\]\}]+$/g, "").trim();
      if (!text) continue;
      const id = makeId("mnode");
      const isRoot = nodes.length === 0;
      nodes.push({
        id,
        type: "text",
        x: origin.x,
        y: origin.y,
        width: isRoot ? 210 : 185,
        height: isRoot ? 96 : 74,
        text: isRoot ? `## ${text}` : text,
        pwShape: isRoot ? "ellipse" : "rounded",
        pwStyle: isRoot
          ? { fill: "#1e293b", stroke: "#0f172a", textColor: "#ffffff", strokeWidth: 2, textAlign: "center" }
          : defaultStyleForShape("rounded"),
      });
      while (stack.length > 0 && stack[stack.length - 1].indent >= indent) {
        stack.pop();
      }
      if (stack.length > 0) {
        edges.push({
          id: makeId("medge"),
          fromNode: stack[stack.length - 1].id,
          toNode: id,
          toEnd: "none",
          pwPathStyle: "bezier",
          pwStrokeWidth: 2,
        });
      }
      stack.push({ indent, id });
    }
    const laid = layoutHierarchicalTree({ nodes, edges }, "LR");
    return { data: { nodes: laid.nodes, edges: laid.edges }, diagramKind: "mindmap", warnings };
  }

  // 2. ER Diagram
  if (/^erDiagram\b/i.test(header)) {
    const entityMap = new Map<string, { id: string; rows: string[] }>();
    const edges: JsonCanvasEdge[] = [];
    let currentEntity: string | null = null;
    const ensureEntity = (name: string) => {
      if (!entityMap.has(name)) {
        entityMap.set(name, { id: makeId("erd"), rows: [] });
      }
      return entityMap.get(name)!;
    };
    for (let i = 1; i < lines.length; i++) {
      const l = lines[i].trim();
      if (l === "}") {
        currentEntity = null;
        continue;
      }
      const openBlock = /^([A-Za-z0-9_-]+)\s*\{$/.exec(l);
      if (openBlock) {
        currentEntity = openBlock[1];
        ensureEntity(currentEntity);
        continue;
      }
      if (currentEntity) {
        entityMap.get(currentEntity)!.rows.push(l);
        continue;
      }
      const rel = /^([A-Za-z0-9_-]+)\s+([|o}{]{1,2}(?:--|\.\.)[|o}{]{1,2})\s+([A-Za-z0-9_-]+)(?:\s*:\s*(.+))?$/.exec(l);
      if (rel) {
        const a = ensureEntity(rel[1]);
        const b = ensureEntity(rel[3]);
        const sym = rel[2];
        const label = (rel[4] || "").replace(/^["']|["']$/g, "").trim();
        edges.push({
          id: makeId("medge"),
          fromNode: a.id,
          toNode: b.id,
          label: label || undefined,
          pwPathStyle: "orthogonal",
          pwRounded: true,
          pwLineStyle: sym.includes("..") ? "dashed" : "solid",
          pwFromArrow: sym.startsWith("||") ? "erd_only_one" : sym.startsWith("|o") ? "erd_zero_one" : "erd_one",
          pwToArrow: sym.includes("{") ? (sym.includes("o{") ? "erd_zero_many" : "erd_one_many") : "erd_one",
        });
      }
    }
    const nodes: JsonCanvasNode[] = Array.from(entityMap.entries()).map(([name, info], idx) => ({
      id: info.id,
      type: "text",
      x: origin.x + (idx % 3) * 290,
      y: origin.y + Math.floor(idx / 3) * 220,
      width: 230,
      height: Math.max(110, 56 + info.rows.length * 22),
      text: name,
      pwShape: "erd_table",
      pwTableRows: info.rows.length > 0 ? info.rows : ["PK  id"],
      pwStyle: defaultStyleForShape("erd_table"),
    }));
    const laid = layoutHierarchicalTree({ nodes, edges }, "LR");
    return { data: { nodes: laid.nodes, edges: laid.edges }, diagramKind: "er", warnings };
  }

  // 3. Class Diagram
  if (/^classDiagram\b/i.test(header)) {
    const classMap = new Map<string, { id: string; rows: string[] }>();
    const edges: JsonCanvasEdge[] = [];
    let currentClass: string | null = null;
    const ensureClass = (name: string) => {
      if (!classMap.has(name)) {
        classMap.set(name, { id: makeId("cls"), rows: [] });
      }
      return classMap.get(name)!;
    };
    for (let i = 1; i < lines.length; i++) {
      const l = lines[i].trim();
      if (l === "}") {
        currentClass = null;
        continue;
      }
      const open = /^class\s+([A-Za-z0-9_-]+)\s*\{$/.exec(l);
      if (open) {
        currentClass = open[1];
        ensureClass(currentClass);
        continue;
      }
      if (currentClass) {
        classMap.get(currentClass)!.rows.push(l);
        continue;
      }
      const member = /^([A-Za-z0-9_-]+)\s*:\s*(.+)$/.exec(l);
      if (member && !l.includes("--") && !l.includes("..")) {
        ensureClass(member[1]).rows.push(member[2].trim());
        continue;
      }
      const rel = /^([A-Za-z0-9_-]+)\s*(<\|--|--\|>|<\|\.\.|\.\.\|>|\*--|o--|-->|\.\.>|--)\s*([A-Za-z0-9_-]+)(?:\s*:\s*(.+))?$/.exec(l);
      if (rel) {
        const a = ensureClass(rel[1]);
        const b = ensureClass(rel[3]);
        const op = rel[2];
        const isComp = op.includes("*");
        const isAgg = op.includes("o");
        edges.push({
          id: makeId("medge"),
          fromNode: a.id,
          toNode: b.id,
          label: rel[4]?.trim() || undefined,
          pwPathStyle: "orthogonal",
          pwRounded: true,
          pwLineStyle: op.includes("..") ? "dashed" : "solid",
          pwFromArrow: op.startsWith("<|") ? "uml_inheritance" : isComp ? "uml_composition" : isAgg ? "uml_aggregation" : "none",
          pwToArrow: op.endsWith("|>") ? "uml_inheritance" : op.endsWith(">") ? "open" : "none",
        });
      }
    }
    const nodes: JsonCanvasNode[] = Array.from(classMap.entries()).map(([name, info], idx) => ({
      id: info.id,
      type: "text",
      x: origin.x + (idx % 3) * 290,
      y: origin.y + Math.floor(idx / 3) * 220,
      width: 230,
      height: Math.max(115, 56 + info.rows.length * 22),
      text: name,
      pwShape: "uml_class",
      pwTableRows: info.rows,
      pwStyle: defaultStyleForShape("uml_class"),
    }));
    const laid = layoutHierarchicalTree({ nodes, edges }, "TB");
    return { data: { nodes: laid.nodes, edges: laid.edges }, diagramKind: "class", warnings };
  }

  // 4. Flowchart / Graph / StateDiagram (default)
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

  const rawNodes = Array.from(keyToNode.values());
  const laid = layoutHierarchicalTree({ nodes: rawNodes, edges }, direction);
  // Fit each subgraph group around its laid-out member nodes
  const sizedGroups = groupNodes.map((grp) => {
    const members = laid.nodes.filter((n) => n.pwParentId === grp.id);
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
  return {
    data: { nodes: [...sizedGroups, ...laid.nodes], edges: laid.edges },
    diagramKind: "flowchart",
    warnings,
  };
}
