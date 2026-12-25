import type { SpreadsheetCellValue } from "./structured-types";

export type FormulaValue = SpreadsheetCellValue;
export type FormulaRect = { rows: number; cols: number; get: (r: number, c: number) => FormulaValue };
export type FormulaExpr = () => FormulaValue | FormulaRect;

export interface ExcelFunctionMeta {
  name: string;
  signature: string;
  category: "math" | "stat" | "logic" | "lookup" | "text" | "date" | "finance";
  summary: string;
}

export const EXCEL_FUNCTIONS: ExcelFunctionMeta[] = [
  { name: "SUM", signature: "SUM(number1, [number2], ...)", category: "math", summary: "Adds all numbers in a range" },
  { name: "SUMIF", signature: "SUMIF(range, criteria, [sum_range])", category: "math", summary: "Sums cells matching a single condition" },
  { name: "SUMIFS", signature: "SUMIFS(sum_range, criteria_range1, criteria1, ...)", category: "math", summary: "Sums cells matching multiple conditions" },
  { name: "PRODUCT", signature: "PRODUCT(number1, ...)", category: "math", summary: "Multiplies all numbers" },
  { name: "ROUND", signature: "ROUND(number, num_digits)", category: "math", summary: "Rounds to specified digits" },
  { name: "ROUNDUP", signature: "ROUNDUP(number, num_digits)", category: "math", summary: "Rounds up away from zero" },
  { name: "ROUNDDOWN", signature: "ROUNDDOWN(number, num_digits)", category: "math", summary: "Rounds down toward zero" },
  { name: "ABS", signature: "ABS(number)", category: "math", summary: "Absolute value" },
  { name: "INT", signature: "INT(number)", category: "math", summary: "Rounds down to nearest integer" },
  { name: "MOD", signature: "MOD(number, divisor)", category: "math", summary: "Remainder after division" },
  { name: "POWER", signature: "POWER(number, power)", category: "math", summary: "Raises number to a power" },
  { name: "SQRT", signature: "SQRT(number)", category: "math", summary: "Positive square root" },
  { name: "LOG", signature: "LOG(number, [base])", category: "math", summary: "Logarithm of a number" },
  { name: "LN", signature: "LN(number)", category: "math", summary: "Natural logarithm" },
  { name: "EXP", signature: "EXP(number)", category: "math", summary: "e raised to a power" },
  { name: "PI", signature: "PI()", category: "math", summary: "Value of Pi (3.14159...)" },
  { name: "CEILING", signature: "CEILING(number, significance)", category: "math", summary: "Rounds up to nearest multiple" },
  { name: "FLOOR", signature: "FLOOR(number, significance)", category: "math", summary: "Rounds down to nearest multiple" },
  { name: "AVERAGE", signature: "AVERAGE(number1, ...)", category: "stat", summary: "Arithmetic mean of numbers" },
  { name: "AVERAGEIF", signature: "AVERAGEIF(range, criteria, [avg_range])", category: "stat", summary: "Average matching a condition" },
  { name: "AVERAGEIFS", signature: "AVERAGEIFS(avg_range, criteria_range1, criteria1, ...)", category: "stat", summary: "Average matching multiple conditions" },
  { name: "COUNT", signature: "COUNT(value1, ...)", category: "stat", summary: "Counts numeric cells" },
  { name: "COUNTA", signature: "COUNTA(value1, ...)", category: "stat", summary: "Counts non-empty cells" },
  { name: "COUNTBLANK", signature: "COUNTBLANK(range)", category: "stat", summary: "Counts empty cells in range" },
  { name: "COUNTIF", signature: "COUNTIF(range, criteria)", category: "stat", summary: "Counts cells matching condition" },
  { name: "COUNTIFS", signature: "COUNTIFS(criteria_range1, criteria1, ...)", category: "stat", summary: "Counts cells matching multiple conditions" },
  { name: "MIN", signature: "MIN(number1, ...)", category: "stat", summary: "Smallest number" },
  { name: "MAX", signature: "MAX(number1, ...)", category: "stat", summary: "Largest number" },
  { name: "MEDIAN", signature: "MEDIAN(number1, ...)", category: "stat", summary: "Median value" },
  { name: "STDEV", signature: "STDEV(number1, ...)", category: "stat", summary: "Sample standard deviation" },
  { name: "VAR", signature: "VAR(number1, ...)", category: "stat", summary: "Sample variance" },
  { name: "LARGE", signature: "LARGE(array, k)", category: "stat", summary: "k-th largest value" },
  { name: "SMALL", signature: "SMALL(array, k)", category: "stat", summary: "k-th smallest value" },
  { name: "RANK", signature: "RANK(number, ref, [order])", category: "stat", summary: "Rank of a number in a list" },
  { name: "IF", signature: "IF(logical_test, value_if_true, [value_if_false])", category: "logic", summary: "Conditional branch" },
  { name: "IFS", signature: "IFS(test1, val1, [test2, val2], ...)", category: "logic", summary: "Checks multiple conditions in order" },
  { name: "IFERROR", signature: "IFERROR(value, value_if_error)", category: "logic", summary: "Fallback on any error" },
  { name: "IFNA", signature: "IFNA(value, value_if_na)", category: "logic", summary: "Fallback on #N/A error" },
  { name: "SWITCH", signature: "SWITCH(expr, val1, res1, ..., [default])", category: "logic", summary: "Matches expression against values" },
  { name: "AND", signature: "AND(logical1, ...)", category: "logic", summary: "TRUE if all arguments are TRUE" },
  { name: "OR", signature: "OR(logical1, ...)", category: "logic", summary: "TRUE if any argument is TRUE" },
  { name: "NOT", signature: "NOT(logical)", category: "logic", summary: "Reverses boolean value" },
  { name: "XOR", signature: "XOR(logical1, ...)", category: "logic", summary: "Exclusive OR" },
  { name: "ISBLANK", signature: "ISBLANK(value)", category: "logic", summary: "TRUE if cell is empty" },
  { name: "ISNUMBER", signature: "ISNUMBER(value)", category: "logic", summary: "TRUE if value is numeric" },
  { name: "ISTEXT", signature: "ISTEXT(value)", category: "logic", summary: "TRUE if value is text" },
  { name: "VLOOKUP", signature: "VLOOKUP(lookup, table, col_index, [approx])", category: "lookup", summary: "Vertical lookup in first column" },
  { name: "HLOOKUP", signature: "HLOOKUP(lookup, table, row_index, [approx])", category: "lookup", summary: "Horizontal lookup in first row" },
  { name: "XLOOKUP", signature: "XLOOKUP(lookup, lookup_array, return_array, [if_not_found])", category: "lookup", summary: "Modern flexible lookup" },
  { name: "INDEX", signature: "INDEX(array, row_num, [col_num])", category: "lookup", summary: "Value at row/column intersection" },
  { name: "MATCH", signature: "MATCH(lookup, array, [match_type])", category: "lookup", summary: "1-based position of a value" },
  { name: "CHOOSE", signature: "CHOOSE(index, val1, val2, ...)", category: "lookup", summary: "Picks value by 1-based index" },
  { name: "ROWS", signature: "ROWS(array)", category: "lookup", summary: "Number of rows in range" },
  { name: "COLUMNS", signature: "COLUMNS(array)", category: "lookup", summary: "Number of columns in range" },
  { name: "CONCAT", signature: "CONCAT(text1, ...)", category: "text", summary: "Joins text strings" },
  { name: "TEXTJOIN", signature: "TEXTJOIN(delimiter, ignore_empty, text1, ...)", category: "text", summary: "Joins text with delimiter" },
  { name: "LEFT", signature: "LEFT(text, [num_chars])", category: "text", summary: "Leftmost characters" },
  { name: "RIGHT", signature: "RIGHT(text, [num_chars])", category: "text", summary: "Rightmost characters" },
  { name: "MID", signature: "MID(text, start_num, num_chars)", category: "text", summary: "Substring from middle" },
  { name: "LEN", signature: "LEN(text)", category: "text", summary: "Character length" },
  { name: "TRIM", signature: "TRIM(text)", category: "text", summary: "Removes extra spaces" },
  { name: "LOWER", signature: "LOWER(text)", category: "text", summary: "Converts to lowercase" },
  { name: "UPPER", signature: "UPPER(text)", category: "text", summary: "Converts to uppercase" },
  { name: "PROPER", signature: "PROPER(text)", category: "text", summary: "Capitalizes each word" },
  { name: "FIND", signature: "FIND(find_text, within_text, [start])", category: "text", summary: "Case-sensitive search position" },
  { name: "SEARCH", signature: "SEARCH(find_text, within_text, [start])", category: "text", summary: "Case-insensitive search position" },
  { name: "SUBSTITUTE", signature: "SUBSTITUTE(text, old_text, new_text)", category: "text", summary: "Replaces text occurrences" },
  { name: "REPT", signature: "REPT(text, number_times)", category: "text", summary: "Repeats text N times" },
  { name: "VALUE", signature: "VALUE(text)", category: "text", summary: "Converts text to number" },
  { name: "TODAY", signature: "TODAY()", category: "date", summary: "Current date serial" },
  { name: "DATE", signature: "DATE(year, month, day)", category: "date", summary: "Creates Excel date serial" },
  { name: "YEAR", signature: "YEAR(serial_number)", category: "date", summary: "Year from date serial" },
  { name: "MONTH", signature: "MONTH(serial_number)", category: "date", summary: "Month (1-12) from date serial" },
  { name: "DAY", signature: "DAY(serial_number)", category: "date", summary: "Day (1-31) from date serial" },
  { name: "DAYS", signature: "DAYS(end_date, start_date)", category: "date", summary: "Days between two dates" },
  { name: "EOMONTH", signature: "EOMONTH(start_date, months)", category: "date", summary: "Last day of month offset" },
  { name: "PMT", signature: "PMT(rate, nper, pv)", category: "finance", summary: "Periodic loan payment" },
  { name: "FV", signature: "FV(rate, nper, pmt, [pv])", category: "finance", summary: "Future value of investment" },
  { name: "PV", signature: "PV(rate, nper, pmt, [fv])", category: "finance", summary: "Present value of investment" },
  { name: "NPV", signature: "NPV(rate, value1, ...)", category: "finance", summary: "Net present value" },
];

