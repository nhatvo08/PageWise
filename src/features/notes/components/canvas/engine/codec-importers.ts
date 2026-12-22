import type { JsonCanvasData, JsonCanvasEdge, JsonCanvasNode } from "@/contracts";
import { layoutHierarchicalTree } from "../canvas-layout";

/**
 * Parse SQL DDL (`CREATE TABLE ...`) statements into ERD Table nodes
 * with Crow's Foot foreign-key edges (`pwFromArrow` / `pwToArrow`).
 */
export function importSqlDdlToCanvas(
  sql: string,
  origin: { x: number; y: number } = { x: 80, y: 80 },
  makeId: (prefix: string) => string = (p) => `${p}_${Math.random().toString(36).slice(2, 9)}`
): Pick<JsonCanvasData, "nodes" | "edges"> {
  const tableRe =
    /CREATE\s+TABLE\s+(?:IF\s+NOT\s+EXISTS\s+)?(?:["`\[]?\w+["`\]]?\.)?["`\[]?([A-Za-z0-9_]+)["`\]]?\s*\(([\s\S]*?)\)\s*;/gi;

  const tables = new Map<
    string,
    { id: string; rows: string[]; fks: Array<{ col: string; refTable: string }> }
  >();

  let m: RegExpExecArray | null;
  while ((m = tableRe.exec(sql)) !== null) {
    const tableName = m[1];
    const body = m[2];
    const rows: string[] = [];
    const fks: Array<{ col: string; refTable: string }> = [];

    // Split top-level comma clauses respecting parentheses
    const parts: string[] = [];
    let cur = "";
    let depth = 0;
    for (const ch of body) {
      if (ch === "(") depth++;
      else if (ch === ")") depth = Math.max(0, depth - 1);
      if (ch === "," && depth === 0) {
        parts.push(cur.trim());
        cur = "";
      } else {
        cur += ch;
      }
    }
    if (cur.trim()) parts.push(cur.trim());

    for (const rawClause of parts) {
      const clause = rawClause.replace(/\s+/g, " ").trim();
      if (!clause || /^--/.test(clause)) continue;

      const fkMatch =
        /FOREIGN\s+KEY\s*\(["`\[]?([A-Za-z0-9_]+)["`\]]?\)\s*REFERENCES\s+["`\[]?([A-Za-z0-9_]+)["`\]]?/i.exec(
          clause
        );
      if (fkMatch) {
        fks.push({ col: fkMatch[1], refTable: fkMatch[2] });
        continue;
      }
      if (/^(PRIMARY\s+KEY|UNIQUE|CHECK|CONSTRAINT|INDEX|KEY)\b/i.test(clause)) {
        continue;
      }
      const colMatch =
        /^["`\[]?([A-Za-z0-9_]+)["`\]]?\s+([A-Za-z0-9_().,]+)/i.exec(clause);
      if (colMatch) {
        const colName = colMatch[1];
        const colType = colMatch[2].toLowerCase();
        const isPk = /PRIMARY\s+KEY/i.test(clause);
        const inlineRef =
          /REFERENCES\s+["`\[]?([A-Za-z0-9_]+)["`\]]?/i.exec(clause);
        if (inlineRef) {
          fks.push({ col: colName, refTable: inlineRef[1] });
        }
        const prefix = isPk ? "PK  " : inlineRef ? "FK  " : "    ";
        rows.push(`${prefix}${colName}: ${colType}`);
      }
    }

    tables.set(tableName.toLowerCase(), {
      id: makeId("erd"),
      rows: rows.length > 0 ? rows : ["PK  id"],
      fks,
    });
    // Preserve display name in a small map via original key
    (tables.get(tableName.toLowerCase()) as { displayName?: string }).displayName =
      tableName;
  }

  const nodes: JsonCanvasNode[] = [];
  const edges: JsonCanvasEdge[] = [];
  let idx = 0;

  for (const [key, info] of tables.entries()) {
    const displayName =
      (info as { displayName?: string }).displayName || key;
    const fkCols = new Set(info.fks.map((f) => f.col.toLowerCase()));
    const labeledRows = info.rows.map((r) => {
      const col = r.trim().split(":")[0].replace(/^(PK|FK)\s+/, "").trim().toLowerCase();
      if (fkCols.has(col) && !r.trim().startsWith("FK") && !r.trim().startsWith("PK")) {
        return `FK  ${r.trim()}`;
      }
      return r;
    });
    nodes.push({
      id: info.id,
      type: "text",
      x: origin.x + (idx % 3) * 300,
      y: origin.y + Math.floor(idx / 3) * 230,
      width: 240,
      height: Math.max(115, 52 + labeledRows.length * 22),
      text: displayName,
      pwShape: "erd_table",
      pwTableRows: labeledRows,
      pwStyle: {
        fill: "var(--bg-elevated)",
        stroke: idx % 2 === 0 ? "var(--accent)" : "var(--success)",
        textColor: "var(--text-primary)",
        strokeWidth: 1.8,
      },
    });
    idx++;
  }

  for (const info of tables.values()) {
    for (const fk of info.fks) {
      const target = tables.get(fk.refTable.toLowerCase());
      if (target) {
        edges.push({
          id: makeId("edge"),
          fromNode: target.id,
          toNode: info.id,
          label: "1 : N",
          pwFromArrow: "erd_only_one",
          pwToArrow: "erd_zero_many",
          pwPathStyle: "orthogonal",
          pwRounded: true,
        });
      }
    }
  }

  if (nodes.length === 0) return { nodes: [], edges: [] };
  const laid = layoutHierarchicalTree({ nodes, edges }, "LR");
  return { nodes: laid.nodes, edges: laid.edges };
}

/**
 * Parse CSV rows (`id,label,parent,shape,color`) into an auto-laid-out Canvas hierarchy.
 */
export function importCsvToCanvas(
  csv: string,
  origin: { x: number; y: number } = { x: 80, y: 80 },
  makeId: (prefix: string) => string = (p) => `${p}_${Math.random().toString(36).slice(2, 9)}`
): Pick<JsonCanvasData, "nodes" | "edges"> {
  const lines = csv
    .split(/\r?\n/)
    .map((l) => l.trim())
    .filter(Boolean);
  if (lines.length < 2) return { nodes: [], edges: [] };

  const headers = lines[0].split(",").map((h) => h.trim().toLowerCase());
  const colIdx = (names: string[]) =>
    headers.findIndex((h) => names.includes(h));

  const iId = colIdx(["id", "key", "code"]);
  const iLabel = colIdx(["label", "name", "title"]);
  const iParent = colIdx(["parent", "parentid", "parent_id", "from", "manager"]);

  const keyToId = new Map<string, string>();
  const nodes: JsonCanvasNode[] = [];
  const edges: JsonCanvasEdge[] = [];
  const pendingLinks: Array<{ parent: string; child: string }> = [];

  for (let i = 1; i < lines.length; i++) {
    const cols = lines[i].split(",").map((c) => c.trim().replace(/^"|"$/g, ""));
    const rawKey = (iId >= 0 ? cols[iId] : `row_${i}`) || `row_${i}`;
    const label = (iLabel >= 0 ? cols[iLabel] : rawKey) || rawKey;
    const parentKey = iParent >= 0 ? cols[iParent] : "";
    const id = makeId("csv");
    keyToId.set(rawKey, id);
    nodes.push({
      id,
      type: "text",
      x: origin.x,
      y: origin.y,
      width: 190,
      height: 76,
      text: label,
      pwShape: "rounded",
      pwStyle: {
        fill: "var(--accent-soft)",
        stroke: "var(--accent)",
        textColor: "var(--text-primary)",
        strokeWidth: 1.8,
        textAlign: "center",
      },
    });
    if (parentKey) pendingLinks.push({ parent: parentKey, child: id });
  }

  for (const link of pendingLinks) {
    const pid = keyToId.get(link.parent);
    if (pid) {
      edges.push({
        id: makeId("edge"),
        fromNode: pid,
        toNode: link.child,
        toEnd: "arrow",
        pwPathStyle: "orthogonal",
        pwRounded: true,
      });
    }
  }

  const laid = layoutHierarchicalTree({ nodes, edges }, "TB");
  return { nodes: laid.nodes, edges: laid.edges };
}

/**
 * Parse PlantUML basic sequence (`A -> B: msg`) or flowchart (`A --> B`) into Canvas nodes & edges.
 */
export function importPlantUmlToCanvas(
  source: string,
  origin: { x: number; y: number } = { x: 80, y: 80 },
  makeId: (prefix: string) => string = (p) => `${p}_${Math.random().toString(36).slice(2, 9)}`
): Pick<JsonCanvasData, "nodes" | "edges"> {
  const lines = source
    .replace(/@startuml|@enduml/gi, "")
    .split(/\r?\n/)
    .map((l) => l.trim())
    .filter((l) => l && !l.startsWith("'"));

  const isSequence = lines.some((l) =>
    /^(participant|actor|boundary|control|entity|database)\b/i.test(l) ||
    /^[A-Za-z0-9_]+\s*-{1,2}>>?\s*[A-Za-z0-9_]+/.test(l)
  );

  const actorMap = new Map<string, string>();
  const nodes: JsonCanvasNode[] = [];
  const edges: JsonCanvasEdge[] = [];

  const ensureNode = (name: string, shape: JsonCanvasNode["pwShape"] = "rounded") => {
    if (!actorMap.has(name)) {
      const id = makeId("puml");
      actorMap.set(name, id);
      nodes.push({
        id,
        type: "text",
        x: origin.x + (nodes.length * (isSequence ? 220 : 0)),
        y: origin.y,
        width: isSequence ? 150 : 190,
        height: isSequence ? 240 : 84,
        text: name,
        pwShape: isSequence ? "uml_lifeline" : shape,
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

  for (const line of lines) {
    const decl = /^(participant|actor|database)\s+"?([^"]+)"?(?:\s+as\s+([A-Za-z0-9_]+))?/i.exec(line);
    if (decl) {
      ensureNode(decl[3] || decl[2], decl[1].toLowerCase() === "database" ? "cylinder" : "rounded");
      continue;
    }
    const rel = /^([A-Za-z0-9_]+)\s*(-{1,2}>+|\.{1,2}>+|<-{1,2})\s*([A-Za-z0-9_]+)(?:\s*:\s*(.+))?$/.exec(line);
    if (rel) {
      const a = ensureNode(rel[1]);
      const b = ensureNode(rel[3]);
      edges.push({
        id: makeId("edge"),
        fromNode: a,
        toNode: b,
        label: rel[4]?.trim() || undefined,
        toEnd: "arrow",
        pwLineStyle: rel[2].includes(".") ? "dashed" : "solid",
        pwPathStyle: isSequence ? "straight" : "orthogonal",
        pwRounded: !isSequence,
      });
    }
  }

  if (nodes.length === 0) return { nodes: [], edges: [] };
  if (isSequence) {
    return { nodes, edges };
  }
  const laid = layoutHierarchicalTree({ nodes, edges }, "TB");
  return { nodes: laid.nodes, edges: laid.edges };
}
