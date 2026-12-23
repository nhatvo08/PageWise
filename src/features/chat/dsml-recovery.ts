import { auxiliaryModel } from "./task-model";
import { generateText, type LanguageModel, type ModelMessage, type ToolSet } from "ai";
import { extractDsmlToolCalls } from "./dsml";
import { repairToolArgsObject } from "./harness";
import type {
  ChatActionCardPart,
  ChatToolInvocationPart,
} from "./types";

interface ExecutableTool {
  inputSchema?: {
    safeParse?: (input: unknown) => {
      success: boolean;
      data?: unknown;
      error?: { issues?: Array<{ message?: string }> };
    };
  };
  execute?: (
    input: unknown,
    options: { toolCallId: string; messages: ModelMessage[] }
  ) => unknown | Promise<unknown>;
}

export interface DsmlRecoveryResult {
  cleanedText: string;
  continuationText: string;
  hadMarkup: boolean;
  recoveredToolParts: ChatToolInvocationPart[];
  recoveredOutputs: Array<{ callId: string; toolName: string; output: unknown }>;
  recoveredUnsupportedCount: number;
}

const READ_TOOL_PREFIXES = [
  "read_",
  "search_",
  "get_",
  "list_",
  "inspect_",
  "fetch_",
  "web_search",
  "code_execution",
];

function isSupportedDsmlTool(name: string): boolean {
  if (name.startsWith("propose_")) return true;
  if (name === "navigate_viewer_to_passage") return true;
  return READ_TOOL_PREFIXES.some((prefix) => name.startsWith(prefix));
}