const fail = (error = "#ERR!"): never => { throw new Error(error); };
const isRect = (v: FormulaValue | FormulaRect): v is FormulaRect => v !== null && typeof v === "object";
const scalar = (v: FormulaValue | FormulaRect) => (isRect(v) ? fail("#VALUE!") : v);
const numeric = (v: FormulaValue) => {
  const n = Number(v);
  return Number.isFinite(n) ? n : fail("#VALUE!");
};
const str = (v: FormulaValue) => (typeof v === "boolean" ? String(v).toUpperCase() : String(v ?? ""));

function compare(a: FormulaValue, b: FormulaValue) {
  if (Number.isFinite(Number(a)) && Number.isFinite(Number(b)) && str(a).trim() !== "" && str(b).trim() !== "") {
    return Number(a) - Number(b);
  }
  return str(a).toLowerCase().localeCompare(str(b).toLowerCase());
}

function testOp(op: string, diff: number) {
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

function matchesCriteria(value: FormulaValue, criteria: FormulaValue): boolean {
  const critStr = str(criteria);
  const [, op, target] = /^(<>|>=|<=|=|<|>)?([\s\S]*)$/.exec(critStr)!;
  return testOp(op || "=", target === "" ? str(value).length : compare(value, target));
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

export function evaluateExtendedFunction(fn: string, args: FormulaExpr[]): FormulaValue | undefined {
  const arg = (i: number) => (args[i] ? scalar(args[i]()) : fail());
  const opt = (i: number) => (args[i] ? scalar(args[i]()) : undefined);
  const range = (i: number) => {
    const v = args[i]?.();
    return isRect(v) ? v : fail("#VALUE!");
  };

  switch (fn) {
    case "PI": return Math.PI;
    case "INT": return Math.floor(numeric(arg(0)));
    case "MOD": {
      const a = numeric(arg(0)), b = numeric(arg(1));
      if (b === 0) fail("#DIV/0!");
      return a - b * Math.floor(a / b);
    }
    case "POWER": return Math.pow(numeric(arg(0)), numeric(arg(1)));
    case "SQRT": {
      const n = numeric(arg(0));
      return n < 0 ? fail("#NUM!") : Math.sqrt(n);
    }
    case "LOG": {
      const n = numeric(arg(0)), base = args[1] ? numeric(arg(1)) : 10;
      return n <= 0 || base <= 0 || base === 1 ? fail("#NUM!") : Math.log(n) / Math.log(base);
    }
    case "LN": {
      const n = numeric(arg(0));
      return n <= 0 ? fail("#NUM!") : Math.log(n);
    }
    case "EXP": return Math.exp(numeric(arg(0)));
    case "ROUNDUP":
    case "ROUNDDOWN": {
      const n = numeric(arg(0));
      const factor = 10 ** Math.max(-15, Math.min(15, Math.trunc(numeric(arg(1)))));
      const scaled = Math.abs(n) * factor;
      return Math.sign(n) * (fn === "ROUNDUP" ? Math.ceil(scaled - 1e-12) : Math.floor(scaled + 1e-12)) / factor;
    }
    case "CEILING":
    case "FLOOR": {
      const n = numeric(arg(0)), sig = numeric(arg(1));
      if (sig === 0) return 0;
      return (fn === "CEILING" ? Math.ceil(n / sig) : Math.floor(n / sig)) * sig;
    }
    case "IFS": {
      for (let i = 0; i + 1 < args.length; i += 2) {
        if (arg(i)) return arg(i + 1);
      }
      return fail("#N/A");
    }
    case "IFNA": {
      try { return arg(0); } catch (e) {
        if (e instanceof Error && e.message === "#N/A") return arg(1);
        throw e;
      }
    }
    case "SWITCH": {
      const target = arg(0);
      for (let i = 1; i + 1 < args.length; i += 2) {
        if (compare(target, arg(i)) === 0) return arg(i + 1);
      }
      return args.length % 2 === 0 ? arg(args.length - 1) : fail("#N/A");
    }
    case "XOR": {
      let odd = false;
      for (const e of args) if (scalar(e())) odd = !odd;
      return odd;
    }
    case "ISBLANK": { const v = arg(0); return v === null || v === ""; }
    case "ISNUMBER": { const v = arg(0); return typeof v === "number" || (typeof v === "string" && v.trim() !== "" && Number.isFinite(Number(v))); }
    case "ISTEXT": return typeof arg(0) === "string";
    case "COUNTBLANK": {
      const r = range(0);
      return flattenRect(r).filter(v => v === null || v === "").length;
    }
    case "SUMIFS":
    case "AVERAGEIFS":
    case "COUNTIFS": {
      const hasTarget = fn !== "COUNTIFS";
      const target = hasTarget ? range(0) : range(0);
      const startIdx = hasTarget ? 1 : 0;
      const pairs: [FormulaRect, FormulaValue][] = [];
      for (let i = startIdx; i + 1 < args.length; i += 2) {
        const cr = range(i);
        if (cr.rows !== target.rows || cr.cols !== target.cols) fail("#VALUE!");
        pairs.push([cr, arg(i + 1)]);
      }
      let sum = 0, count = 0;
      for (let r = 0; r < target.rows; r++) {
        for (let c = 0; c < target.cols; c++) {
          if (!pairs.every(([cr, crit]) => matchesCriteria(cr.get(r, c), crit))) continue;
          if (fn === "COUNTIFS") { count++; continue; }
          const v = target.get(r, c);
          if (str(v).trim() && Number.isFinite(Number(v))) { sum += Number(v); count++; }
        }
      }
      return fn === "COUNTIFS" ? count : fn === "SUMIFS" ? sum : count ? sum / count : fail("#DIV/0!");
    }
    case "STDEV":
    case "VAR": {
      const nums = collectNumbers(args);
      if (nums.length < 2) fail("#DIV/0!");
      const mean = nums.reduce((a, b) => a + b, 0) / nums.length;
      const variance = nums.reduce((acc, n) => acc + (n - mean) ** 2, 0) / (nums.length - 1);
      return fn === "VAR" ? variance : Math.sqrt(variance);
    }
    case "LARGE":
    case "SMALL": {
      const nums = collectNumbers([args[0]]).sort((a, b) => (fn === "LARGE" ? b - a : a - b));
      const k = Math.trunc(numeric(arg(1)));
      if (k < 1 || k > nums.length) fail("#NUM!");
      return nums[k - 1];
    }
    case "RANK": {
      const val = numeric(arg(0));
      const nums = collectNumbers([args[1]]);
      const asc = Boolean(opt(2));
      const sorted = [...nums].sort((a, b) => (asc ? a - b : b - a));
      const pos = sorted.indexOf(val);
      return pos < 0 ? fail("#N/A") : pos + 1;
    }
    case "HLOOKUP": {
      const key = arg(0), table = range(1), rowIdx = numeric(arg(2)) - 1;
      if (!Number.isInteger(rowIdx) || rowIdx < 0 || rowIdx >= table.rows) fail("#REF!");
      const approx = args.length < 4 || !!arg(3);
      let match = -1;
      for (let c = 0; c < table.cols; c++) {
        const diff = compare(table.get(0, c), key);
        if (diff === 0) return table.get(rowIdx, c) ?? 0;
        if (approx && diff < 0) match = c;
      }
      return match < 0 ? fail("#N/A") : table.get(rowIdx, match) ?? 0;
    }
    case "XLOOKUP": {
      const key = arg(0);
      const lookupArr = flattenRect(range(1));
      const returnArr = flattenRect(range(2));
      const idx = lookupArr.findIndex(v => compare(v, key) === 0);
      if (idx >= 0 && idx < returnArr.length) return returnArr[idx] ?? "";
      return args[3] ? arg(3) : fail("#N/A");
    }
    case "INDEX": {
      const arr = range(0);
      const r = Math.trunc(numeric(arg(1))) - 1;
      const c = args[2] ? Math.trunc(numeric(arg(2))) - 1 : 0;
      if (r < 0 || r >= arr.rows || c < 0 || c >= arr.cols) fail("#REF!");
      return arr.get(r, c) ?? "";
    }
    case "MATCH": {
      const key = arg(0);
      const list = flattenRect(range(1));
      const type = args[2] ? Math.trunc(numeric(arg(2))) : 1;
      if (type === 0) {
        const idx = list.findIndex(v => compare(v, key) === 0);
        return idx < 0 ? fail("#N/A") : idx + 1;
      }
      let best = -1;
      for (let i = 0; i < list.length; i++) {
        const diff = compare(list[i], key);
        if (diff === 0) return i + 1;
        if (type > 0 && diff < 0) best = i;
        if (type < 0 && diff > 0) best = i;
      }
      return best < 0 ? fail("#N/A") : best + 1;
    }
    case "CHOOSE": {
      const idx = Math.trunc(numeric(arg(0)));
      if (idx < 1 || idx >= args.length) fail("#VALUE!");
      return arg(idx);
    }
    case "ROWS": return range(0).rows;
    case "COLUMNS": return range(0).cols;
    case "LEFT": return str(arg(0)).slice(0, Math.max(0, args[1] ? Math.trunc(numeric(arg(1))) : 1));
    case "RIGHT": {
      const s = str(arg(0)), n = Math.max(0, args[1] ? Math.trunc(numeric(arg(1))) : 1);
      return n === 0 ? "" : s.slice(-n);
    }
    case "MID": {
      const s = str(arg(0)), start = Math.trunc(numeric(arg(1))) - 1, len = Math.max(0, Math.trunc(numeric(arg(2))));
      if (start < 0) fail("#VALUE!");
      return s.slice(start, start + len);
    }
    case "PROPER": return str(arg(0)).replace(/\b\p{L}/gu, c => c.toUpperCase()).replace(/(?<=\p{L})\p{L}+/gu, s => s.toLowerCase());
    case "FIND":
    case "SEARCH": {
      const needle = str(arg(0)), hay = str(arg(1));
      const start = args[2] ? Math.trunc(numeric(arg(2))) - 1 : 0;
      const idx = fn === "FIND"
        ? hay.indexOf(needle, start)
        : hay.toLowerCase().indexOf(needle.toLowerCase(), start);
      return idx < 0 ? fail("#VALUE!") : idx + 1;
    }
    case "SUBSTITUTE": return str(arg(0)).split(str(arg(1))).join(str(arg(2)));
    case "REPT": {
      const times = Math.max(0, Math.min(1000, Math.trunc(numeric(arg(1)))));
      return str(arg(0)).repeat(times);
    }
    case "VALUE": return numeric(arg(0));
    case "TEXTJOIN": {
      const delim = str(arg(0)), ignoreEmpty = Boolean(arg(1));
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
    case "TODAY": {
      const now = new Date();
      return utcDateToSerial(now.getUTCFullYear(), now.getUTCMonth() + 1, now.getUTCDate());
    }
    case "DATE": return utcDateToSerial(Math.trunc(numeric(arg(0))), Math.trunc(numeric(arg(1))), Math.trunc(numeric(arg(2))));
    case "YEAR": return serialToUtcDate(numeric(arg(0))).getUTCFullYear();
    case "MONTH": return serialToUtcDate(numeric(arg(0))).getUTCMonth() + 1;
    case "DAY": return serialToUtcDate(numeric(arg(0))).getUTCDate();
    case "DAYS": return Math.trunc(numeric(arg(0))) - Math.trunc(numeric(arg(1)));
    case "EOMONTH": {
      const d = serialToUtcDate(numeric(arg(0)));
      const months = Math.trunc(numeric(arg(1)));
      const end = new Date(Date.UTC(d.getUTCFullYear(), d.getUTCMonth() + months + 1, 0));
      return utcDateToSerial(end.getUTCFullYear(), end.getUTCMonth() + 1, end.getUTCDate());
    }
    case "PMT": {
      const rate = numeric(arg(0)), nper = numeric(arg(1)), pv = numeric(arg(2));
      if (nper === 0) fail("#NUM!");
      if (rate === 0) return -pv / nper;
      return -(pv * rate) / (1 - (1 + rate) ** -nper);
    }
    case "FV": {
      const rate = numeric(arg(0)), nper = numeric(arg(1)), pmt = numeric(arg(2)), pv = args[3] ? numeric(arg(3)) : 0;
      if (rate === 0) return -(pv + pmt * nper);
      const factor = (1 + rate) ** nper;
      return -(pv * factor + pmt * ((factor - 1) / rate));
    }
    case "PV": {
      const rate = numeric(arg(0)), nper = numeric(arg(1)), pmt = numeric(arg(2)), fv = args[3] ? numeric(arg(3)) : 0;
      if (rate === 0) return -(fv + pmt * nper);
      const factor = (1 + rate) ** nper;
      return -(fv + pmt * ((factor - 1) / rate)) / factor;
    }
    case "NPV": {
      const rate = numeric(arg(0));
      const flows = collectNumbers(args.slice(1));
      return flows.reduce((acc, cf, i) => acc + cf / (1 + rate) ** (i + 1), 0);
    }
    default: return undefined;
  }
}
