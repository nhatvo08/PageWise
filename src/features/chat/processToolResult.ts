import {
  formatToolOutputPreview, getToolLabel, summarizeToolOutput, tryExtractCodeExecution,
} from "./stream-event-helpers";
import { createId } from "@/lib/utils";
import type {
  ChatActionCardPart, ChatCodeExecutionPart, ChatGeneratedFilePart, ChatMessagePart,
  ChatStreamEvent, ChatTaskPlanPart, ChatToolInvocationPart, ChatWebSource, WorkspaceUiAction,
} from "./types";
import type { StreamPart, StreamProgress } from "./stream-progress";
import type { StreamRunnerArgs } from "./stream-runner";

interface ProcessToolResultArgs {
  part: StreamPart;
  toolPartsMap: Map<string, { part: ChatToolInvocationPart; startedAt: number; rawInput?: unknown; }>;
  args: StreamRunnerArgs;
  timelineParts: ChatMessagePart[];
  emit: (ev: ChatStreamEvent) => void;
  codeParts: ChatCodeExecutionPart[];
  collectCard: (callId: string, output: unknown, stepIdx?: number, addToTimeline?: boolean) => ChatActionCardPart | undefined;
  emittedCardIds: Set<string>;
  sourcesByUrl: Map<string, ChatWebSource>;
  emittedSourceUrls: Set<string>;
  searchQueries: Set<string>;
  progress: StreamProgress;
}

type ToolPartEntry = {
  part: ChatToolInvocationPart;
  startedAt: number;
  rawInput?: unknown;
};

function resolveToolResultOutput(part: StreamPart, toolName: string, locale: "vi" | "en") {
  let output: unknown;
  if (part.type === "tool-error") {
    const rawError =
      part.error instanceof Error ? part.error.message : String(part.error || "");
    console.warn(`[PageWise Tool Error] ${toolName}:`, rawError || "unknown error");
    output = {
      ok: false,
      error:
        rawError.slice(0, 300) ||
        (locale === "vi" ? "Không thể thực hiện công cụ." : "The tool call failed."),
    };
  } else {
    output = part.output ?? part.result;
  }
  const summary = summarizeToolOutput(toolName, output, locale);
  const outputPreview = formatToolOutputPreview(output);
  const isErr = Boolean(
    output &&
      typeof output === "object" &&
      "ok" in output &&
      (output as { ok?: unknown }).ok === false
  );
  return { output, summary, outputPreview, isErr };
}

function recordToolInvocationResult(opts: {
  id: string;
  toolName: string;
  part: StreamPart;
  existing: ToolPartEntry | undefined;
  toolPartsMap: Map<string, ToolPartEntry>;
  timelineParts: ChatMessagePart[];
  emit: (ev: ChatStreamEvent) => void;
  locale: "vi" | "en";
  stepIndex: number;
  summary: string;
  outputPreview: string | undefined;
  isErr: boolean;
  durationMs: number | undefined;
}): ToolPartEntry {
  const {
    id, toolName, part, existing, toolPartsMap, timelineParts, emit,
    locale, stepIndex, summary, outputPreview, isErr, durationMs,
  } = opts;
  const status: "done" | "error" = isErr ? "error" : "done";
  let entry = existing;

  if (!entry) {
    const label = getToolLabel(toolName, locale);
    const toolArgs =
      part.input && typeof part.input === "object"
        ? (part.input as Record<string, unknown>)
        : undefined;
    const synthetic: ChatToolInvocationPart = {
      type: "tool-invocation",
      id,
      toolName,
      label,
      args: toolArgs,
      summary,
      outputPreview,
      status,
      durationMs,
      stepIndex,
    };
    entry = { part: synthetic, startedAt: Date.now(), rawInput: part.input };
    toolPartsMap.set(id, entry);
    timelineParts.push(synthetic);
    emit({ type: "tool-call", id, toolName, label, args: toolArgs, stepIndex });
  } else {
    entry.part.status = status;
    entry.part.summary = summary;
    entry.part.outputPreview = outputPreview;
    entry.part.durationMs = durationMs;
  }

  emit({
    type: "tool-result",
    id,
    toolName,
    summary,
    outputPreview,
    status,
    durationMs,
    stepIndex,
  });
  return entry;
}

function emitGeneratedFilesFromOutput(
  outObj: Record<string, unknown>,
  stepIndex: number,
  timelineParts: ChatMessagePart[],
  emit: (ev: ChatStreamEvent) => void
) {
  const pushFile = (raw: unknown) => {
    if (!raw || typeof raw !== "object") return;
    const gf = { ...(raw as ChatGeneratedFilePart), stepIndex };
    timelineParts.push(gf);
    emit({ type: "generated-file", part: gf });
  };
  pushFile(outObj.__pwGeneratedFile);
  if (Array.isArray(outObj.__pwGeneratedFiles)) {
    for (const item of outObj.__pwGeneratedFiles) pushFile(item);
  }
}

function emitSubAgentFromOutput(
  rawSub: unknown,
  stepIndex: number,
  timelineParts: ChatMessagePart[],
  emit: (ev: ChatStreamEvent) => void
) {
  if (!rawSub || typeof rawSub !== "object") return;
  const sub = rawSub as {
    id: string;
    role: string;
    status: "running" | "done" | "error";
    summary?: string;
  };
  const subPart = {
    type: "subagent" as const,
    id: sub.id,
    role: sub.role,
    status: sub.status,
    summary: sub.summary,
    stepIndex,
  };
  const previous = timelineParts.findIndex((p) => p.type === "subagent" && p.id === sub.id);
  if (previous < 0) timelineParts.push(subPart);
  else timelineParts[previous] = subPart;
  emit({
    type: "subagent-progress",
    event: {
      subagentId: sub.id,
      role: sub.role,
      status: sub.status,
      summary: sub.summary,
      stepIndex,
    },
  });
}

