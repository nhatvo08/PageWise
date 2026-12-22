import type { SpreadsheetCellValue } from "./structured-types";

export function colIndexToLetter(index: number): string {
  let n = index + 1;
  let out = "";
  while (n > 0) {
    const rem = (n - 1) % 26;
    out = String.fromCharCode(65 + rem) + out;
    n = Math.floor((n - 1) / 26);
  }
  return out;
}

export function letterToColIndex(letters: string): number {
  let col = 0;
  const upper = letters.toUpperCase();
  for (let i = 0; i < upper.length; i++) {
    col = col * 26 + (upper.charCodeAt(i) - 64);
  }
  return col - 1;
}

export function parseCellRef(ref: string): { row: number; col: number } | null {
  const m = /^\$?([A-Za-z]+)\$?(\d+)$/.exec(ref.trim());
  if (!m) return null;
  const col = letterToColIndex(m[1]);
  const row = Number(m[2]) - 1;
  if (!Number.isSafeInteger(row) || !Number.isSafeInteger(col) || row < 0 || col < 0) return null;
  return { row, col };
}

function getRangeNumbers(
  rows: SpreadsheetCellValue[][],
  rangeExpr: string,
  visited: Set<string>
): number[] {
  const parts = rangeExpr.split(":").map((s) => s.trim());
  if (parts.length === 1) {
    const ref = parseCellRef(parts[0]);
    if (ref) {
      const val = evaluateCellNumber(rows, ref.row, ref.col, visited);
      return Number.isFinite(val) ? [val] : [];
    }
    const num = Number(parts[0]);
    return Number.isFinite(num) ? [num] : [];
  }
  if (parts.length === 2) {
    const start = parseCellRef(parts[0]);
    const end = parseCellRef(parts[1]);
    if (!start || !end) return [];
    const rMin = Math.min(start.row, end.row);
    const rMax = Math.max(start.row, end.row);
    const cMin = Math.min(start.col, end.col);
    const cMax = Math.max(start.col, end.col);
    const nums: number[] = [];
    for (let r = rMin; r <= rMax && r < rows.length; r++) {
      for (let c = cMin; c <= cMax && c < rows[r].length; c++) {
        const raw = rows[r]?.[c];
        if (raw === null || raw === undefined || String(raw).trim() === "") {
          continue;
        }
        const val = evaluateCellNumber(rows, r, c, visited);
        if (Number.isFinite(val)) nums.push(val);
      }
    }
    return nums;
  }
  return [];
}

function splitTopLevelArgs(argStr: string): string[] {
  const args: string[] = [];
  let depth = 0;
  let cur = "";
  for (let i = 0; i < argStr.length; i++) {
    const ch = argStr[i];
    if (ch === "(") depth++;
    else if (ch === ")") depth--;
    else if (ch === "," && depth === 0) {
      args.push(cur.trim());
      cur = "";
      continue;
    }
    cur += ch;
  }
  if (cur.trim()) args.push(cur.trim());
  return args;
}

/** Safe recursive-descent arithmetic evaluator (no eval / Function). */
function evalArithmetic(expr: string): number {
  let pos = 0;
  const s = expr.replace(/\s+/g, "");

  function parseExpression(): number {
    let val = parseTerm();
    while (pos < s.length && (s[pos] === "+" || s[pos] === "-")) {
      const op = s[pos++];
      const rhs = parseTerm();
      val = op === "+" ? val + rhs : val - rhs;
    }
    return val;
  }

  function parseTerm(): number {
    let val = parseFactor();
    while (pos < s.length && (s[pos] === "*" || s[pos] === "/")) {
      const op = s[pos++];
      const rhs = parseFactor();
      if (op === "/") {
        if (rhs === 0) throw new Error("#DIV/0!");
        val = val / rhs;
      } else {
        val = val * rhs;
      }
    }
    return val;
  }

  function parseFactor(): number {
    if (s[pos] === "+") {
      pos++;
      return parseFactor();
    }
    if (s[pos] === "-") {
      pos++;
      return -parseFactor();
    }
    if (s[pos] === "(") {
      pos++;
      const val = parseExpression();
      if (s[pos++] !== ")") throw new Error("#ERR!");
      return val;
    }
    const start = pos;
    while (pos < s.length && /[0-9.]/.test(s[pos])) pos++;
    if (pos === start) throw new Error("#ERR!");
    const num = Number(s.slice(start, pos));
    if (!Number.isFinite(num)) throw new Error("#ERR!");
    return num;
  }

  const result = parseExpression();
  if (pos < s.length) throw new Error("#ERR!");
  return result;
}

