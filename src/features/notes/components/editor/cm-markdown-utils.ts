import { syntaxTree } from "@codemirror/language";
import type { EditorState, Text } from "@codemirror/state";

/** Lowercase + strip Vietnamese/Unicode diacritics for accent-insensitive filtering. */
export function normalizeSearchText(value: string): string {
  return value
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .replace(/đ/g, "d")
    .replace(/Đ/g, "D")
    .toLowerCase()
    .trim();
}

/** Returns every line number that belongs to a fenced code block (including fences). */
export function getFencedCodeLines(doc: Text): Set<number> {
  const lines = new Set<number>();
  let fenceChar: "`" | "~" | null = null;
  let fenceLen = 0;

  for (let lineNum = 1; lineNum <= doc.lines; lineNum++) {
    const text = doc.line(lineNum).text;

    if (!fenceChar) {
      const openM = /^[ \t]*(`{3,}|~{3,})(.*)$/.exec(text);
      if (openM) {
        const marker = openM[1];
        const ch = marker[0] as "`" | "~";
        if (!(ch === "`" && openM[2].includes("`"))) {
          fenceChar = ch;
          fenceLen = marker.length;
          lines.add(lineNum);
        }
      }
      continue;
    }

    lines.add(lineNum);
    const closeRe = new RegExp(`^[ \\t]*${fenceChar}{${fenceLen},}[ \\t]*$`);
    if (closeRe.test(text)) {
      fenceChar = null;
      fenceLen = 0;
    }
  }

  return lines;
}

/** True when the cursor/trigger position sits inside an unclosed/closed inline code span. */
export function isInsideInlineCodeLine(lineText: string, column: number): boolean {
  let i = 0;
  while (i < column) {
    if (lineText[i] !== "`") {
      i++;
      continue;
    }

    let run = 1;
    while (lineText[i + run] === "`") run++;

    let j = i + run;
    let closeStart = -1;
    while (j < lineText.length) {
      if (lineText[j] !== "`") {
        j++;
        continue;
      }
      let closeRun = 1;
      while (lineText[j + closeRun] === "`") closeRun++;
      if (closeRun === run) {
        closeStart = j;
        break;
      }
      j += closeRun;
    }

    if (closeStart === -1 || closeStart + run > column) return true;
    i = closeStart + run;
  }
  return false;
}

export function isInsideInlineCode(state: EditorState, pos: number): boolean {
  const line = state.doc.lineAt(pos);
  return isInsideInlineCodeLine(line.text, pos - line.from);
}

/**
 * True when `pos` is inside a fenced code block or an inline code span. Also uses the
 * markdown syntax tree as a fallback for partially typed fences.
 */
export function isInsideCode(state: EditorState, pos: number): boolean {
  const line = state.doc.lineAt(pos);
  if (isInsideInlineCodeLine(line.text, pos - line.from)) return true;

  const node = syntaxTree(state).resolveInner(pos, -1);
  for (let cur: typeof node | null = node; cur; cur = cur.parent) {
    if (/code/i.test(cur.type.name)) return true;
  }
  return false;
}

/** True when the target is inside a URL or autocompletion should stay disabled. */
export function isInsideUrl(lineText: string, column: number): boolean {
  const before = lineText.slice(0, column);
  return /https?:\/\/\S*$/i.test(before);
}