function emitTaskPlanFromOutput(
  rawPlan: unknown,
  stepIndex: number,
  timelineParts: ChatMessagePart[],
  emit: (ev: ChatStreamEvent) => void
) {
  if (!rawPlan || typeof rawPlan !== "object") return;
  const tp = { ...(rawPlan as ChatTaskPlanPart), stepIndex };
  const existingPlanIdx = timelineParts.findIndex((p) => p.type === "task-plan");
  if (existingPlanIdx >= 0) timelineParts[existingPlanIdx] = tp;
  else timelineParts.push(tp);
  emit({ type: "task-plan", part: tp });
}

function emitWebSourcesFromOutput(opts: {
  toolName: string;
  outObj: Record<string, unknown>;
  sourcesByUrl: Map<string, ChatWebSource>;
  emittedSourceUrls: Set<string>;
  searchQueries: Set<string>;
  emit: (ev: ChatStreamEvent) => void;
}) {
  const { toolName, outObj, sourcesByUrl, emittedSourceUrls, searchQueries, emit } = opts;
  if (outObj.ok !== true) return;

  const pushSource = (url: string, title: string) => {
    if (sourcesByUrl.has(url)) return;
    const src: ChatWebSource = { id: createId("src"), url, title };
    sourcesByUrl.set(url, src);
    emittedSourceUrls.add(url);
    emit({ type: "source", source: src });
  };

  if (toolName === "fetch_web_url" && typeof outObj.url === "string") {
    const title = typeof outObj.title === "string" ? outObj.title : outObj.url;
    pushSource(outObj.url, title);
    return;
  }

  if (toolName === "web_search" && Array.isArray(outObj.results)) {
    if (typeof outObj.query === "string" && outObj.query.trim()) {
      searchQueries.add(outObj.query.trim());
    }
    for (const item of outObj.results) {
      if (!item || typeof item !== "object") continue;
      const rec = item as Record<string, unknown>;
      if (typeof rec.url !== "string" || !rec.url) continue;
      const title =
        typeof rec.title === "string" && rec.title.trim() ? rec.title.trim() : rec.url;
      pushSource(rec.url, title);
    }
  }
}

export function processToolResult({
  part, toolPartsMap, args, timelineParts, emit, codeParts, collectCard, emittedCardIds,
  sourcesByUrl, emittedSourceUrls, searchQueries, progress,
}: ProcessToolResultArgs) {
  const id = String(part.toolCallId || createId("tc"));
  if (part.preliminary) return;
  const previous = toolPartsMap.get(id);
  if (previous && previous.part.status !== "running") return;

  const toolName = String(part.toolName || "tool");
  const durationMs = previous ? Date.now() - previous.startedAt : undefined;
  const { output, summary, outputPreview, isErr } = resolveToolResultOutput(
    part,
    toolName,
    args.locale
  );

  const entry = recordToolInvocationResult({
    id,
    toolName,
    part,
    existing: previous,
    toolPartsMap,
    timelineParts,
    emit,
    locale: args.locale,
    stepIndex: progress.currentStepIndex,
    summary,
    outputPreview,
    isErr,
    durationMs,
  });

  // Extract code execution output if applicable
  const codeExec = tryExtractCodeExecution(
    toolName,
    entry.rawInput ?? part.input,
    output,
    id
  );
  if (codeExec) {
    codeExec.stepIndex = progress.currentStepIndex;
    codeParts.push(codeExec);
    timelineParts.push(codeExec);
    emit({ type: "code-exec", part: codeExec });
  }

  // Extract special PageWise tool payloads (action-card, viewer-navigate, ui-action)
  if (!output || typeof output !== "object") return;
  const outObj = output as Record<string, unknown>;
  const cardPart = collectCard(id, output, progress.currentStepIndex);
  if (cardPart) {
    emit({ type: "action-card", part: cardPart });
    emittedCardIds.add(cardPart.id);
  }
  emitGeneratedFilesFromOutput(outObj, progress.currentStepIndex, timelineParts, emit);
  emitSubAgentFromOutput(outObj.__pwSubAgent, progress.currentStepIndex, timelineParts, emit);
  emitTaskPlanFromOutput(outObj.__pwTaskPlan, progress.currentStepIndex, timelineParts, emit);

  if (outObj.__pwViewerNavigate && typeof outObj.__pwViewerNavigate === "object") {
    const nav = outObj.__pwViewerNavigate as {
      unitIndex: number;
      snippet?: string;
      reason?: string;
    };
    emit({
      type: "viewer-navigate",
      unitIndex: nav.unitIndex,
      snippet: nav.snippet,
      reason: nav.reason,
    });
  }
  if (outObj.__pwUiAction && typeof outObj.__pwUiAction === "object") {
    emit({ type: "ui-action", action: outObj.__pwUiAction as WorkspaceUiAction });
  }
  emitWebSourcesFromOutput({
    toolName,
    outObj,
    sourcesByUrl,
    emittedSourceUrls,
    searchQueries,
    emit,
  });
}
