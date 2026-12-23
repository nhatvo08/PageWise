import { generateText, type LanguageModel } from "ai";
import { InvalidAiOutputError } from "./provider-error";
import { combineSignals, stripReasoningAndOuterFence } from "./json-repair";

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
  abortSignal?: AbortSignal,
  maxRetries?: number
): Promise<string> {
  const res = await generateText({
    model,
    maxRetries: maxRetries ?? 0,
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

  if (!res.text.trim()) throw new InvalidAiOutputError("Empty Mermaid response");
  return sanitizeMermaidDiagram(res.text, fallbackTitle);
}