export async function recoverDsmlFromText(args: {
  rawText: string;
  tools?: ToolSet;
  model: LanguageModel;
  system?: string;
  messages: ModelMessage[];
  maxOutputTokens: number;
  abortSignal?: AbortSignal;
  locale: "vi" | "en";
  stepIndex: number;
  getToolLabel: (toolName: string, locale: "vi" | "en") => string;
  summarizeToolOutput: (
    toolName: string,
    output: unknown,
    locale: "vi" | "en"
  ) => string;
  formatToolPreview: (output: unknown) => string | undefined;
}): Promise<DsmlRecoveryResult> {
  const recovered = extractDsmlToolCalls(args.rawText);
  if (!recovered.hadMarkup) {
    return {
      cleanedText: args.rawText,
      continuationText: "",
      hadMarkup: false,
      recoveredToolParts: [],
      recoveredOutputs: [],
      recoveredUnsupportedCount: 0,
    };
  }

  const recoveredToolParts: ChatToolInvocationPart[] = [];
  const recoveredOutputs: Array<{
    callId: string;
    toolName: string;
    output: unknown;
  }> = [];
  const readObservations: string[] = [];
  let recoveredUnsupportedCount = Math.max(0, recovered.calls.length - 8);

  for (const call of recovered.calls.slice(0, 8)) {
    if (args.abortSignal?.aborted) break;
    if (!isSupportedDsmlTool(call.name)) {
      recoveredUnsupportedCount += 1;
      continue;
    }

    const toolDef = args.tools?.[call.name] as ExecutableTool | undefined;
    const executable = toolDef?.execute;
    if (typeof executable !== "function") {
      recoveredUnsupportedCount += 1;
      continue;
    }

    const startedAt = Date.now();
    let validatedArgs: unknown = call.args;
    if (typeof toolDef?.inputSchema?.safeParse === "function") {
      // A numeric-looking title, id or JSON source may be a valid string.
      const original = toolDef.inputSchema.safeParse(call.args);
      const check = original.success ? original : toolDef.inputSchema.safeParse(repairToolArgsObject(call.args));
      if (!check.success) {
        const issueMsg =
          check.error?.issues?.[0]?.message ||
          (args.locale === "vi"
            ? "Tham số công cụ không hợp lệ."
            : "Invalid tool arguments.");
        recoveredToolParts.push({
          type: "tool-invocation",
          id: call.id,
          toolName: call.name,
          label: args.getToolLabel(call.name, args.locale),
          args: call.args,
          summary: issueMsg.slice(0, 160),
          status: "error",
          durationMs: Date.now() - startedAt,
          stepIndex: args.stepIndex,
        });
        continue;
      }
      validatedArgs = check.data;
    }

    try {
      const output = await executable(validatedArgs, {
        toolCallId: call.id,
        messages: args.messages,
      });
      const isErr = Boolean(
        output &&
          typeof output === "object" &&
          "ok" in output &&
          (output as { ok?: unknown }).ok === false
      );
      const summary = args.summarizeToolOutput(call.name, output, args.locale);
      recoveredToolParts.push({
        type: "tool-invocation",
        id: call.id,
        toolName: call.name,
        label: args.getToolLabel(call.name, args.locale),
        args:
          validatedArgs && typeof validatedArgs === "object"
            ? (validatedArgs as Record<string, unknown>)
            : call.args,
        summary,
        outputPreview: args.formatToolPreview(output),
        status: isErr ? "error" : "done",
        durationMs: Date.now() - startedAt,
        stepIndex: args.stepIndex,
      });
      recoveredOutputs.push({ callId: call.id, toolName: call.name, output });

      if (!call.name.startsWith("propose_")) {
        const serialized = JSON.stringify(output ?? {}).slice(0, 4000);
        readObservations.push(
          `[Tool ${call.name} result]:\n${serialized}`
        );
      }
    } catch (err) {
      recoveredToolParts.push({
        type: "tool-invocation",
        id: call.id,
        toolName: call.name,
        label: args.getToolLabel(call.name, args.locale),
        args: call.args,
        summary:
          err instanceof Error ? err.message.slice(0, 160) : "Tool failed",
        status: "error",
        durationMs: Date.now() - startedAt,
        stepIndex: args.stepIndex,
      });
    }
  }

  // If the gateway leaked DSML for read tools (not just proposals), run a single
  // bounded continuation turn so the model can synthesize the final answer from
  // the executed tool observations instead of halting prematurely.
  let continuationText = "";
  if (
    readObservations.length > 0 &&
    !args.abortSignal?.aborted &&
    recoveredOutputs.every(
      (r) =>
        !(
          r.output &&
          typeof r.output === "object" &&
          "__pwActionCard" in (r.output as Record<string, unknown>)
        )
    )
  ) {
    try {
      const followPrompt =
        args.locale === "vi"
          ? `Các công cụ bạn yêu cầu đã được thực thi với kết quả sau:\n\n${readObservations.join("\n\n")}\n\nHãy hoàn tất câu trả lời trực tiếp cho người dùng bằng Markdown rõ ràng. KHÔNG xuất thẻ DSML.`
          : `Your requested tools finished with the following results:\n\n${readObservations.join("\n\n")}\n\nNow write the complete final response for the user in clean Markdown. Do NOT emit DSML tags.`;
      const cont = await generateText({
        maxRetries: 0,
        model: auxiliaryModel("chatSubagent",args.model),
        system: args.system,
        messages: [
          ...args.messages,
          ...(recovered.cleanedText
            ? [{ role: "assistant" as const, content: recovered.cleanedText }]
            : []),
          { role: "user" as const, content: followPrompt },
        ],
        maxOutputTokens: Math.min(args.maxOutputTokens, 4096),
        abortSignal: args.abortSignal,
      });
      const contCleaned = extractDsmlToolCalls(cont.text || "").cleanedText;
      if (contCleaned.trim()) {
        continuationText = contCleaned.trim();
      }
    } catch {
      // Non-fatal: fall back to cleaned text + tool trace
    }
  }

  return {
    cleanedText: recovered.cleanedText,
    continuationText,
    hadMarkup: true,
    recoveredToolParts,
    recoveredOutputs,
    recoveredUnsupportedCount,
  };
}

export function isDuplicateActionCard(
  existingCards: ChatActionCardPart[],
  candidateData: unknown
): boolean {
  const serialized = candidateData ? JSON.stringify(candidateData) : "";
  if (!serialized) return false;
  return existingCards.some(
    (card) => JSON.stringify(card.data) === serialized
  );
}
