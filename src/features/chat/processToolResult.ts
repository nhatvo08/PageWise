import {
  formatToolOutputPreview, getToolLabel, summarizeToolOutput, tryExtractCodeExecution,
} from "./stream-event-helpers";
import { saveRunCheckpoint } from "./harness";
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

function parseWebSourceRecord(rec: Record<string, unknown>): Omit<ChatWebSource, "id"> | null {
  if (typeof rec.url !== "string" || !rec.url.trim()) return null;
  const url = rec.url.trim();
  const title =
    typeof rec.title === "string" && rec.title.trim() ? rec.title.trim() : url;
  const snippet =
    typeof rec.snippet === "string" && rec.snippet.trim()
      ? rec.snippet.trim().slice(0, 400)
      : undefined;
  const domain =
    typeof rec.domain === "string" && rec.domain.trim()
      ? rec.domain.trim()
      : undefined;
  const publishedDate =
    typeof rec.publishedDate === "string" && rec.publishedDate.trim()
      ? rec.publishedDate.trim()
      : undefined;
  const author =
    typeof rec.author === "string" && rec.author.trim()
      ? rec.author.trim()
      : undefined;
  const category =
    typeof rec.category === "string"
      ? (rec.category as ChatWebSource["category"])
      : undefined;
  const readStatus =
    typeof rec.readStatus === "string"
      ? (rec.readStatus as ChatWebSource["readStatus"])
      : undefined;
  const qualityScore =
    typeof rec.qualityScore === "number" ? rec.qualityScore : undefined;
  const engines = Array.isArray(rec.engines)
    ? rec.engines.filter((e): e is string => typeof e === "string")
    : undefined;

  return {
    url,
    title,
    snippet,
    domain,
    publishedDate,
    author,
    category,
    readStatus,
    qualityScore,
    engines,
  };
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

  const upsertSource = (parsed: Omit<ChatWebSource, "id">) => {
    const existing = sourcesByUrl.get(parsed.url);
    if (existing) {
      const upgraded: ChatWebSource = {
        ...existing,
        title: existing.title === existing.url ? parsed.title : existing.title,
        snippet: parsed.snippet || existing.snippet,
        domain: parsed.domain || existing.domain,
        publishedDate: parsed.publishedDate || existing.publishedDate,
        author: parsed.author || existing.author,
        category: parsed.category || existing.category,
        readStatus:
          parsed.readStatus && parsed.readStatus !== "snippet"
            ? parsed.readStatus
            : existing.readStatus ?? parsed.readStatus,
        qualityScore: parsed.qualityScore ?? existing.qualityScore,
        engines: parsed.engines ?? existing.engines,
      };
      sourcesByUrl.set(parsed.url, upgraded);
      emit({ type: "source", source: upgraded });
      return;
    }
    const src: ChatWebSource = { id: createId("src"), ...parsed };
    sourcesByUrl.set(parsed.url, src);
    emittedSourceUrls.add(parsed.url);
    emit({ type: "source", source: src });
  };

  if (toolName === "fetch_web_url" && typeof outObj.url === "string") {
    const parsed = parseWebSourceRecord({ ...outObj, readStatus: outObj.readStatus ?? "full" });
    if (parsed) upsertSource(parsed);
    return;
  }

  if (toolName === "fetch_multiple_urls" && Array.isArray(outObj.results)) {
    for (const item of outObj.results) {
      if (!item || typeof item !== "object") continue;
      const rec = item as Record<string, unknown>;
      if (rec.ok !== true) continue;
      const parsed = parseWebSourceRecord({ ...rec, readStatus: rec.readStatus ?? "full" });
      if (parsed) upsertSource(parsed);
    }
    return;
  }

  if (toolName === "web_search" && Array.isArray(outObj.results)) {
    if (Array.isArray(outObj.queries)) {
      for (const q of outObj.queries) {
        if (typeof q === "string" && q.trim()) searchQueries.add(q.trim());
      }
    }
    if (typeof outObj.query === "string" && outObj.query.trim()) {
      searchQueries.add(outObj.query.trim());
    }
    for (const item of outObj.results) {
      if (!item || typeof item !== "object") continue;
      const parsed = parseWebSourceRecord(item as Record<string, unknown>);
      if (parsed) upsertSource(parsed);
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

  if (outObj.__pwClientToolRequest && typeof outObj.__pwClientToolRequest === "object") {
    const req = outObj.__pwClientToolRequest as {
      toolName: "run_workspace_python";
      code: string;
      workspaceFiles?: Array<{ relativePath: string; url: string; size: number }>;
    };
    const runId = args.runId || createId("run");
    if (args.sessionId) {
      try {
        saveRunCheckpoint({
          id: runId,
          sessionId: args.sessionId,
          surface: args.surface ?? "reader",
          assistantMessageId: args.assistantId,
          status: "awaiting_client_tool",
          stepIndex: progress.currentStepIndex,
          pendingApproval: null,
          checkpointPayload: {
            toolCallId: id,
            toolName: req.toolName,
            code: req.code,
            workspaceFiles: req.workspaceFiles ?? [],
          },
        });
      } catch {
        // Non-fatal if DB checkpoint cannot be saved
      }
    }
    const execPart: ChatCodeExecutionPart = {
      type: "code-execution",
      id,
      language: "python",
      code: req.code,
      outcome: "running",
      runId,
      toolCallId: id,
      clientToolPending: true,
      workspaceFiles: req.workspaceFiles,
      stepIndex: progress.currentStepIndex,
    };
    codeParts.push(execPart);
    timelineParts.push(execPart);
    emit({ type: "code-exec", part: execPart });
    emit({
      type: "client-tool-request",
      runId,
      toolCallId: id,
      toolName: req.toolName,
      code: req.code,
      workspaceFiles: req.workspaceFiles,
    });
  }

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
