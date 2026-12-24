export function combineSignals(
  userSignal: AbortSignal | undefined,
  timeoutMs: number
): AbortSignal | undefined {
  if (!Number.isFinite(timeoutMs) || timeoutMs <= 0) {
    return userSignal;
  }
  const timeoutSignal = AbortSignal.timeout(timeoutMs);
  if (!userSignal) return timeoutSignal;
  if (typeof AbortSignal.any === "function") {
    return AbortSignal.any([userSignal, timeoutSignal]);
  }
  return userSignal;
}

/**
 * Strips `<think>...</think>` reasoning blocks emitted by reasoning models
 * (DeepSeek-R1, Qwen3, Ollama reasoning variants) and strips ONLY an outer
 * markdown code fence without touching fenced code blocks nested inside JSON strings.
 */
export function stripReasoningAndOuterFence(raw: string): string {
  let cleaned = raw
    .replace(/"[^"\\]*(?:\\.[^"\\]*)*"|<(think|thought)>[\s\S]*?<\/\1>/gi,
      (match) => match.startsWith('"') ? match : ""
    )
    .trim();

  // Strip an unclosed trailing <think>/<thought> block outside string literals
  // (happens when a reasoning model hits maxOutputTokens before closing the tag).
  cleaned = cleaned
    .replace(/"[^"\\]*(?:\\.[^"\\]*)*"|<(think|thought)>[\s\S]*$/gi,
      (match) => match.startsWith('"') ? match : ""
    )
    .trim();

  // Strip a single outer ```json ... ``` fence wrapper if the entire payload is fenced
  const outerFence = cleaned.match(/^```(?:json)?\s*\r?\n([\s\S]*?)\r?\n```\s*$/i);
  if (outerFence) {
    cleaned = outerFence[1].trim();
  } else if (/^```(?:json)?\s*[\r\n]?/i.test(cleaned)) {
    // Handle prose before/after a top-level fenced block
    const fencedBlock = cleaned.match(/```(?:json)?\s*\r?\n([\s\S]*?)\r?\n```/i);
    if (fencedBlock) {
      const inner = fencedBlock[1].trim();
      if (inner.startsWith("{") || inner.startsWith("[")) {
        cleaned = inner;
      }
    }
  }

  return cleaned;
}

/**
 * Removes trailing commas before `}` or `]` strictly OUTSIDE JSON string literals.
 */
function stripTrailingCommasOutsideStrings(jsonText: string): string {
  let out = "";
  let inString = false;
  let escaped = false;

  for (let i = 0; i < jsonText.length; i++) {
    const ch = jsonText[i];
    if (inString) {
      out += ch;
      if (escaped) {
        escaped = false;
      } else if (ch === "\\") {
        escaped = true;
      } else if (ch === '"') {
        inString = false;
      }
      continue;
    }

    if (ch === '"') {
      inString = true;
      out += ch;
      continue;
    }

    if (ch === ",") {
      let j = i + 1;
      while (j < jsonText.length && /\s/.test(jsonText[j])) j++;
      if (jsonText[j] === "}" || jsonText[j] === "]") {
        continue;
      }
    }

    out += ch;
  }

  return out;
}

// LaTeX command names whose leading backslash collides with a JSON/JavaScript
// control-letter escape (b, f, n, r, t). This list is intentionally broad for
// common math/text commands; commands starting with any other letter already
// fall into the "invalid JSON escape" branch and are escaped automatically.
const LATEX_COMMANDS = new Set([
  // b
  "bar", "begin", "beta", "bf", "bm", "big", "bigl", "bigr", "Big", "Bigl",
  "Bigr", "bigg", "biggl", "biggr", "Bigg", "Biggl", "Biggr", "binom", "boxed",
  "bullet", "because", "bot", "bmod", "brace", "brack", "breve", "backslash",
  "boldsymbol", "bmatrix", "bigcup", "bigcap", "bigvee", "bigwedge", "bigoplus",
  "bigotimes", "bigodot", "bigsqcup", "blacksquare", "blacktriangle",
  // f
  "frac", "forall", "flat", "frown", "fbox", "fns", "fint", "fcolorbox",
  // n
  "nabla", "natural", "ne", "neq", "newline", "newcommand", "ni", "nleq",
  "ngeq", "nless", "ngtr", "not", "notin", "nu", "norm", "nolimits", "nonumber",
  "notag", "nobreak", "nleftarrow", "nrightarrow", "nparallel", "nmid",
  "nsubseteq", "nsupseteq", "neg", "nsim", "napprox", "ncong", "nequiv",
  "nvdash", "nvDash", "nVdash", "nVDash", "ntriangleleft", "ntriangleright",
  "ntrianglelefteq", "ntrianglerighteq",
  // r
  "rangle", "rceil", "rfloor", "rbrace", "rbrack", "rho", "right", "rightarrow",
  "Rightarrow", "rvert", "rVert", "rm", "root", "rgroup", "rlap", "raisebox",
  "ref", "renewcommand", "rule", "roman", "rightharpoonup", "rightharpoondown",
  "rightleftharpoons", "rightrightarrows", "rightleftarrows", "rightthreetimes",
  // t
  "tau", "text", "textbf", "textit", "textrm", "texttt", "textsf", "textsc",
  "textnormal", "textcolor", "textstyle", "textup", "textsuperscript",
  "textsubscript", "tfrac", "tilde", "times", "to", "top", "triangle",
  "triangleq", "therefore", "tan", "tanh", "theta", "tiny", "tt", "tm",
  "triangleleft", "triangleright", "trianglelefteq", "trianglerighteq",
  "textbackslash", "textasciitilde", "textasciicircum", "textasciigrave",
  "textunderscore", "textbraceleft", "textbraceright", "textdollar",
  "textcopyright", "texttrademark", "textregistered", "textdegree", "textpm",
  "texttimes", "textdiv", "textbar", "textless", "textgreater", "textbullet",
  "textdagger", "textdaggerdbl", "textparagraph", "textsection", "textnumero",
  "textordfeminine", "textordmasculine", "textcelsius", "textmu", "textohm",
  "textlnot", "textlogicaland", "textlogicalor", "textellipsis", "textendash",
  "textemdash", "textquotedblleft", "textquotedblright", "textquoteleft",
  "textquoteright", "texorpdfstring", "ttfamily",
]);

// Short commands starting with n/r/t that frequently collide with genuine
// JSON `\n`/`\r`/`\t` escapes followed by prose/code tokens (e.g. `\ni = 1`,
// `\ne = 2`, `\not`, `\to`, `\top`, `\tan`, `\text`, `\rm`). Only treat these
// as LaTeX escapes when inside a `$...$`/`$$...$$` math span (or when followed
// by `{` for commands like `\text{...}`).
const AMBIGUOUS_NRT_COMMANDS = new Set([
  "ne", "ni", "nu", "not", "norm", "neg", "natural", "newline",
  "rm", "ref", "root", "rule", "right", "roman",
  "to", "tt", "tm", "tan", "tanh", "tau", "text", "top", "tiny", "tilde", "times", "triangle",
]);

function isStandaloneLatexCommand(rest: string, inMath: boolean): boolean {
  // A command name is a run of ASCII letters absorbed by LaTeX (e.g. `frac`,
  // `textbf`, `rightarrow`). Compare the entire run so `\nnew` (newline +
  // prose "new") never matches while `\ne`, `\notin`, `\rightarrow` do.
  const m = /^([A-Za-z]+)/.exec(rest);
  if (!m) return false;
  const name = m[1];
  const first = name[0];
  const isNrt = first === "n" || first === "r" || first === "t";
  const after = rest.slice(name.length);

  if (LATEX_COMMANDS.has(name)) {
    if (isNrt && !inMath && AMBIGUOUS_NRT_COMMANDS.has(name)) {
      // Outside math, only treat e.g. `\text{...}` as LaTeX when immediately
      // followed by `{` (and name length >= 4 so `\to{` or `\ne{` won't collide).
      return name.length >= 4 && after.startsWith("{");
    }
    return true;
  }

  // Unknown commands still behave like commands when they are clearly followed
  // by TeX syntax (braces/math markers), e.g. `\newcommand{...}`.
  // Never apply this broad heuristic to `\n`/`\r`/`\t` outside math spans so
  // code like `\narr[0]` or `\tmap[k]` stays a valid newline/tab escape.
  if (!isNrt && name.length >= 3 && /^[{}\[\]$]/.test(after)) return true;
  if (isNrt && inMath && name.length >= 3 && after.startsWith("{")) return true;
  return false;
}

function hasClosingMathDelimiter(
  jsonText: string,
  fromIdx: number,
  delim: "$" | "$$"
): boolean {
  const limit = Math.min(jsonText.length, fromIdx + 2000);
  for (let j = fromIdx; j < limit; j++) {
    const c = jsonText[j];
    if (c === "\\") {
      j++;
      continue;
    }
    if (c === '"') return false;
    if (delim === "$$") {
      if (c === "$" && jsonText[j + 1] === "$") return true;
    } else if (c === "$") {
      return true;
    }
  }
  return false;
}

/**
 * Repairs unescaped LaTeX backslashes inside JSON string literals (e.g. `\frac`, `\theta`,
 * `\beta`, `\alpha`, `\sigma`, `\sum`, `\int`, `\left`, `\right`, `\sqrt`, `\cdot`)
 * that would otherwise break `JSON.parse` or turn into `\f`/`\t`/`\b` control chars.
 */
function repairUnescapedBackslashesInStrings(jsonText: string): string {
  let out = "";
  let inString = false;
  let mathDelim: null | "$" | "$$" = null;

  for (let i = 0; i < jsonText.length; i++) {
    const ch = jsonText[i];
    if (!inString) {
      if (ch === '"') {
        inString = true;
        mathDelim = null;
      }
      out += ch;
      continue;
    }

    if (ch === '"') {
      inString = false;
      mathDelim = null;
      out += ch;
      continue;
    }

    if (ch === "$") {
      if (jsonText[i + 1] === "$") {
        if (mathDelim === "$$") {
          mathDelim = null;
        } else if (mathDelim === null && hasClosingMathDelimiter(jsonText, i + 2, "$$")) {
          mathDelim = "$$";
        }
        out += "$$";
        i++;
        continue;
      } else {
        if (mathDelim === "$") {
          mathDelim = null;
        } else if (mathDelim === null && hasClosingMathDelimiter(jsonText, i + 1, "$")) {
          mathDelim = "$";
        }
        out += ch;
        continue;
      }
    }

    if (ch === "\\") {
      const next = jsonText[i + 1];
      if (!next) {
        out += "\\\\";
        continue;
      }

      // Already valid double backslash, quote, slash, or unicode escape
      if (next === "\\" || next === '"' || next === "/") {
        out += ch + next;
        i++;
        continue;
      }

      if (next === "u" && /^[0-9a-fA-F]{4}$/.test(jsonText.slice(i + 2, i + 6))) {
        out += jsonText.slice(i, i + 6);
        i += 5;
        continue;
      }

      // LaTeX command starting with f/t/b/n/r (e.g. \frac, \theta, \beta, \nabla,
      // \right, \rightarrow, \notin, \textbf, \ne, \tfrac, \begin): escape the
      // backslash so JSON.parse keeps the literal formula instead of emitting a
      // control character (\f, \t, \b, \n, \r).
      if (isStandaloneLatexCommand(jsonText.slice(i + 1), mathDelim !== null)) {
        out += "\\\\";
        continue;
      }

      // Valid JSON control escapes
      if (next === "n" || next === "r" || next === "t" || next === "b" || next === "f") {
        out += ch + next;
        i++;
        continue;
      }

      // Any other invalid JSON escape (e.g. \alpha, \sigma, \sum, \_, \{, \})
      out += "\\\\";
      continue;
    }

    out += ch;
  }

  return out;
}

function tryParseJsonCandidate(candidate: string): string | null {
  // Proactively rescue unambiguous LaTeX commands (\frac, \theta, \beta, etc.)
  // before JSON.parse so valid JSON escapes (\f, \t, \b) do not silently corrupt formulas.
  const latexProtected = repairUnescapedBackslashesInStrings(candidate);
  try {
    JSON.parse(latexProtected);
    return latexProtected;
  } catch {
    const noTrailing = stripTrailingCommasOutsideStrings(latexProtected);
    try {
      JSON.parse(noTrailing);
      return noTrailing;
    } catch {
      return null;
    }
  }
}

/**
 * Extracts a syntactically valid JSON object or array from raw LLM text,
 * ignoring `<think>` blocks, outer markdown fences, prose preambles, and braces inside JSON strings.
 */
export function extractJsonPayload(
  raw: string,
  expectedType: "object" | "array" = "object"
): string | null {
  const cleaned = stripReasoningAndOuterFence(raw);

  const openChar = expectedType === "array" ? "[" : "{";
  const closeChar = expectedType === "array" ? "]" : "}";

  let startIdx = cleaned.indexOf(openChar);
  while (startIdx !== -1) {
    let depth = 0;
    let inString = false;
    let escaped = false;

    for (let i = startIdx; i < cleaned.length; i++) {
      const ch = cleaned[i];
      if (inString) {
        if (escaped) {
          escaped = false;
        } else if (ch === "\\") {
          escaped = true;
        } else if (ch === '"') {
          inString = false;
        }
        continue;
      }

      if (ch === '"') {
        inString = true;
      } else if (ch === openChar) {
        depth++;
      } else if (ch === closeChar) {
        depth--;
        if (depth === 0) {
          const candidate = cleaned.slice(startIdx, i + 1);
          const valid = tryParseJsonCandidate(candidate);
          if (valid) {
            return valid;
          }
          break;
        }
      }
    }

    startIdx = cleaned.indexOf(openChar, startIdx + 1);
  }

  // Fallback greedy match
  const fallbackMatch =
    expectedType === "array"
      ? cleaned.match(/\[[\s\S]*\]/)
      : cleaned.match(/\{[\s\S]*\}/);
  if (!fallbackMatch) return null;
  return (
    tryParseJsonCandidate(fallbackMatch[0]) ??
    stripTrailingCommasOutsideStrings(fallbackMatch[0])
  );
}

