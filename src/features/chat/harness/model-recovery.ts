import { auxiliaryModel } from "../task-model";
import {
  generateText,
  type LanguageModel,
  type ModelMessage,
  type ToolSet,
  type ToolCallRepairFunction,
} from "ai";
import type { RecoveredToolCall } from "@/core";
import type { ModelCapabilities } from "@/lib/ai/model-capabilities";
import { extractJsonPayload } from "@/lib/ai/json-repair";

function safeParseRepairedJson<T>(raw: string): T | null {
  try {
    return JSON.parse(raw) as T;
  } catch {
    try {
      const extracted = extractJsonPayload(raw);
      if (!extracted) return null;
      return JSON.parse(extracted) as T;
    } catch {
      return null;
    }
  }
}

/**
 * Extracts XML `<tool_call>{...}</tool_call>` or fenced ```` ```tool_call\n{...}\n``` ````
 * fallback tool invocations emitted by Qwen / Llama / Ollama / OpenAI-compatible gateways.
 */
export function extractXmlAndFencedToolCalls(text: string): {
  calls: RecoveredToolCall[];
  cleanedText: string;
  hadMarkup: boolean;
} {
  if (!text || (!text.includes("<tool_call>") && !text.includes("```tool_call"))) {
    return { calls: [], cleanedText: text, hadMarkup: false };
  }

  const calls: RecoveredToolCall[] = [];
  let hadMarkup = false;

  const parsePayload = (rawInner: string) => {
    const parsed = safeParseRepairedJson<Record<string, unknown>>(rawInner.trim());
    if (!parsed || typeof parsed !== "object") return;
    const name =
      typeof parsed.name === "string"
        ? parsed.name.trim()
        : typeof parsed.tool === "string"
          ? parsed.tool.trim()
          : "";
    if (!name) return;
    let argsObj: Record<string, unknown> = {};
    const rawArgs = parsed.arguments ?? parsed.args ?? parsed.parameters ?? {};
    if (typeof rawArgs === "string") {
      const repaired = safeParseRepairedJson<Record<string, unknown>>(rawArgs);
      if (repaired && typeof repaired === "object") argsObj = repaired;
    } else if (rawArgs && typeof rawArgs === "object" && !Array.isArray(rawArgs)) {
      argsObj = rawArgs as Record<string, unknown>;
    }
    calls.push({ name, args: argsObj, raw: rawInner });
  };

  let cleaned = text.replace(
    /<tool_call>\s*([\s\S]*?)\s*<\/tool_call>/gi,
    (_full, inner: string) => {
      hadMarkup = true;
      parsePayload(inner);
      return "";
    }
  );

  cleaned = cleaned.replace(
    /```tool_call\s*\n([\s\S]*?)\n```/gi,
    (_full, inner: string) => {
      hadMarkup = true;
      parsePayload(inner);
      return "";
    }
  );

  return {
    calls,
    cleanedText: cleaned.replace(/\n{3,}/g, "\n\n").trim(),
    hadMarkup,
  };
}

/**
 * Repairs common LLM tool-argument formatting issues before Zod validation:
 * - Parses stringified JSON objects/arrays (`"{\"a\":1}"` -> `{ a: 1 }`)
 * - Coerces numeric strings (`"42"` -> `42`) and boolean strings (`"true"` -> `true`)
 */
export function repairToolArgsObject(
  rawArgs: Record<string, unknown>
): Record<string, unknown> {
  const repaired: Record<string, unknown> = {};
  for (const [key, val] of Object.entries(rawArgs)) {
    if (typeof val === "string") {
      const trimmed = val.trim();
      if (
        (trimmed.startsWith("{") && trimmed.endsWith("}")) ||
        (trimmed.startsWith("[") && trimmed.endsWith("]"))
      ) {
        const parsed = safeParseRepairedJson<unknown>(trimmed);
        if (parsed !== null && typeof parsed === "object") {
          repaired[key] = parsed;
          continue;
        }
      }
      if (trimmed === "true") {
        repaired[key] = true;
        continue;
      }
      if (trimmed === "false") {
        repaired[key] = false;
        continue;
      }
      if (/^-?\d+(\.\d+)?$/.test(trimmed) && trimmed.length <= 12) {
        const num = Number(trimmed);
        if (Number.isFinite(num)) {
          repaired[key] = num;
          continue;
        }
      }
    }
    repaired[key] = val;
  }
  return repaired;
}

// Retry lossless serialization mismatches across ALL workspace tools (stringified
// JSON objects/arrays, numeric/boolean strings, and Artifact content objects).
// The SDK revalidates against the original Zod schema and executes through the same permission gate.
export const repairStudioCall: ToolCallRepairFunction<ToolSet> = async ({ toolCall, tools }) => {
  const name = toolCall.toolName;
  if (!tools[name]) return null;
  try {
    const raw = safeParseRepairedJson<Record<string, unknown>>(toolCall.input);
    if (!raw || typeof raw !== "object" || Array.isArray(raw)) return null;

    let repaired: Record<string, unknown>;
    if (["write_artifact", "read_artifact", "create_artifact_file"].includes(name)) {
      repaired = { ...raw };
      if (repaired.content && typeof repaired.content === "object") {
        repaired.content = JSON.stringify(repaired.content);
      }
      for (const key of ["edits", "slides", "sheets", "events", "chapters", "zipEntries"]) {
        if (typeof repaired[key] === "string" && (repaired[key] as string).trim().startsWith("[")) {
          const parsedArr = safeParseRepairedJson<unknown>(repaired[key] as string);
          if (Array.isArray(parsedArr)) repaired[key] = parsedArr;
        }
      }
      for (const key of ["offset", "limit"]) {
        if (typeof repaired[key] === "string" && /^\d{1,8}$/.test(repaired[key] as string)) {
          repaired[key] = Number(repaired[key]);
        }
      }
    } else {
      repaired = repairToolArgsObject(raw);
    }

    const input = JSON.stringify(repaired);
    return input === toolCall.input ? null : { ...toolCall, input };
  } catch {
    return null;
  }
};

