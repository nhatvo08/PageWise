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

export function processToolResult({
  part, toolPartsMap, args, timelineParts, emit, codeParts, collectCard, emittedCardIds,
  sourcesByUrl, emittedSourceUrls, searchQueries, progress,
}: ProcessToolResultArgs) {
  const id = String(part.toolCallId || createId("tc"));
  if (part.preliminary) return;
  const previous = toolPartsMap.get(id);
  if (previous && previous.part.status !== "running") return;
  const toolName = String(part.toolName || "tool");
  let existing = toolPartsMap.get(id);
  const durationMs = existing
    ? Date.now() - existing.startedAt
    : undefined;
  let output: unknown;
  if (part.type === "tool-error") {
    const rawError =
      part.error instanceof Error
        ? part.error.message
        : String(part.error || "");
    console.warn(
      `[PageWise Tool Error] ${toolName}:`,
      rawError || "unknown error"
    );
    output = {
      ok: false,
      error:
        rawError.slice(0, 300) ||
        (args.locale === "vi"
          ? "Không thể thực hiện công cụ."
          : "The tool call failed."),
    };
  } else {
    output = part.output ?? part.result;
  }
  const summary = summarizeToolOutput(
    toolName,
    output,
    args.locale
  );
  const outputPreview = formatToolOutputPreview(output);
  const isErr = Boolean(
    output &&
      typeof output === "object" &&
      "ok" in output &&
      (output as { ok?: unknown }).ok === false
  );
  if (!existing) {
    const label = getToolLabel(toolName, args.locale);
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
      status: isErr ? "error" : "done",
      durationMs,
      stepIndex: progress.currentStepIndex,
    };
    existing = {
      part: synthetic,
      startedAt: Date.now(),
      rawInput: part.input,
    };
    toolPartsMap.set(id, existing);
    timelineParts.push(synthetic);
    emit({
      type: "tool-call",
      id,
      toolName,
      label,
      args: toolArgs,
      stepIndex: progress.currentStepIndex,
    });
  } else {
    existing.part.status = isErr ? "error" : "done";
    existing.part.summary = summary;
    existing.part.outputPreview = outputPreview;
    existing.part.durationMs = durationMs;
  }
  emit({
    type: "tool-result",
    id,
    toolName,
    summary,
    outputPreview,
    status: isErr ? "error" : "done",
    durationMs,
    stepIndex: progress.currentStepIndex,
  });

  // Extract code execution output if applicable
  const codeExec = tryExtractCodeExecution(
    toolName,
    existing?.rawInput ?? part.input,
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
  if (output && typeof output === "object") {
    const outObj = output as Record<string, unknown>;
    const cardPart =
      !part.preliminary && collectCard(id, output, progress.currentStepIndex);
    if (cardPart) {
      emit({ type: "action-card", part: cardPart });
      emittedCardIds.add(cardPart.id);
    }
    if (
      outObj.__pwGeneratedFile &&
      typeof outObj.__pwGeneratedFile === "object"
    ) {
      const gf = {
        ...(outObj.__pwGeneratedFile as ChatGeneratedFilePart),
        stepIndex: progress.currentStepIndex,
      };
      timelineParts.push(gf);
      emit({ type: "generated-file", part: gf });
    }
    if (Array.isArray(outObj.__pwGeneratedFiles)) {
      for (const item of outObj.__pwGeneratedFiles) {
        if (!item || typeof item !== "object") continue;
        const gf = {
          ...(item as ChatGeneratedFilePart),
          stepIndex: progress.currentStepIndex,
        };
        timelineParts.push(gf);
        emit({ type: "generated-file", part: gf });
      }
    }
    if (
      outObj.__pwSubAgent &&
      typeof outObj.__pwSubAgent === "object"
    ) {
      const sub = outObj.__pwSubAgent as {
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
        stepIndex: progress.currentStepIndex,
      };
      const previous = timelineParts.findIndex(
        (p) => p.type === "subagent" && p.id === sub.id
      );
      if (previous < 0) timelineParts.push(subPart);
      else timelineParts[previous] = subPart;
      emit({
        type: "subagent-progress",
        event: {
          subagentId: sub.id,
          role: sub.role,
          status: sub.status,
          summary: sub.summary,
          stepIndex: progress.currentStepIndex,
        },
      });
    }
    if (
      outObj.__pwTaskPlan &&
      typeof outObj.__pwTaskPlan === "object"
    ) {
      const tp = {
        ...(outObj.__pwTaskPlan as ChatTaskPlanPart),
        stepIndex: progress.currentStepIndex,
      };
      const existingPlanIdx = timelineParts.findIndex(
        (p) => p.type === "task-plan"
      );
      if (existingPlanIdx >= 0) {
        timelineParts[existingPlanIdx] = tp;
      } else {
        timelineParts.push(tp);
      }
      emit({ type: "task-plan", part: tp });
    }
    if (
      outObj.__pwViewerNavigate &&
      typeof outObj.__pwViewerNavigate === "object"
    ) {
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
    if (
      outObj.__pwUiAction &&
      typeof outObj.__pwUiAction === "object"
    ) {
      emit({
        type: "ui-action",
        action: outObj.__pwUiAction as WorkspaceUiAction,
      });
    }
    if (
      toolName === "fetch_web_url" &&
      outObj.ok === true &&
      typeof outObj.url === "string"
    ) {
      const src: ChatWebSource = {
        id: createId("src"),
        url: outObj.url,
        title:
          typeof outObj.title === "string"
            ? outObj.title
            : outObj.url,
      };
      if (!sourcesByUrl.has(src.url)) {
        sourcesByUrl.set(src.url, src);
        emittedSourceUrls.add(src.url);
        emit({ type: "source", source: src });
      }
    }
    if (
      toolName === "web_search" &&
      outObj.ok === true &&
      Array.isArray(outObj.results)
    ) {
      if (
        typeof outObj.query === "string" &&
        outObj.query.trim()
      ) {
        searchQueries.add(outObj.query.trim());
      }
      for (const item of outObj.results) {
        if (!item || typeof item !== "object") continue;
        const rec = item as Record<string, unknown>;
        if (typeof rec.url !== "string" || !rec.url) continue;
        const src: ChatWebSource = {
          id: createId("src"),
          url: rec.url,
          title:
            typeof rec.title === "string" && rec.title.trim()
              ? rec.title.trim()
              : rec.url,
        };
        if (!sourcesByUrl.has(src.url)) {
          sourcesByUrl.set(src.url, src);
          emittedSourceUrls.add(src.url);
          emit({ type: "source", source: src });
        }
      }
    }
  }
}
