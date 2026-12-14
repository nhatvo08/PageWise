import { generateText, type LanguageModel } from "ai";
import type { z } from "zod";

/**
 * Extracts the first syntactically balanced JSON object or array from raw LLM text,
 * ignoring markdown code fences, prose preambles, and braces inside JSON strings.
 */
export function extractJsonPayload(
  raw: string,
  expectedType: "object" | "array" = "object"
): string | null {
  const cleaned = raw
    .replace(/```(?:json)?\s*/gi, "")
    .replace(/```/g, "")
    .trim();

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
          try {
            JSON.parse(candidate);
            return candidate;
          } catch {
            // Try repairing trailing commas before giving up on this candidate
            const noTrailingCommas = candidate.replace(/,\s*([}\]])/g, "$1");
            try {
              JSON.parse(noTrailingCommas);
              return noTrailingCommas;
            } catch {
              break;
            }
          }
        }
      }
    }

    startIdx = cleaned.indexOf(openChar, startIdx + 1);
  }

  // Fallback regex
  const fallbackMatch =
    expectedType === "array"
      ? cleaned.match(/\[[\s\S]*\]/)
      : cleaned.match(/\{[\s\S]*\}/);
  return fallbackMatch ? fallbackMatch[0].replace(/,\s*([}\]])/g, "$1") : null;
}

export interface StructuredJsonOptions<T> {
  model: LanguageModel;
  repairModel?: LanguageModel;
  system?: string;
  prompt: string;
  schema: z.ZodType<T>;
  expectedType?: "object" | "array";
  temperature?: number;
  maxOutputTokens?: number;
}

/**
 * Generates structured JSON using `generateText` (compatible with all providers
 * including Ollama, OpenRouter, custom OpenAI-compatible proxies, Gemini, Claude, OpenAI),
 * extracts balanced JSON, validates with Zod, and runs 1 self-repair retry if invalid.
 */
export async function generateStructuredJson<T>(
  opts: StructuredJsonOptions<T>
): Promise<{ data: T; rawText: string; repaired: boolean }> {
  const expectedType = opts.expectedType ?? "object";
  const firstRes = await generateText({
    model: opts.model,
    system: opts.system,
    prompt: opts.prompt,
    temperature: opts.temperature ?? 0.3,
    maxOutputTokens: opts.maxOutputTokens ?? 2400,
  });

  const tryParseAndValidate = (raw: string): { ok: true; data: T } | { ok: false; error: string } => {
    const payload = extractJsonPayload(raw, expectedType);
    if (!payload) {
      return { ok: false, error: `No valid JSON ${expectedType} found in response.` };
    }
    try {
      const parsed = JSON.parse(payload);
      const checked = opts.schema.safeParse(parsed);
      if (checked.success) {
        return { ok: true, data: checked.data };
      }
      const issues = checked.error.issues
        .slice(0, 6)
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

  // Self-repair pass
  const repairPrompt = `The previous AI response failed JSON validation with this error:
${firstAttempt.error}

Fix ONLY the JSON syntax and structure so it strictly matches the requested schema.
Return ONLY valid raw JSON (${expectedType === "array" ? "[...]" : "{...}"}) with NO markdown fences and NO extra text.

BROKEN OUTPUT:
${firstRes.text.slice(0, 8000)}`;

  const repairRes = await generateText({
    model: opts.repairModel ?? opts.model,
    prompt: repairPrompt,
    temperature: 0.1,
    maxOutputTokens: opts.maxOutputTokens ?? 2400,
  });

  const secondAttempt = tryParseAndValidate(repairRes.text);
  if (secondAttempt.ok) {
    return { data: secondAttempt.data, rawText: repairRes.text, repaired: true };
  }

  throw new Error(`AI returned invalid structured output: ${secondAttempt.error}`);
}

/**
 * Sanitizes a Mermaid flowchart/mindmap string to eliminate common syntax traps
 * (unescaped quotes, parentheses inside unquoted labels, code fences, etc.).
 */
export function sanitizeMermaidDiagram(raw: string, fallbackTitle: string): string {
  const cleaned = raw
    .replace(/```mermaid/gi, "")
    .replace(/```/g, "")
    .replace(/\r\n/g, "\n")
    .trim();

  if (!cleaned.startsWith("flowchart") && !cleaned.startsWith("graph") && !cleaned.startsWith("mindmap")) {
    const safeTitle = fallbackTitle.replace(/[()[\]"{}]/g, "").slice(0, 42) || "Document";
    return `flowchart LR\n  Root["${safeTitle}"] --> A["Key Concepts"]`;
  }

  // Normalize flowchart node labels: ensure inner double-quotes or brackets inside ["..."] are cleaned
  const lines = cleaned.split("\n").map((line) => {
    const trimmed = line.trim();
    if (!trimmed || trimmed.startsWith("%%")) return line;
    // Sanitize inside ["..."] labels
    return line.replace(/\["([^"]*)"\]/g, (_m, inner: string) => {
      const safe = inner
        .replace(/["<>]/g, "'")
        .replace(/\[/g, "(")
        .replace(/\]/g, ")")
        .trim();
      return `["${safe}"]`;
    });
  });

  return lines.join("\n").trim();
}

export async function repairMermaidWithAi(
  model: LanguageModel,
  brokenCode: string,
  errorMessage: string,
  fallbackTitle: string
): Promise<string> {
  const res = await generateText({
    model,
    temperature: 0.1,
    maxOutputTokens: 1200,
    prompt: `Fix this Mermaid diagram so it compiles cleanly in Mermaid v11+.
Error encountered: ${errorMessage}

Strict rules:
- Use "flowchart LR" or "flowchart TD".
- Wrap EVERY node label in double quotes like N1["Short label"].
- Never put double quotes, square brackets, curly braces, or HTML tags inside node labels.
- Keep node IDs alphanumeric (e.g., Root, A1, B2).
- Return ONLY the raw Mermaid code, no markdown fences, no commentary.

BROKEN MERMAID:
${brokenCode.slice(0, 4000)}`,
  });

  return sanitizeMermaidDiagram(res.text, fallbackTitle);
}