const HIGH_PRIORITY_TOOL_PREFIXES = [
  "discover_workspace_tools",
  "read_tool_output",
  "read_artifact",
  "write_artifact",
  "create_artifact_file",
  "read_document_",
  "search_document_",
  "get_document_",
  "propose_create_note",
  "propose_update_note",
  "search_user_notes",
  "read_user_note",
  "read_workspace_file",
  "list_workspace_files",
  "sandbox_",
  "run_workspace_",
  "get_dashboard_",
  "get_mastery_",
  "navigate_workspace_route",
  "web_search",
  "fetch_web_url",
  "update_task_plan",
];

/**
 * Shapes the active tool set according to model capabilities so weaker or
 * OpenAI-compatible gateways are not overwhelmed by excessive tool schemas.
 */
export function shapeToolsForModel(
  tools: ToolSet | undefined,
  caps: Pick<ModelCapabilities, "supportsFunctionCalling" | "providerType">,
  opts?: { maxTools?: number; priorityTools?: readonly string[] }
): { tools: ToolSet | undefined; trimmedCount: number } {
  if (!tools || Object.keys(tools).length === 0) {
    return { tools: undefined, trimmedCount: 0 };
  }
  if (!caps.supportsFunctionCalling) {
    return { tools: undefined, trimmedCount: Object.keys(tools).length };
  }

  const defaultMax = caps.providerType === "openai-compatible" ? 32 : 64;
  const maxTools = Math.max(4, opts?.maxTools ?? defaultMax);
  const entries = Object.entries(tools);
  if (entries.length <= maxTools) {
    return { tools, trimmedCount: 0 };
  }

  const priority = new Set(opts?.priorityTools?.slice(0, 8));
  if (opts?.priorityTools) {
    priority.add("load_skill");
    priority.add("read_skill_reference");
  }
  const scoreTool = (name: string): number => {
    if (priority.has(name)) return HIGH_PRIORITY_TOOL_PREFIXES.length;
    const idx = HIGH_PRIORITY_TOOL_PREFIXES.findIndex((p) => name.startsWith(p));
    return idx >= 0 ? idx : 100;
  };

  const sorted = [...entries].sort((a, b) => scoreTool(a[0]) - scoreTool(b[0]));
  const kept = Object.fromEntries(sorted.slice(0, maxTools)) as ToolSet;
  return {
    tools: kept,
    trimmedCount: entries.length - maxTools,
  };
}

/**
 * Runs a single bounded text-only continuation turn when a model halts
 * prematurely on `finishReason === "tool-calls"` (without writing a final
 * answer) or `finishReason === "length"` (cut off mid-response).
 */
export async function runBoundedAutoContinue(args: {
  reason: "tool-calls" | "length";
  model: LanguageModel;
  system?: string;
  messages: ModelMessage[];
  partialText: string;
  toolSummaryNotes?: string;
  maxOutputTokens: number;
  locale: "vi" | "en";
  abortSignal?: AbortSignal;
}): Promise<string> {
  if (args.abortSignal?.aborted) return "";

  const instruction =
    args.reason === "length"
      ? args.locale === "vi"
        ? "Câu trả lời trước bị cắt ngang do giới hạn độ dài. Hãy tiếp tục viết phần còn lại một cách ngắn gọn, trọn vẹn, không lặp lại phần đã viết."
        : "Your previous response was cut off due to the output length limit. Continue seamlessly from where you stopped without repeating earlier text."
      : args.locale === "vi"
        ? `Bạn đã hoàn tất các bước gọi công cụ${args.toolSummaryNotes ? ` (${args.toolSummaryNotes})` : ""} nhưng chưa viết câu trả lời cuối cho người dùng. Hãy tổng hợp và trả lời trực tiếp bằng Markdown rõ ràng, KHÔNG gọi thêm công cụ.`
        : `You completed the tool steps${args.toolSummaryNotes ? ` (${args.toolSummaryNotes})` : ""} without writing a final answer. Synthesize and reply directly in clean Markdown without calling more tools.`;

  try {
    const res = await generateText({
      maxRetries: 0,
      model: auxiliaryModel("chatSubagent",args.model),
      system: args.system,
      messages: [
        ...args.messages,
        ...(args.partialText.trim()
          ? [{ role: "assistant" as const, content: args.partialText.trim() }]
          : []),
        { role: "user" as const, content: instruction },
      ],
      maxOutputTokens: Math.min(args.maxOutputTokens, 3_072),
      abortSignal: args.abortSignal,
    });
    return res.text.trim();
  } catch {
    return "";
  }
}
