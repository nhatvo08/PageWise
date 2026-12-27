import type { SpreadsheetCellValue, SpreadsheetSheetData } from "./structured-types";
import { evaluateExtendedFunction, EXCEL_FUNCTIONS, type ExcelFunctionMeta } from "./formula-functions";
export { EXCEL_FUNCTIONS, type ExcelFunctionMeta };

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

type Rows = SpreadsheetCellValue[][];
type Value = SpreadsheetCellValue;
type Rect = { rows: number; cols: number; get: (r: number, c: number) => Value };
type Expr = () => Value | Rect;
const fail = (error = "#ERR!"): never => { throw new Error(error); };
const isRect = (v: Value | Rect): v is Rect => v !== null && typeof v === "object";
function scalar(v: Value | Rect) {
  return isRect(v) ? fail("#VALUE!") : v;
}
function numeric(v: Value) {
  const n = Number(v);
  return Number.isFinite(n) ? n : fail("#VALUE!");
}
const str = (v: Value) => typeof v === "boolean" ? String(v).toUpperCase() : String(v ?? "");
function compare(a: Value, b: Value) {
  if (Number.isFinite(Number(a)) && Number.isFinite(Number(b))) return Number(a)-Number(b);
  return str(a).toLowerCase().localeCompare(str(b).toLowerCase());
}
function test(op: string, diff: number) {
  switch (op) {
    case "=": return diff === 0;
    case "<>": return diff !== 0;
    case "<": return diff < 0;
    case ">": return diff > 0;
    case "<=": return diff <= 0;
    case ">=": return diff >= 0;
    default: return fail();
  }
}
function binary(op: string, a: Value, b: Value): Value {
  if (op === "&") return str(a)+str(b);
  if (/^[<>=]/.test(op)) return test(op,compare(a,b));
  const x = numeric(a), y = numeric(b);
  if (op === "/" && y === 0) fail("#DIV/0!");
  const result = op==="+" ? x+y : op==="-" ? x-y : op==="*" ? x*y : op==="/" ? x/y : x**y;
  return Number.isFinite(result) ? result : fail("#NUM!");
}

const argAt = (args: Expr[], i: number) => (args[i] ? scalar(args[i]()) : fail());
const rangeAt = (args: Expr[], i: number) => {
  const v = args[i]?.();
  return isRect(v) ? v : fail("#VALUE!");
};

function evalVlookup(args: Expr[]): Value {
  const key = argAt(args, 0), table = rangeAt(args, 1), col = numeric(argAt(args, 2)) - 1;
  if (!Number.isInteger(col) || col < 0 || col >= table.cols) fail("#REF!");
  const approximate = args.length < 4 || !!argAt(args, 3);
  let match = -1;
  for (let r = 0; r < table.rows; r++) {
    const diff = compare(table.get(r, 0), key);
    if (diff === 0) return table.get(r, col) ?? 0;
    if (approximate && diff < 0) match = r;
  }
  return match < 0 ? fail("#N/A") : table.get(match, col) ?? 0;
}

function evalConditionalRangeFn(fn: string, args: Expr[]): Value {
  const cells = rangeAt(args, 0);
  const [, op, target] = /^(<>|>=|<=|=|<|>)?([\s\S]*)$/.exec(str(argAt(args, 1)))!;
  const values = fn === "COUNTIF" || !args[2] ? cells : rangeAt(args, 2);
  if (cells.rows !== values.rows || cells.cols !== values.cols) fail("#VALUE!");
  let total = 0, count = 0;
  for (let r = 0; r < cells.rows; r++) {
    for (let c = 0; c < cells.cols; c++) {
      const v = cells.get(r, c);
      if (!test(op || "=", target === "" ? str(v).length : compare(v, target))) continue;
      if (fn === "COUNTIF") { count++; continue; }
      const n = values.get(r, c);
      if (str(n).trim() && Number.isFinite(Number(n))) { total += Number(n); count++; }
    }
  }
  return fn === "COUNTIF" ? count : fn === "SUMIF" ? total : count ? total / count : fail("#DIV/0!");
}

