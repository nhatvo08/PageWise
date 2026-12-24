export function extractUnitIndexFromLabel(raw: string): {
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

export function cleanNodeLabel(raw: string): string {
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
export function splitMermaidEdges(line: string): string[] {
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
