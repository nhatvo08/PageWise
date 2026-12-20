import { generateText, Output, type LanguageModel } from "ai";
import type { z } from "zod";
import {
  applyModelSystemPrefix,
  buildAiSdkProviderOptions,
  getEffectiveTimeoutMs,
  isReasoningModel,
  supportsNativeStructuredOutput,
  type ProviderType,
  type ResolvedProviderConfig,
} from "./provider-factory";

const DEFAULT_STRUCTURED_TIMEOUT_MS = 90_000;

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

export interface StructuredJsonOptions<T> {
  model: LanguageModel;
  repairModel?: LanguageModel;
  providerType?: ProviderType;
  providerConfig?: ResolvedProviderConfig;
  preferNativeOutput?: boolean;
  system?: string;
  prompt: string;
  schema: z.ZodType<T>;
  expectedType?: "object" | "array";
  temperature?: number;
  maxOutputTokens?: number;
  abortSignal?: AbortSignal;
  timeoutMs?: number;
}

function combineSignals(
  userSignal: AbortSignal | undefined,
  timeoutMs: number
): AbortSignal {
  const timeoutSignal = AbortSignal.timeout(timeoutMs);
  if (!userSignal) return timeoutSignal;
  if (typeof AbortSignal.any === "function") {
    return AbortSignal.any([userSignal, timeoutSignal]);
  }
  return userSignal;
}

/**
 * Generates structured JSON with a Cloud-first + Local-safe strategy:
 * - Attempts native JSON Schema constrained output (`Output.object`) on supported cloud providers when enabled.
 * - Falls back seamlessly to `generateText` + `<think>`/LaTeX-aware JSON extraction + schema-guided self-repair.
 */
function isActiveReasoningConfig(cfg?: ResolvedProviderConfig): boolean {
  if (!cfg) return false;
  if (!isReasoningModel(cfg.model, cfg)) return false;
  if (cfg.options?.reasoningEffort === "none") return false;
  if (cfg.options?.thinkingBudget === 0) return false;
  return true;
}

function computeStructuredMaxOutputTokens(
  requested: number,
  cfg?: ResolvedProviderConfig
): number {
  if (!isActiveReasoningConfig(cfg)) return requested;
  // Reasoning models share maxOutputTokens between thinking traces and final JSON.
  // Reserve headroom so thinking does not starve the structured payload.
  const withHeadroom = Math.min(16_384, Math.max(requested, requested + 8_192));
  if (cfg?.maxTokens && cfg.maxTokens > 0) {
    return Math.min(withHeadroom, cfg.maxTokens);
  }
  return withHeadroom;
}

function buildTaskHintForRepair(system?: string, prompt?: string): string {
  const combined = [system, prompt].filter(Boolean).join("\n");
  if (combined.length <= 2400) return combined;
  // Keep both the task intro and the trailing JSON schema instructions
  // (which often sit at the end of long RAG/course prompts).
  return `${combined.slice(0, 1200)}\n...\n${combined.slice(-1200)}`;
}