const CORE_FN_HANDLERS: Record<string, (args: Expr[]) => Value> = {
  IF: args => (argAt(args, 0) ? argAt(args, 1) : args.length > 2 ? argAt(args, 2) : false),
  IFERROR: args => { try { return argAt(args, 0); } catch { return argAt(args, 1); } },
  NOT: args => !argAt(args, 0),
  LEN: args => str(argAt(args, 0)).length,
  TRIM: args => str(argAt(args, 0)).trim().replace(/ +/g, " "),
  LOWER: args => str(argAt(args, 0)).toLowerCase(),
  UPPER: args => str(argAt(args, 0)).toUpperCase(),
  ABS: args => Math.abs(numeric(argAt(args, 0))),
  ROUND: args => {
    const n = numeric(argAt(args, 0));
    const factor = 10 ** Math.max(-15, Math.min(15, Math.trunc(numeric(argAt(args, 1)))));
    return Math.sign(n) * Math.round((Math.abs(n) + Number.EPSILON) * factor) / factor;
  },
  VLOOKUP: evalVlookup,
  SUMIF: args => evalConditionalRangeFn("SUMIF", args),
  COUNTIF: args => evalConditionalRangeFn("COUNTIF", args),
  AVERAGEIF: args => evalConditionalRangeFn("AVERAGEIF", args),
};

function evalVariadicAggregate(fn: string, args: Expr[]): Value {
  const nums: number[] = [];
  let text = "", count = 0, and = true, or = false;
  function include(v: Value) {
    if (v === null || v === "") return;
    count++;
    if (fn === "CONCAT" || fn === "CONCATENATE") text += str(v);
    if (text.length > 32767) fail("#VALUE!");
    and &&= !!v;
    or ||= !!v;
    if (Number.isFinite(Number(v))) nums.push(Number(v));
  }
  for (const evaluate of args) {
    const value = evaluate();
    if (!isRect(value)) include(value);
    else for (let r = 0; r < value.rows; r++) for (let c = 0; c < value.cols; c++) include(value.get(r, c));
  }
  switch (fn) {
    case "AND": return and;
    case "OR": return or;
    case "CONCAT": case "CONCATENATE": return text;
    case "COUNTA": return count;
    case "COUNT": return nums.length;
    case "SUM": return nums.reduce((a, b) => a + b, 0);
    case "AVERAGE": case "AVG": return nums.length ? nums.reduce((a, b) => a + b, 0) / nums.length : fail("#DIV/0!");
    case "PRODUCT": return nums.length ? nums.reduce((a, b) => a * b, 1) : 0;
    case "MIN": return nums.length ? nums.reduce((a, b) => Math.min(a, b)) : 0;
    case "MAX": return nums.length ? nums.reduce((a, b) => Math.max(a, b)) : 0;
    case "MEDIAN":
      if (!nums.length) fail("#NUM!");
      nums.sort((a, b) => a - b);
      return (nums[Math.floor(nums.length / 2)] + nums[Math.floor((nums.length - 1) / 2)]) / 2;
    default: return fail("#NAME?");
  }
}

function calculate(fn: string, args: Expr[]): Value {
  const extended = evaluateExtendedFunction(fn, args);
  if (extended !== undefined) return extended;
  const core = CORE_FN_HANDLERS[fn];
  if (core) return core(args);
  return evalVariadicAggregate(fn, args);
}

