import type { CanvasShapeType, JsonCanvasData } from "@/contracts";
import { getLayerLookup, isNodeEffectivelyVisible } from "./canvas-layers";

function escapeMermaidLabel(text: string): string {
  return text.replace(/"/g, "'").replace(/\r?\n/g, "<br/>").trim().slice(0, 120);
}

function wrapMermaidShape(id: string, label: string, shape?: CanvasShapeType): string {
  const safe = escapeMermaidLabel(label || id);
  switch (shape) {
    case "diamond":
    case "erd_relationship":
      return `${id}{"${safe}"}`;
    case "terminator":
      return `${id}(["${safe}"])`;
    case "cylinder":
    case "cache":
    case "erd_table":
      return `${id}[("${safe}")]`;
    case "ellipse":
    case "uml_usecase":
      return `${id}(("${safe}"))`;
    case "hexagon":
      return `${id}{{"${safe}"}}`;
    case "parallelogram":
      return `${id}[/"${safe}"/]`;
    case "predefined_process":
      return `${id}[["${safe}"]]`;
    case "rounded":
      return `${id}("${safe}")`;
    default:
      return `${id}["${safe}"]`;
  }
}

/**
 * Export visible Canvas nodes & edges to clean Mermaid flowchart syntax
 * so users can embed or paste it directly into Markdown Notes.
 */
export function exportCanvasToMermaid(
  data: JsonCanvasData,
  direction: "TD" | "LR" = "TD"
): string {
  const { hiddenLayerIds } = getLayerLookup(data);
  const visibleNodes = data.nodes.filter(
    (n) =>
      n.type !== "group" &&
      n.pwKind !== "freehand" &&
      n.pwKind !== "line" &&
      isNodeEffectivelyVisible(n, hiddenLayerIds)
  );
  const idMap = new Map<string, string>();
  visibleNodes.forEach((n, idx) => {
    idMap.set(n.id, `N${idx + 1}`);
  });

  const out: string[] = [`flowchart ${direction}`];
  for (const n of visibleNodes) {
    const mid = idMap.get(n.id)!;
    const rawLabel = n.text || n.label || n.file || n.url || mid;
    out.push(`  ${wrapMermaidShape(mid, rawLabel, n.pwShape)}`);
  }

  for (const e of data.edges) {
    const a = idMap.get(e.fromNode);
    const b = idMap.get(e.toNode);
    if (!a || !b) continue;
    const arrow =
      e.pwLineStyle === "dashed" || e.pwLineStyle === "dotted"
        ? e.toEnd === "none"
          ? "-.-"
          : "-.->"
        : e.toEnd === "none"
          ? "---"
          : "-->";
    if (e.label && e.label.trim()) {
      out.push(`  ${a} ${arrow}|"${escapeMermaidLabel(e.label)}"| ${b}`);
    } else {
      out.push(`  ${a} ${arrow} ${b}`);
    }
  }
  return out.join("\n");
}