function evaluateCellNumber(
  rows: SpreadsheetCellValue[][],
  row: number,
  col: number,
  visited: Set<string>
): number {
  const key = `${row}:${col}`;
  if (visited.size > 100) throw new Error("#REF!");
  if (visited.has(key)) throw new Error("#CYCLE!");
  const raw = rows[row]?.[col];
  if (typeof raw === "number") return raw;
  if (typeof raw === "boolean") return raw ? 1 : 0;
  if (raw === null || raw === undefined) return 0;
  const str = String(raw).trim();
  if (!str) return 0;
  if (!str.startsWith("=")) {
    const cleaned = str.replace(/,/g, "");
    const n = Number(cleaned);
    return Number.isFinite(n) ? n : Number.NaN;
  }
  const nextVisited = new Set(visited);
  nextVisited.add(key);
  const res = evaluateFormulaExpression(rows, str.slice(1), nextVisited);
  return typeof res === "number" ? res : Number.NaN;
}

function evaluateFormulaExpression(
  rows: SpreadsheetCellValue[][],
  rawExpr: string,
  visited: Set<string>
): number | string {
  if (rawExpr.includes("#REF!")) throw new Error("#REF!");
  const resolve = (text: string) => text.replace(/\$?[A-Za-z]+\$?\d+\b/g, token => {
    const ref = parseCellRef(token);
    if (!ref) throw new Error("#REF!");
    const val = evaluateCellNumber(rows, ref.row, ref.col, visited);
    return Number.isFinite(val) ? String(val) : "0";
  });
  // 1. Expand function calls from innermost to outermost
  let expr = rawExpr.trim();
  const fnRe = /\b(SUM|AVERAGE|AVG|MIN|MAX|COUNT|MEDIAN|PRODUCT|ABS|ROUND)\s*\(([^()]*)\)/i;
  let guard = 0;
  while (fnRe.test(expr) && guard++ < 25) {
    expr = expr.replace(fnRe, (_match, fnName: string, argStr: string) => {
      const fn = fnName.toUpperCase();
      const args = splitTopLevelArgs(argStr);
      const nums: number[] = [];
      for (const arg of args) {
        if (arg.includes(":")) {
          for (const n of getRangeNumbers(rows, arg, visited)) nums.push(n);
        } else {
          const ref = parseCellRef(arg);
          if (ref) {
            const v = evaluateCellNumber(rows, ref.row, ref.col, visited);
            if (Number.isFinite(v)) nums.push(v);
          } else {
            const v = evalArithmetic(resolve(arg));
            if (Number.isFinite(v)) nums.push(v);
          }
        }
      }
      if (fn === "PRODUCT") return String(nums.length ? nums.reduce((a,b) => a*b,1) : 0);
      if (fn === "MEDIAN") {
        if (!nums.length) throw new Error("#NUM!");
        nums.sort((a,b) => a-b);
        return String((nums[Math.floor(nums.length/2)] + nums[Math.floor((nums.length-1)/2)])/2);
      }
      if (fn === "SUM") return String(nums.reduce((a, b) => a + b, 0));
      if (fn === "AVERAGE" || fn === "AVG") {
        return nums.length > 0
          ? String(nums.reduce((a, b) => a + b, 0) / nums.length)
          : "0";
      }
      if (fn === "MIN") return nums.length > 0 ? String(nums.reduce((a,b) => Math.min(a,b))) : "0";
      if (fn === "MAX") return nums.length > 0 ? String(nums.reduce((a,b) => Math.max(a,b))) : "0";
      if (fn === "COUNT") return String(nums.length);
      if (fn === "ABS") return String(Math.abs(nums[0] ?? 0));
      if (fn === "ROUND") {
        const decimals = Math.max(0, Math.min(8, Math.round(nums[1] ?? 0)));
        const factor = 10 ** decimals;
        return String(Math.round((nums[0] ?? 0) * factor) / factor);
      }
      return "0";
    });
  }

  return evalArithmetic(resolve(expr));
}

export function evaluateSpreadsheetCell(
  rows: SpreadsheetCellValue[][],
  row: number,
  col: number
): string {
  const raw = rows[row]?.[col];
  if (raw === null || raw === undefined) return "";
  const str = String(raw);
  if (!str.trim().startsWith("=")) return str;

  try {
    const visited = new Set<string>([`${row}:${col}`]);
    const val = evaluateFormulaExpression(rows, str.trim().slice(1), visited);
    if (typeof val === "number") {
      if (!Number.isFinite(val)) return "#ERR!";
      return Number.isInteger(val) ? String(val) : Number(val.toFixed(4)).toString();
    }
    return String(val);
  } catch (err) {
    return err instanceof Error && err.message.startsWith("#")
      ? err.message
      : "#ERR!";
  }
}