// Compile to lazy expressions so inactive IF branches never visit cells or raise errors.
const precedence: Record<string,number> = {"=":1,"<>":1,"<":1,">":1,"<=":1,">=":1,"&":2,"+":3,"-":3,"*":4,"/":4,"^":5};
function parse(source: string, lookup: (sheet:string|undefined, a:string, b?:string)=>Value|Rect) {
  if (source.length>8192) fail();
  const tokens = source.match(/"(?:[^"]|"")*"|'(?:[^']|'')*'|#REF!|\d*\.?\d+(?:e[+-]?\d+)?|[\p{L}_$][\p{L}\p{N}_.$]*|>=|<=|<>|\S/giu) ?? [];
  let i=0;
  const accept = (s:string) => tokens[i]===s && ++i;
  function atom(): Expr {
    if (accept("(")) {
      const inner=expression();
      if (!accept(")")) fail();
      return inner;
    }
    if (accept("-")) { const term=atom(); return ()=>-numeric(scalar(term())); }
    if (accept("+")) return atom();
    const token=tokens[i++] ?? fail();
    if (token==="#REF!") return ()=>fail("#REF!");
    if (token.startsWith('"')) return ()=>token.slice(1,-1).replaceAll('""','"');
    if (Number.isFinite(+token)) return ()=>+token;
    const fn=token.toUpperCase();
    if (accept("(")) {
      const args: Expr[]=[];
      if (!accept(")")) {
        do { args.push(expression()); } while (accept(","));
        if (!accept(")")) fail();
      }
      return ()=>calculate(fn,args);
    }
    if ((fn==="TRUE" || fn==="FALSE") && tokens[i]!=="!") return ()=>fn==="TRUE";
    const sheet=accept("!") ? token.startsWith("'") ? token.slice(1,-1).replaceAll("''","'") : token : undefined;
    const a=sheet!==undefined ? tokens[i++] ?? fail() : token;
    const b=accept(":") ? tokens[i++] ?? fail() : undefined;
    return ()=>lookup(sheet,a,b);
  }
  function expression(min=1): Expr {
    let left=atom();
    while (accept("%")) { const operand=left; left=()=>numeric(scalar(operand()))/100; }
    while (precedence[tokens[i]]>=min) {
      const op=tokens[i++], lhs=left, rhs=expression(precedence[op]+1);
      left=()=>binary(op,scalar(lhs()),scalar(rhs()));
    }
    return left;
  }
  const result=expression();
  if (i!==tokens.length) fail();
  return scalar(result());
}

export function spreadsheetReader(rows: Rows, sheets: SpreadsheetSheetData[] = [], active=0) {
  const cache = new Map<string,Value>();
  const visiting = new Set<string>();
  let budget=0;
  function read(index:number, row:number, col:number): Value {
    if (--budget<0 || visiting.size>100) fail("#REF!");
    const raw=(index===active ? rows : sheets[index].rows)[row]?.[col] ?? null;
    if (typeof raw!=="string" || !raw.trimStart().startsWith("=")) return raw;
    const key=[index,row,col].join(":");
    if (cache.has(key)) return cache.get(key)!;
    if (visiting.has(key)) fail("#CYCLE!");
    visiting.add(key);
    try {
      const result=parse(raw.trim().slice(1),(name,a,b)=>{
        const id=name===undefined ? index : sheets.findIndex(s=>s.name.toLowerCase()===name.toLowerCase());
        if (id<0) fail("#REF!");
        const start=parseCellRef(a) ?? fail("#REF!");
        if (!b) return read(id,start.row,start.col);
        const end=parseCellRef(b) ?? fail("#REF!");
        const top=Math.min(start.row,end.row), left=Math.min(start.col,end.col);
        const height=Math.abs(start.row-end.row)+1, width=Math.abs(start.col-end.col)+1;
        if (height*width>1_000_000) fail("#REF!");
        return {rows:height,cols:width,get:(r,c)=>read(id,top+r,left+c)};
      });
      if (typeof result==="number" && !Number.isFinite(result)) fail("#NUM!");
      if (typeof result==="string" && result.length>32767) fail("#VALUE!");
      cache.set(key,result ?? 0);
      return result ?? 0;
    } finally { visiting.delete(key); }
  }
  return (row:number,col:number) => {
    budget=2_100_000;
    try {
      const v=read(active,row,col);
      return typeof v==="number" ? String(Number(v.toPrecision(15))) : str(v);
    } catch (err) {
      return err instanceof Error && err.message.startsWith("#") ? err.message : "#ERR!";
    }
  };
}

export function evaluateSpreadsheetCell(rows: Rows, row:number, col:number): string {
  return spreadsheetReader(rows)(row,col);
}
