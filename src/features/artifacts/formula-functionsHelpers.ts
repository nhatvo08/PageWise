import type { SpreadsheetCellValue } from "./structured-types";

export type FormulaValue = SpreadsheetCellValue;
export type FormulaRect = { rows: number; cols: number; get: (r: number, c: number) => FormulaValue };
export type FormulaExpr = () => FormulaValue | FormulaRect;
type ExtendedFnHandler = (args: FormulaExpr[], fn: string) => FormulaValue;

const fail = (error = "#ERR!"): never => {
  throw new Error(error);
};
const isRect = (v: FormulaValue | FormulaRect): v is FormulaRect => v !== null && typeof v === "object";
const scalar = (v: FormulaValue | FormulaRect) => (isRect(v) ? fail("#VALUE!") : v);
const numeric = (v: FormulaValue) => {
  const n = Number(v);
  return Number.isFinite(n) ? n : fail("#VALUE!");
};
const str = (v: FormulaValue) => (typeof v === "boolean" ? String(v).toUpperCase() : String(v ?? ""));
const arg = (args: FormulaExpr[], i: number) => (args[i] ? scalar(args[i]()) : fail());
const opt = (args: FormulaExpr[], i: number) => (args[i] ? scalar(args[i]()) : undefined);
const range = (args: FormulaExpr[], i: number) => {
  const v = args[i]?.();
  return isRect(v) ? v : fail("#VALUE!");
};

function compare(a: FormulaValue, b: FormulaValue) {
  if (Number.isFinite(Number(a)) && Number.isFinite(Number(b)) && str(a).trim() !== "" && str(b).trim() !== "") {
    return Number(a) - Number(b);
  }
  return str(a).toLowerCase().localeCompare(str(b).toLowerCase());
}

const OP_TESTS: Record<string, (diff: number) => boolean> = {
  "=": diff => diff === 0,
  "<>": diff => diff !== 0,
  "<": diff => diff < 0,
  ">": diff => diff > 0,
  "<=": diff => diff <= 0,
  ">=": diff => diff >= 0,
};

function matchesCriteria(value: FormulaValue, criteria: FormulaValue): boolean {
  const critStr = str(criteria);
  const [, op, target] = /^(<>|>=|<=|=|<|>)?([\s\S]*)$/.exec(critStr)!;
  const tester = OP_TESTS[op || "="] ?? (() => fail());
  return tester(target === "" ? str(value).length : compare(value, target));
}

function flattenRect(rect: FormulaRect): FormulaValue[] {
  const out: FormulaValue[] = [];
  for (let r = 0; r < rect.rows; r++) {
    for (let c = 0; c < rect.cols; c++) out.push(rect.get(r, c));
  }
  return out;
}

function collectNumbers(args: FormulaExpr[]): number[] {
  const nums: number[] = [];
  for (const evaluate of args) {
    const v = evaluate();
    const list = isRect(v) ? flattenRect(v) : [v];
    for (const item of list) {
      if (item === null || item === "" || typeof item === "boolean") continue;
      const n = Number(item);
      if (Number.isFinite(n)) nums.push(n);
    }
  }
  return nums;
}

function serialToUtcDate(serial: number): Date {
  return new Date(Date.UTC(1899, 11, 30) + Math.trunc(serial) * 86400000);
}

function utcDateToSerial(y: number, m: number, d: number): number {
  return Math.round((Date.UTC(y, m - 1, d) - Date.UTC(1899, 11, 30)) / 86400000);
}

function evalRoundDir(args: FormulaExpr[], fn: string): number {
  const n = numeric(arg(args, 0));
  const factor = 10 ** Math.max(-15, Math.min(15, Math.trunc(numeric(arg(args, 1)))));
  const scaled = Math.abs(n) * factor;
  return (Math.sign(n) * (fn === "ROUNDUP" ? Math.ceil(scaled - 1e-12) : Math.floor(scaled + 1e-12))) / factor;
}

function evalStepRound(args: FormulaExpr[], fn: string): number {
  const n = numeric(arg(args, 0));
  const sig = numeric(arg(args, 1));
  if (sig === 0) return 0;
  return (fn === "CEILING" ? Math.ceil(n / sig) : Math.floor(n / sig)) * sig;
}