export async function generateStructuredJson<T>(
  opts: StructuredJsonOptions<T>
): Promise<{ data: T; rawText: string; repaired: boolean }> {
  const expectedType = opts.expectedType ?? "object";
  const timeoutMs =
    opts.timeoutMs ??
    getEffectiveTimeoutMs(opts.providerConfig, DEFAULT_STRUCTURED_TIMEOUT_MS);
  const maxOutputTokens = computeStructuredMaxOutputTokens(
    opts.maxOutputTokens ?? 2400,
    opts.providerConfig
  );
  const temperature = opts.temperature ?? 0.3;
  const effectiveSystem = applyModelSystemPrefix(opts.system, opts.providerConfig);
  const providerOptions = opts.providerConfig
    ? buildAiSdkProviderOptions(opts.providerConfig)
    : undefined;
  // One deadline covers native output, first text attempt, and JSON repair.
  // Previously each attempt received a fresh timeout, allowing ~3x overrun.
  const deadlineAt = Date.now() + timeoutMs;
  const attemptSignal = (): AbortSignal => {
    const remaining = deadlineAt - Date.now();
    if (remaining <= 0) {
      throw new Error("AI structured generation timed out");
    }
    return combineSignals(opts.abortSignal, remaining);
  };

  const resolvedType = opts.providerConfig?.providerType ?? opts.providerType;
  const shouldTryNative =
    expectedType === "object" &&
    (opts.preferNativeOutput ??
      (resolvedType
        ? supportsNativeStructuredOutput(resolvedType, opts.providerConfig)
        : false));

  if (shouldTryNative) {
    try {
      const nativeRes = await generateText({
        model: opts.model,
        system: effectiveSystem,
        prompt: opts.prompt,
        temperature,
        maxOutputTokens,
        ...(providerOptions ? { providerOptions } : {}),
        output: Output.object({ schema: opts.schema }),
        abortSignal: attemptSignal(),
      });
      if (nativeRes.output !== undefined) {
        const checked = opts.schema.safeParse(nativeRes.output);
        if (checked.success) {
          return {
            data: checked.data,
            rawText: nativeRes.text || JSON.stringify(checked.data),
            repaired: false,
          };
        }
      }
    } catch (err) {
      if (opts.abortSignal?.aborted) {
        throw err;
      }
      if (Date.now() >= deadlineAt) {
        throw new Error("AI structured generation timed out");
      }
      // Fall through to universal text + repair pipeline for broad model compatibility
    }
  }

  const firstRes = await generateText({
    model: opts.model,
    system: effectiveSystem,
    prompt: opts.prompt,
    temperature,
    maxOutputTokens,
    ...(providerOptions ? { providerOptions } : {}),
    abortSignal: attemptSignal(),
  });

  const tryParseAndValidate = (
    raw: string
  ): { ok: true; data: T } | { ok: false; error: string } => {
    const payload = extractJsonPayload(raw, expectedType);
    if (!payload) {
      return {
        ok: false,
        error: `No valid JSON ${expectedType} found in response.`,
      };
    }
    try {
      const parsed = JSON.parse(payload);
      const checked = opts.schema.safeParse(parsed);
      if (checked.success) {
        return { ok: true, data: checked.data };
      }
      const issues = checked.error.issues
        .slice(0, 8)
        .map((iss) => `${iss.path.join(".") || "root"}: ${iss.message}`)
        .join("; ");
      return { ok: false, error: `Schema validation failed: ${issues}` };
    } catch (e) {
      return {
        ok: false,
        error: e instanceof Error ? e.message : "JSON parse error",
      };
    }
  };

  const firstAttempt = tryParseAndValidate(firstRes.text);
  if (firstAttempt.ok) {
    return { data: firstAttempt.data, rawText: firstRes.text, repaired: false };
  }

  const reasoningActive = isActiveReasoningConfig(opts.providerConfig);
  const maxRepairCap = reasoningActive ? 24_576 : 6_144;
  const scaledRepairTokens =
    firstRes.finishReason === "length"
      ? Math.min(maxRepairCap, Math.round(maxOutputTokens * 1.5))
      : maxOutputTokens;
  const repairMaxTokens =
    opts.providerConfig?.maxTokens && opts.providerConfig.maxTokens > 0
      ? Math.min(scaledRepairTokens, opts.providerConfig.maxTokens)
      : scaledRepairTokens;

  const usingSameModelForRepair =
    !opts.repairModel || opts.repairModel === opts.model;
  const repairProviderOptions =
    opts.providerConfig && usingSameModelForRepair
      ? buildAiSdkProviderOptions(
          opts.providerConfig,
          reasoningActive &&
            (opts.providerConfig.options?.reasoningEffort === "high" ||
              opts.providerConfig.options?.reasoningEffort === "medium" ||
              opts.providerConfig.options?.reasoningEffort === "auto")
            ? { reasoningEffort: "low" }
            : undefined
        )
      : undefined;

  const cleanedFirstOutput = stripReasoningAndOuterFence(firstRes.text);
  const expectedShape = expectedType === "array" ? "[...]" : "{...}";

  const repairRes =
    cleanedFirstOutput.length === 0
      ? await generateText({
          model: opts.repairModel ?? opts.model,
          system: effectiveSystem,
          prompt: `${opts.prompt}

IMPORTANT: The previous attempt produced no usable JSON output${firstRes.finishReason === "length" ? " because it ran out of output tokens while reasoning" : ""}.
Respond concisely and return ONLY valid raw JSON (${expectedShape}) with NO markdown fences and NO extra commentary.`,
          temperature: 0.1,
          maxOutputTokens: repairMaxTokens,
          ...(repairProviderOptions ? { providerOptions: repairProviderOptions } : {}),
          abortSignal: attemptSignal(),
        })
      : await generateText({
          model: opts.repairModel ?? opts.model,
          prompt: `The previous AI response failed JSON validation with this error:
${firstAttempt.error}
${firstRes.finishReason === "length" ? "Note: the previous output was truncated mid-JSON. Produce a complete, concise valid JSON response." : ""}

Fix ONLY the JSON syntax, escaping (escape LaTeX backslashes as \\\\), and missing/invalid fields so it strictly matches the requested schema.
Return ONLY valid raw JSON (${expectedShape}) with NO markdown fences and NO extra text.

ORIGINAL TASK REQUIREMENTS (EXCERPT):
${buildTaskHintForRepair(opts.system, opts.prompt)}

BROKEN OUTPUT:
${cleanedFirstOutput.slice(0, 8000)}`,
          temperature: 0.1,
          maxOutputTokens: repairMaxTokens,
          ...(repairProviderOptions ? { providerOptions: repairProviderOptions } : {}),
          abortSignal: attemptSignal(),
        });

  const secondAttempt = tryParseAndValidate(repairRes.text);
  if (secondAttempt.ok) {
    return { data: secondAttempt.data, rawText: repairRes.text, repaired: true };
  }

  throw new Error(`AI returned invalid structured output: ${secondAttempt.error}`);
}

