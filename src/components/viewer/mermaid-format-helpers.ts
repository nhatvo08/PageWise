export function detectDiagramType(code: string): string {
  const first = code
    .split("\n")
    .map((l) => l.trim())
    .find((l) => l && !l.startsWith("%%"));
  if (!first) return "mermaid";
  return first.split(/[\s(]/)[0] || "mermaid";
}

export function formatDiagramBadge(rawType: string): string {
  const key = rawType.toLowerCase();
  const labels: Record<string, string> = {
    flowchart: "Flowchart",
    graph: "Flowchart",
    mindmap: "Mindmap",
    sequencediagram: "Sequence",
    classdiagram: "Class",
    statediagram: "State",
    "statediagram-v2": "State",
    erdiagram: "ER Diagram",
    gantt: "Gantt",
    pie: "Pie Chart",
    journey: "Journey",
    gitgraph: "Git Graph",
    timeline: "Timeline",
    quadrantchart: "Quadrant",
  };
  return labels[key] || rawType;
}
