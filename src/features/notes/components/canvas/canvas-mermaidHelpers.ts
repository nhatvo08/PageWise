import type {
  CanvasShapeType,
  JsonCanvasData,
  JsonCanvasEdge,
  JsonCanvasNode,
} from "@/contracts";
import { layoutHierarchicalTree } from "./canvas-layout";

type MakeIdFn = (prefix: string) => string;
type OriginPoint = { x: number; y: number };
type CanvasGraph = Pick<JsonCanvasData, "nodes" | "edges">;

export function defaultStyleForShape(shape: CanvasShapeType): JsonCanvasNode["pwStyle"] {
  const darkInk = "#0f172a";
  if (shape === "terminator") {
    return { fill: "#dcfce7", stroke: "#16a34a", textColor: darkInk, strokeWidth: 2, textAlign: "center" };
  }
  if (shape === "diamond") {
    return { fill: "#fef3c7", stroke: "#d97706", textColor: darkInk, strokeWidth: 2, textAlign: "center" };
  }
  if (shape === "cylinder" || shape === "erd_table") {
    return { fill: "#e0f2fe", stroke: "#0284c7", textColor: darkInk, strokeWidth: 2, textAlign: "center" };
  }
  if (shape === "uml_class") {
    return { fill: "#f3e8ff", stroke: "#7c3aed", textColor: darkInk, strokeWidth: 1.8 };
  }
  return { fill: "#dbeafe", stroke: "#2563eb", textColor: darkInk, strokeWidth: 1.8, textAlign: "center" };
}

export function parseSequenceMermaid(
  lines: string[],
  origin: OriginPoint,
  makeId: MakeIdFn
): CanvasGraph {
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
  return { nodes, edges };
}

export function parseMindmapMermaid(
  lines: string[],
  origin: OriginPoint,
  makeId: MakeIdFn
): CanvasGraph {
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
  return { nodes: laid.nodes, edges: laid.edges };
}

export function parseErMermaid(
  lines: string[],
  origin: OriginPoint,
  makeId: MakeIdFn
): CanvasGraph {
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
  return { nodes: laid.nodes, edges: laid.edges };
}

export function parseClassMermaid(
  lines: string[],
  origin: OriginPoint,
  makeId: MakeIdFn
): CanvasGraph {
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
  return { nodes: laid.nodes, edges: laid.edges };
}