function evalMultiIfs(args: FormulaExpr[], fn: string): number {
  const hasTarget = fn !== "COUNTIFS";
  const target = range(args, 0);
  const startIdx = hasTarget ? 1 : 0;
  const pairs: [FormulaRect, FormulaValue][] = [];
  for (let i = startIdx; i + 1 < args.length; i += 2) {
    const cr = range(args, i);
    if (cr.rows !== target.rows || cr.cols !== target.cols) fail("#VALUE!");
    pairs.push([cr, arg(args, i + 1)]);
  }
  let sum = 0;
  let count = 0;
  for (let r = 0; r < target.rows; r++) {
    for (let c = 0; c < target.cols; c++) {
      if (!pairs.every(([cr, crit]) => matchesCriteria(cr.get(r, c), crit))) continue;
      if (fn === "COUNTIFS") {
        count++;
        continue;
      }
      const v = target.get(r, c);
      if (str(v).trim() && Number.isFinite(Number(v))) {
        sum += Number(v);
        count++;
      }
    }
  }
  if (fn === "COUNTIFS") return count;
  if (fn === "SUMIFS") return sum;
  return count ? sum / count : fail("#DIV/0!");
}

function evalSpreadStat(args: FormulaExpr[], fn: string): number {
  const nums = collectNumbers(args);
  if (nums.length < 2) fail("#DIV/0!");
  const mean = nums.reduce((a, b) => a + b, 0) / nums.length;
  const variance = nums.reduce((acc, n) => acc + (n - mean) ** 2, 0) / (nums.length - 1);
  return fn === "VAR" ? variance : Math.sqrt(variance);
}

function evalHlookup(args: FormulaExpr[]): FormulaValue {
  const key = arg(args, 0);
  const table = range(args, 1);
  const rowIdx = numeric(arg(args, 2)) - 1;
  if (!Number.isInteger(rowIdx) || rowIdx < 0 || rowIdx >= table.rows) fail("#REF!");
  const approx = args.length < 4 || !!arg(args, 3);
  let match = -1;
  for (let c = 0; c < table.cols; c++) {
    const diff = compare(table.get(0, c), key);
    if (diff === 0) return table.get(rowIdx, c) ?? 0;
    if (approx && diff < 0) match = c;
  }
  return match < 0 ? fail("#N/A") : (table.get(rowIdx, match) ?? 0);
}

function evalMatch(args: FormulaExpr[]): number {
  const key = arg(args, 0);
  const list = flattenRect(range(args, 1));
  const type = args[2] ? Math.trunc(numeric(arg(args, 2))) : 1;
  if (type === 0) {
    const idx = list.findIndex(v => compare(v, key) === 0);
    return idx < 0 ? fail("#N/A") : idx + 1;
  }
  let best = -1;
  for (let i = 0; i < list.length; i++) {
    const diff = compare(list[i], key);
    if (diff === 0) return i + 1;
    if ((type > 0 && diff < 0) || (type < 0 && diff > 0)) best = i;
  }
  return best < 0 ? fail("#N/A") : best + 1;
}

function evalTextJoin(args: FormulaExpr[]): string {
  const delim = str(arg(args, 0));
  const ignoreEmpty = Boolean(arg(args, 1));
  const parts: string[] = [];
  for (let i = 2; i < args.length; i++) {
    const v = args[i]();
    const list = isRect(v) ? flattenRect(v) : [v];
    for (const item of list) {
      const s = str(item);
      if (ignoreEmpty && s === "") continue;
      parts.push(s);
    }
  }
  return parts.join(delim);
}

