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

interface RecoverDsmlArgs {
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
}

interface DsmlCallItem {
  id: string;
  name: string;
  args: Record<string, unknown>;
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

function validateRecoveredCallArgs(
  toolDef: ExecutableTool,
  rawArgs: Record<string, unknown>,
  locale: "vi" | "en"
): { ok: true; data: unknown } | { ok: false; errorMsg: string } {
  if (typeof toolDef.inputSchema?.safeParse !== "function") {
    return { ok: true, data: rawArgs };
  }
  // A numeric-looking title, id or JSON source may be a valid string.
  const original = toolDef.inputSchema.safeParse(rawArgs);
  const check = original.success
    ? original
    : toolDef.inputSchema.safeParse(repairToolArgsObject(rawArgs));
  if (!check.success) {
    const issueMsg =
      check.error?.issues?.[0]?.message ||
      (locale === "vi"
        ? "Tham số công cụ không hợp lệ."
        : "Invalid tool arguments.");
    return { ok: false, errorMsg: issueMsg };
  }
  return { ok: true, data: check.data };
}

function buildToolErrorPart(
  call: DsmlCallItem,
  args: RecoverDsmlArgs,
  summary: string,
  startedAt: number
): ChatToolInvocationPart {
  return {
    type: "tool-invocation",
    id: call.id,
    toolName: call.name,
    label: args.getToolLabel(call.name, args.locale),
    args: call.args,
    summary: summary.slice(0, 160),
    status: "error",
    durationMs: Date.now() - startedAt,
    stepIndex: args.stepIndex,
  };
}

async function executeRecoveredCall(
  call: DsmlCallItem,
  args: RecoverDsmlArgs
): Promise<{
  unsupported?: boolean;
  toolPart?: ChatToolInvocationPart;
  outputRecord?: { callId: string; toolName: string; output: unknown };
  readObservation?: string;
}> {
  if (!isSupportedDsmlTool(call.name)) return { unsupported: true };
  const toolDef = args.tools?.[call.name] as ExecutableTool | undefined;
  const executable = toolDef?.execute;
  if (!toolDef || typeof executable !== "function") return { unsupported: true };

  const startedAt = Date.now();
  const validation = validateRecoveredCallArgs(toolDef, call.args, args.locale);
  if (!validation.ok) {
    return {
      toolPart: buildToolErrorPart(call, args, validation.errorMsg, startedAt),
    };
  }

  try {
    const output = await executable(validation.data, {
      toolCallId: call.id,
      messages: args.messages,
    });
    const isErr = Boolean(
      output &&
        typeof output === "object" &&
        "ok" in output &&
        (output as { ok?: unknown }).ok === false
    );
    const toolPart: ChatToolInvocationPart = {
      type: "tool-invocation",
      id: call.id,
      toolName: call.name,
      label: args.getToolLabel(call.name, args.locale),
      args:
        validation.data && typeof validation.data === "object"
          ? (validation.data as Record<string, unknown>)
          : call.args,
      summary: args.summarizeToolOutput(call.name, output, args.locale),
      outputPreview: args.formatToolPreview(output),
      status: isErr ? "error" : "done",
      durationMs: Date.now() - startedAt,
      stepIndex: args.stepIndex,
    };
    const readObservation = call.name.startsWith("propose_")
      ? undefined
      : `[Tool ${call.name} result]:\n${JSON.stringify(output ?? {}).slice(0, 4000)}`;
    return {
      toolPart,
      outputRecord: { callId: call.id, toolName: call.name, output },
      readObservation,
    };
  } catch (err) {
    const summary = err instanceof Error ? err.message : "Tool failed";
    return { toolPart: buildToolErrorPart(call, args, summary, startedAt) };
  }
}

async function runReadContinuation(
  args: RecoverDsmlArgs,
  cleanedText: string,
  readObservations: string[]
): Promise<string> {
  try {
    const followPrompt =
      args.locale === "vi"
        ? `Các công cụ bạn yêu cầu đã được thực thi với kết quả sau:\n\n${readObservations.join("\n\n")}\n\nHãy hoàn tất câu trả lời trực tiếp cho người dùng bằng Markdown rõ ràng. KHÔNG xuất thẻ DSML.`
        : `Your requested tools finished with the following results:\n\n${readObservations.join("\n\n")}\n\nNow write the complete final response for the user in clean Markdown. Do NOT emit DSML tags.`;
    const cont = await generateText({
      maxRetries: 0,
      model: auxiliaryModel("chatSubagent", args.model),
      system: args.system,
      messages: [
        ...args.messages,
        ...(cleanedText
          ? [{ role: "assistant" as const, content: cleanedText }]
          : []),
        { role: "user" as const, content: followPrompt },
      ],
      maxOutputTokens: Math.min(args.maxOutputTokens, 4096),
      abortSignal: args.abortSignal,
    });
    const contCleaned = extractDsmlToolCalls(cont.text || "").cleanedText;
    return contCleaned.trim();
  } catch {
    // Non-fatal: fall back to cleaned text + tool trace
    return "";
  }
}

export async function recoverDsmlFromText(
  args: RecoverDsmlArgs
): Promise<DsmlRecoveryResult> {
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
    const outcome = await executeRecoveredCall(call, args);
    if (outcome.unsupported) {
      recoveredUnsupportedCount += 1;
      continue;
    }
    if (outcome.toolPart) recoveredToolParts.push(outcome.toolPart);
    if (outcome.outputRecord) recoveredOutputs.push(outcome.outputRecord);
    if (outcome.readObservation) readObservations.push(outcome.readObservation);
  }

  const hasActionCard = recoveredOutputs.some(
    (r) =>
      r.output &&
      typeof r.output === "object" &&
      "__pwActionCard" in (r.output as Record<string, unknown>)
  );

  // If the gateway leaked DSML for read tools (not just proposals), run a single
  // bounded continuation turn so the model can synthesize the final answer from
  // the executed tool observations instead of halting prematurely.
  const continuationText =
    readObservations.length > 0 && !args.abortSignal?.aborted && !hasActionCard
      ? await runReadContinuation(args, recovered.cleanedText, readObservations)
      : "";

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
