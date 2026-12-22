const MERMAID_START_RE =
  /^(?:flowchart|graph|mindmap|sequenceDiagram|classDiagram|stateDiagram(?:-v2)?|erDiagram|gantt|pie|journey|gitGraph|timeline|quadrantChart|requirementDiagram|C4Context|C4Container|C4Component|C4Dynamic|C4Deployment|sankey-beta|xychart-beta|block-beta|packet-beta|architecture-beta|kanban|zenuml|radar-beta)(?:\s|$|\(|:)/i;

const MERMAID_INIT_RE = /^%%\{[\s\S]*?\}%%\s*/;

export function isMermaidLanguage(language: string): boolean {
  const norm = language.trim().toLowerCase();
  return norm === "mermaid" || norm === "mmd";
}

export function looksLikeMermaidCode(code: string): boolean {
  const cleaned = code.trim().replace(MERMAID_INIT_RE, "");
  if (!cleaned) return false;
  const lines = cleaned
    .split("\n")
    .map((l) => l.trim())
    .filter((l) => l && !l.startsWith("%%"));
  if (lines.length < 2) return false;
  return MERMAID_START_RE.test(lines[0]);
}

export function isSvgMarkup(code: string): boolean {
  const trimmed = code.trim();
  return /^<svg\b[\s\S]*<\/svg>$/i.test(trimmed);
}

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

export type PlainTextSegment =
  | { kind: "text"; content: string }
  | { kind: "mermaid"; code: string }
  | { kind: "code"; language: string; code: string };

const PLAIN_FENCE_RE = /^([ \t]*)(`{3,}|~{3,})[ \t]*([^\s`~]*)[ \t]*$/;

/**
 * Splits plain text (.txt) into regular text segments and embedded fenced
 * diagram/code blocks (```mermaid, ```mmd, ```svg, or fenced Mermaid/ASCII
 * blocks) so .txt readers can render diagrams just like Markdown/Notes/Chat.
 */
export function splitPlainTextDiagramBlocks(text: string): PlainTextSegment[] {
  if (!text.includes("```") && !text.includes("~~~")) {
    return [{ kind: "text", content: text }];
  }

  const lines = text.split("\n");
  const segments: PlainTextSegment[] = [];
  let textBuf: string[] = [];

  let fenceChar: string | null = null;
  let fenceLen = 0;
  let fenceLang = "";
  let fenceRawLines: string[] = [];
  let fenceCodeLines: string[] = [];

  const flushText = () => {
    if (textBuf.length === 0) return;
    segments.push({ kind: "text", content: textBuf.join("\n") });
    textBuf = [];
  };

  for (const line of lines) {
    if (!fenceChar) {
      const m = PLAIN_FENCE_RE.exec(line);
      if (m) {
        const marker = m[2];
        fenceChar = marker[0];
        fenceLen = marker.length;
        fenceLang = (m[3] || "").toLowerCase();
        fenceRawLines = [line];
        fenceCodeLines = [];
        continue;
      }
      textBuf.push(line);
      continue;
    }

    const closeRe = new RegExp(`^[ \\t]*${fenceChar}{${fenceLen},}[ \\t]*$`);
    if (closeRe.test(line)) {
      const rawCode = fenceCodeLines.join("\n").replace(/\n$/, "");
      const isMmd =
        isMermaidLanguage(fenceLang) ||
        (!fenceLang && looksLikeMermaidCode(rawCode));
      const isSvg = fenceLang === "svg" || (!fenceLang && isSvgMarkup(rawCode));

      if (rawCode.trim() && (isMmd || isSvg || fenceLang)) {
        flushText();
        if (isMmd) {
          segments.push({ kind: "mermaid", code: rawCode });
        } else {
          segments.push({
            kind: "code",
            language: isSvg ? "svg" : fenceLang,
            code: rawCode,
          });
        }
      } else {
        textBuf.push(...fenceRawLines, line);
      }

      fenceChar = null;
      fenceLen = 0;
      fenceLang = "";
      fenceRawLines = [];
      fenceCodeLines = [];
      continue;
    }

    fenceRawLines.push(line);
    fenceCodeLines.push(line);
  }

  if (fenceChar) {
    // Unclosed fence — keep as plain text
    textBuf.push(...fenceRawLines);
  }
  flushText();

  return segments.length > 0 ? segments : [{ kind: "text", content: text }];
}