export const EXTENDED_FUNCTION_HANDLERS: Record<string, ExtendedFnHandler> = {
  PI: () => Math.PI,
  INT: args => Math.floor(numeric(arg(args, 0))),
  MOD: args => {
    const a = numeric(arg(args, 0));
    const b = numeric(arg(args, 1));
    if (b === 0) fail("#DIV/0!");
    return a - b * Math.floor(a / b);
  },
  POWER: args => Math.pow(numeric(arg(args, 0)), numeric(arg(args, 1))),
  SQRT: args => {
    const n = numeric(arg(args, 0));
    return n < 0 ? fail("#NUM!") : Math.sqrt(n);
  },
  LOG: args => {
    const n = numeric(arg(args, 0));
    const base = args[1] ? numeric(arg(args, 1)) : 10;
    return n <= 0 || base <= 0 || base === 1 ? fail("#NUM!") : Math.log(n) / Math.log(base);
  },
  LN: args => {
    const n = numeric(arg(args, 0));
    return n <= 0 ? fail("#NUM!") : Math.log(n);
  },
  EXP: args => Math.exp(numeric(arg(args, 0))),
  ROUNDUP: evalRoundDir,
  ROUNDDOWN: evalRoundDir,
  CEILING: evalStepRound,
  FLOOR: evalStepRound,
  IFS: args => {
    for (let i = 0; i + 1 < args.length; i += 2) {
      if (arg(args, i)) return arg(args, i + 1);
    }
    return fail("#N/A");
  },
  IFNA: args => {
    try {
      return arg(args, 0);
    } catch (e) {
      if (e instanceof Error && e.message === "#N/A") return arg(args, 1);
      throw e;
    }
  },
  SWITCH: args => {
    const target = arg(args, 0);
    for (let i = 1; i + 1 < args.length; i += 2) {
      if (compare(target, arg(args, i)) === 0) return arg(args, i + 1);
    }
    return args.length % 2 === 0 ? arg(args, args.length - 1) : fail("#N/A");
  },
  XOR: args => {
    let odd = false;
    for (const e of args) if (scalar(e())) odd = !odd;
    return odd;
  },
  ISBLANK: args => {
    const v = arg(args, 0);
    return v === null || v === "";
  },
  ISNUMBER: args => {
    const v = arg(args, 0);
    return typeof v === "number" || (typeof v === "string" && v.trim() !== "" && Number.isFinite(Number(v)));
  },
  ISTEXT: args => typeof arg(args, 0) === "string",
  COUNTBLANK: args => flattenRect(range(args, 0)).filter(v => v === null || v === "").length,
  SUMIFS: evalMultiIfs,
  AVERAGEIFS: evalMultiIfs,
  COUNTIFS: evalMultiIfs,
  STDEV: evalSpreadStat,
  VAR: evalSpreadStat,
  LARGE: (args, fn) => {
    const nums = collectNumbers([args[0]]).sort((a, b) => (fn === "LARGE" ? b - a : a - b));
    const k = Math.trunc(numeric(arg(args, 1)));
    if (k < 1 || k > nums.length) fail("#NUM!");
    return nums[k - 1];
  },
  SMALL: (args, fn) => {
    const nums = collectNumbers([args[0]]).sort((a, b) => (fn === "LARGE" ? b - a : a - b));
    const k = Math.trunc(numeric(arg(args, 1)));
    if (k < 1 || k > nums.length) fail("#NUM!");
    return nums[k - 1];
  },
  RANK: args => {
    const val = numeric(arg(args, 0));
    const nums = collectNumbers([args[1]]);
    const asc = Boolean(opt(args, 2));
    const sorted = [...nums].sort((a, b) => (asc ? a - b : b - a));
    const pos = sorted.indexOf(val);
    return pos < 0 ? fail("#N/A") : pos + 1;
  },
  HLOOKUP: args => evalHlookup(args),
  XLOOKUP: args => {
    const key = arg(args, 0);
    const lookupArr = flattenRect(range(args, 1));
    const returnArr = flattenRect(range(args, 2));
    const idx = lookupArr.findIndex(v => compare(v, key) === 0);
    if (idx >= 0 && idx < returnArr.length) return returnArr[idx] ?? "";
    return args[3] ? arg(args, 3) : fail("#N/A");
  },
  INDEX: args => {
    const arr = range(args, 0);
    const r = Math.trunc(numeric(arg(args, 1))) - 1;
    const c = args[2] ? Math.trunc(numeric(arg(args, 2))) - 1 : 0;
    if (r < 0 || r >= arr.rows || c < 0 || c >= arr.cols) fail("#REF!");
    return arr.get(r, c) ?? "";
  },
  MATCH: args => evalMatch(args),
  CHOOSE: args => {
    const idx = Math.trunc(numeric(arg(args, 0)));
    if (idx < 1 || idx >= args.length) fail("#VALUE!");
    return arg(args, idx);
  },
  ROWS: args => range(args, 0).rows,
  COLUMNS: args => range(args, 0).cols,
  LEFT: args => str(arg(args, 0)).slice(0, Math.max(0, args[1] ? Math.trunc(numeric(arg(args, 1))) : 1)),
  RIGHT: args => {
    const s = str(arg(args, 0));
    const n = Math.max(0, args[1] ? Math.trunc(numeric(arg(args, 1))) : 1);
    return n === 0 ? "" : s.slice(-n);
  },
  MID: args => {
    const s = str(arg(args, 0));
    const start = Math.trunc(numeric(arg(args, 1))) - 1;
    const len = Math.max(0, Math.trunc(numeric(arg(args, 2))));
    if (start < 0) fail("#VALUE!");
    return s.slice(start, start + len);
  },
  PROPER: args =>
    str(arg(args, 0))
      .replace(/\b\p{L}/gu, c => c.toUpperCase())
      .replace(/(?<=\p{L})\p{L}+/gu, s => s.toLowerCase()),
  FIND: (args, fn) => {
    const needle = str(arg(args, 0));
    const hay = str(arg(args, 1));
    const start = args[2] ? Math.trunc(numeric(arg(args, 2))) - 1 : 0;
    const idx = fn === "FIND" ? hay.indexOf(needle, start) : hay.toLowerCase().indexOf(needle.toLowerCase(), start);
    return idx < 0 ? fail("#VALUE!") : idx + 1;
  },
  SEARCH: (args, fn) => {
    const needle = str(arg(args, 0));
    const hay = str(arg(args, 1));
    const start = args[2] ? Math.trunc(numeric(arg(args, 2))) - 1 : 0;
    const idx = fn === "FIND" ? hay.indexOf(needle, start) : hay.toLowerCase().indexOf(needle.toLowerCase(), start);
    return idx < 0 ? fail("#VALUE!") : idx + 1;
  },
  SUBSTITUTE: args => str(arg(args, 0)).split(str(arg(args, 1))).join(str(arg(args, 2))),
  REPT: args => str(arg(args, 0)).repeat(Math.max(0, Math.min(1000, Math.trunc(numeric(arg(args, 1)))))),
  VALUE: args => numeric(arg(args, 0)),
  TEXTJOIN: args => evalTextJoin(args),
  TODAY: () => {
    const now = new Date();
    return utcDateToSerial(now.getUTCFullYear(), now.getUTCMonth() + 1, now.getUTCDate());
  },
  DATE: args => utcDateToSerial(Math.trunc(numeric(arg(args, 0))), Math.trunc(numeric(arg(args, 1))), Math.trunc(numeric(arg(args, 2)))),
  YEAR: args => serialToUtcDate(numeric(arg(args, 0))).getUTCFullYear(),
  MONTH: args => serialToUtcDate(numeric(arg(args, 0))).getUTCMonth() + 1,
  DAY: args => serialToUtcDate(numeric(arg(args, 0))).getUTCDate(),
  DAYS: args => Math.trunc(numeric(arg(args, 0))) - Math.trunc(numeric(arg(args, 1))),
  EOMONTH: args => {
    const d = serialToUtcDate(numeric(arg(args, 0)));
    const months = Math.trunc(numeric(arg(args, 1)));
    const end = new Date(Date.UTC(d.getUTCFullYear(), d.getUTCMonth() + months + 1, 0));
    return utcDateToSerial(end.getUTCFullYear(), end.getUTCMonth() + 1, end.getUTCDate());
  },
  PMT: args => {
    const rate = numeric(arg(args, 0));
    const nper = numeric(arg(args, 1));
    const pv = numeric(arg(args, 2));
    if (nper === 0) fail("#NUM!");
    if (rate === 0) return -pv / nper;
    return -(pv * rate) / (1 - (1 + rate) ** -nper);
  },
  FV: args => {
    const rate = numeric(arg(args, 0));
    const nper = numeric(arg(args, 1));
    const pmt = numeric(arg(args, 2));
    const pv = args[3] ? numeric(arg(args, 3)) : 0;
    if (rate === 0) return -(pv + pmt * nper);
    const factor = (1 + rate) ** nper;
    return -(pv * factor + pmt * ((factor - 1) / rate));
  },
  PV: args => {
    const rate = numeric(arg(args, 0));
    const nper = numeric(arg(args, 1));
    const pmt = numeric(arg(args, 2));
    const fv = args[3] ? numeric(arg(args, 3)) : 0;
    if (rate === 0) return -(fv + pmt * nper);
    const factor = (1 + rate) ** nper;
    return -(fv + pmt * ((factor - 1) / rate)) / factor;
  },
  NPV: args => {
    const rate = numeric(arg(args, 0));
    return collectNumbers(args.slice(1)).reduce((acc, cf, i) => acc + cf / (1 + rate) ** (i + 1), 0);
  },
};
