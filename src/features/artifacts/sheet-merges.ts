import { colIndexToLetter, parseCellRef } from "./formula";

export interface MergeSpan {
  rowSpan: number;
  colSpan: number;
  key: string;
}

export function buildMergeMaps(merges?: string[]) {
  const masters = new Map<string, MergeSpan>();
  const covered = new Set<string>();
  for (const m of merges ?? []) {
    const [a, b] = m.split(":");
    const p1 = parseCellRef(a ?? "");
    const p2 = parseCellRef(b ?? "");
    if (!p1 || !p2) continue;
    const top = Math.min(p1.row, p2.row);
    const bottom = Math.max(p1.row, p2.row);
    const left = Math.min(p1.col, p2.col);
    const right = Math.max(p1.col, p2.col);
    if (top === bottom && left === right) continue;
    const masterKey = `${top}:${left}`;
    masters.set(masterKey, { rowSpan: bottom - top + 1, colSpan: right - left + 1, key: m });
    for (let r = top; r <= bottom; r++) {
      for (let c = left; c <= right; c++) {
        if (r === top && c === left) continue;
        covered.add(`${r}:${c}`);
      }
    }
  }
  return { masters, covered };
}

export function toggleMergeRange(
  merges: string[] | undefined,
  top: number,
  bottom: number,
  left: number,
  right: number
): string[] {
  const current = merges ?? [];
  const target = `${colIndexToLetter(left)}${top + 1}:${colIndexToLetter(right)}${bottom + 1}`;
  if (current.includes(target)) return current.filter(m => m !== target);
  // Remove any overlapping merges first
  const filtered = current.filter(m => {
    const [a, b] = m.split(":");
    const p1 = parseCellRef(a ?? "");
    const p2 = parseCellRef(b ?? "");
    if (!p1 || !p2) return false;
    const r1 = Math.min(p1.row, p2.row), r2 = Math.max(p1.row, p2.row);
    const c1 = Math.min(p1.col, p2.col), c2 = Math.max(p1.col, p2.col);
    return r2 < top || r1 > bottom || c2 < left || c1 > right;
  });
  if (top === bottom && left === right) return filtered;
  return [...filtered, target];
}