function cleanMermaidLabelText(inner: string): string {
  return inner
    .replace(/["<>]/g, "'")
    .replace(/\[/g, "(")
    .replace(/\]/g, ")")
    .replace(/[{}]/g, "")
    .replace(/\s+/g, " ")
    .trim();
}

/**
 * Sanitizes a Mermaid flowchart/mindmap string to eliminate common syntax traps
 * (leading comments/directives, unescaped quotes, parentheses inside unquoted labels,
 * reserved node ID `end`, code fences, etc.).
 */
export function sanitizeMermaidDiagram(raw: string, fallbackTitle: string): string {
  const cleaned = stripReasoningAndOuterFence(raw)
    .replace(/```mermaid/gi, "")
    .replace(/```/g, "")
    .replace(/\r\n/g, "\n")
    .trim();

  const rawLines = cleaned.split("\n");
  const headerIdx = rawLines.findIndex((line) => {
    const t = line.trim();
    return (
      t.startsWith("flowchart") ||
      t.startsWith("graph") ||
      t.startsWith("mindmap")
    );
  });

  if (headerIdx === -1) {
    const safeTitle =
      fallbackTitle.replace(/[()[\]"{}]/g, "").slice(0, 42) || "Document";
    return `flowchart LR\n  Root["${safeTitle}"] --> A["Key Concepts"]`;
  }

  // Keep any leading %%{init:...}%% directives before the diagram header
  const leadingDirectives = rawLines
    .slice(0, headerIdx)
    .filter((l) => l.trim().startsWith("%%"));
  const bodyLines = rawLines.slice(headerIdx);

  const sanitizedBody = bodyLines.map((line, idx) => {
    const trimmed = line.trim();
    if (idx === 0 || !trimmed || trimmed.startsWith("%%")) return line;

    let next = line;

    // 1) Sanitize ["..."] labels including ones containing inner quotes or brackets
    next = next.replace(/\["([^\n]*?)"\]/g, (_m, inner: string) => {
      return `["${cleanMermaidLabelText(inner)}"]`;
    });

    // 2) Quote unquoted square labels that contain unsafe punctuation like () or :
    next = next.replace(
      /(\b[A-Za-z][A-Za-z0-9_]*)\[([^"\n\]]+)\]/g,
      (_m, id: string, inner: string) => {
        return `${id}["${cleanMermaidLabelText(inner)}"]`;
      }
    );

    // 3) Avoid Mermaid reserved keyword `end` as a standalone node ID
    next = next.replace(/\bend(?=\s*(\[|\(|-->|---))/g, "EndNode");

    return next;
  });

  return [...leadingDirectives, ...sanitizedBody].join("\n").trim();
}

export async function repairMermaidWithAi(
  model: LanguageModel,
  brokenCode: string,
  errorMessage: string,
  fallbackTitle: string,
  abortSignal?: AbortSignal
): Promise<string> {
  const res = await generateText({
    model,
    temperature: 0.1,
    maxOutputTokens: 1200,
    abortSignal: combineSignals(abortSignal, 45_000),
    prompt: `Fix this Mermaid diagram so it compiles cleanly in Mermaid v11+.
Error encountered: ${errorMessage}

Strict rules:
- Use "flowchart LR" or "flowchart TD".
- Wrap EVERY node label in double quotes like N1["Short label"].
- Never put double quotes, square brackets, curly braces, or HTML tags inside node labels.
- Keep node IDs alphanumeric and never use reserved word "end" (e.g., Root, A1, B2).
- Return ONLY the raw Mermaid code, no markdown fences, no commentary.

BROKEN MERMAID:
${brokenCode.slice(0, 4000)}`,
  });

  return sanitizeMermaidDiagram(res.text, fallbackTitle);
}
