import { dispatchOpenSandbox, dispatchSandboxChanged } from "@/features/sandbox";
import { dispatchWorkspaceNavigate } from "./harness-events";
import type {
  ChatActionCardPart,
  ChatCitation,
  ChatCodeExecutionPart,
  ChatMessageMeta,
  ChatMessagePart,
  ChatStreamEvent,
  ChatToolInvocationPart,
  ChatWebSource,
  WorkspaceUiAction,
} from "./types";

export interface StreamAccumulator {
  messageId: string;
  userMessageId?: string;
  sessionTitle?: string;
  content: string;
  reasoning: string;
  reasoningStartMs: number | null;
  reasoningDurationMs?: number;
  currentStepIndex: number;
  timelineParts: ChatMessagePart[];
  tools: ChatToolInvocationPart[];
  codeExecs: ChatCodeExecutionPart[];
  sources: ChatWebSource[];
  searchQueries: string[];
  actionCards: ChatActionCardPart[];
  citations: ChatCitation[];
  meta: ChatMessageMeta;
  warnings: string[];
  error?: string;
}

interface StreamEventCallbacks {
  onViewerNavigate?: (unitIndex: number, snippet?: string, reason?: string) => void;
  onUiAction?: (action: WorkspaceUiAction) => void;
  onSessionTitle?: (title: string) => void;
}

export function createStreamAccumulator(
  initialId: string,
  initialCitations: ChatCitation[] = []
): StreamAccumulator {
  return {
    messageId: initialId,
    content: "",
    reasoning: "",
    reasoningStartMs: null,
    currentStepIndex: 0,
    timelineParts: [],
    tools: [],
    codeExecs: [],
    sources: [],
    searchQueries: [],
    actionCards: [],
    citations: initialCitations,
    meta: {},
    warnings: [],
  };
}

function appendTimelineDelta(
  acc: StreamAccumulator,
  type: "reasoning" | "text",
  text: string,
  stepIndex?: number
): void {
  const stepIdx = stepIndex ?? acc.currentStepIndex;
  const last = acc.timelineParts[acc.timelineParts.length - 1];
  if (last && last.type === type && (last.stepIndex ?? 0) === stepIdx) {
    acc.timelineParts[acc.timelineParts.length - 1] = {
      ...last,
      text: last.text + text,
    };
  } else {
    acc.timelineParts = [
      ...acc.timelineParts,
      { type, text, stepIndex: stepIdx },
    ];
  }
}

function applyMetaEvent(
  acc: StreamAccumulator,
  ev: Extract<ChatStreamEvent, { type: "meta" }>,
  callbacks?: StreamEventCallbacks
): void {
  acc.messageId = ev.messageId || acc.messageId;
  acc.userMessageId = ev.userMessageId;
  if (ev.sessionTitle) {
    acc.sessionTitle = ev.sessionTitle;
    callbacks?.onSessionTitle?.(ev.sessionTitle);
  }
  acc.meta = {
    ...acc.meta,
    model: ev.model,
    providerName: ev.providerName,
  };
}

function applyToolCallEvent(
  acc: StreamAccumulator,
  ev: Extract<ChatStreamEvent, { type: "tool-call" }>
): void {
  if (acc.tools.some((t) => t.id === ev.id)) return;
  const toolPart: ChatToolInvocationPart = {
    type: "tool-invocation",
    id: ev.id,
    toolName: ev.toolName,
    label: ev.label,
    args: ev.args,
    status: "running",
    stepIndex: ev.stepIndex ?? acc.currentStepIndex,
  };
  acc.tools = [...acc.tools, toolPart];
  acc.timelineParts = [...acc.timelineParts, toolPart];
}

function applyToolResultEvent(
  acc: StreamAccumulator,
  ev: Extract<ChatStreamEvent, { type: "tool-result" }>
): void {
  if (
    ev.status === "done" &&
    ev.toolName.startsWith("propose_upsert_") &&
    typeof window !== "undefined"
  ) {
    window.dispatchEvent(new Event("pagewise:plugins-changed"));
  }
  if (
    typeof window !== "undefined" &&
    (ev.toolName.startsWith("sandbox_") ||
      ev.toolName === "run_workspace_js" ||
      ev.toolName === "run_workspace_python")
  ) {
    dispatchSandboxChanged({ reason: ev.toolName });
  }
  const exists = acc.tools.some((t) => t.id === ev.id);
  if (exists) {
    acc.tools = acc.tools.map((t) =>
      t.id === ev.id
        ? {
            ...t,
            status: ev.status,
            summary: ev.summary,
            outputPreview: ev.outputPreview ?? t.outputPreview,
            durationMs: ev.durationMs,
          }
        : t
    );
    acc.timelineParts = acc.timelineParts.map((p) =>
      p.type === "tool-invocation" && p.id === ev.id
        ? {
            ...p,
            status: ev.status,
            summary: ev.summary,
            outputPreview: ev.outputPreview ?? p.outputPreview,
            durationMs: ev.durationMs,
          }
        : p
    );
    return;
  }
  const synthetic: ChatToolInvocationPart = {
    type: "tool-invocation",
    id: ev.id,
    toolName: ev.toolName,
    label: ev.toolName,
    summary: ev.summary,
    outputPreview: ev.outputPreview,
    status: ev.status,
    durationMs: ev.durationMs,
    stepIndex: ev.stepIndex ?? acc.currentStepIndex,
  };
  acc.tools = [...acc.tools, synthetic];
  acc.timelineParts = [...acc.timelineParts, synthetic];
}

function upsertTaskPlanPart(
  acc: StreamAccumulator,
  part: Extract<ChatStreamEvent, { type: "task-plan" }>["part"]
): void {
  const idx = acc.timelineParts.findIndex((p) => p.type === "task-plan");
  if (idx >= 0) {
    const next = [...acc.timelineParts];
    next[idx] = part;
    acc.timelineParts = next;
  } else {
    acc.timelineParts = [...acc.timelineParts, part];
  }
}

function upsertSubagentPart(
  acc: StreamAccumulator,
  ev: Extract<ChatStreamEvent, { type: "subagent-progress" }>
): void {
  const sub = ev.event;
  const idx = acc.timelineParts.findIndex(
    (p) => p.type === "subagent" && p.id === sub.subagentId
  );
  const nextPart = {
    type: "subagent" as const,
    id: sub.subagentId,
    batchId: sub.batchId,
    role: sub.role,
    status: sub.status,
    summary: sub.summary,
    activeTool: sub.activeTool,
    toolCalls: sub.toolCalls,
    durationMs: sub.durationMs,
    stepIndex: sub.stepIndex ?? acc.currentStepIndex,
  };
  if (idx >= 0) {
    const next = [...acc.timelineParts];
    next[idx] = nextPart;
    acc.timelineParts = next;
  } else {
    acc.timelineParts = [...acc.timelineParts, nextPart];
  }
}

function applyApprovalRequiredEvent(
  acc: StreamAccumulator,
  ev: Extract<ChatStreamEvent, { type: "approval-required" }>
): void {
  const partId = ev.approval.id;
  if (
    acc.timelineParts.some(
      (p) => p.type === "approval-prompt" && p.id === partId
    )
  ) {
    return;
  }
  acc.timelineParts = [
    ...acc.timelineParts,
    {
      type: "approval-prompt",
      id: partId,
      runId: ev.runId,
      approval: ev.approval,
      status: "pending",
      stepIndex: ev.approval.stepIndex,
    },
  ];
}

function applyUsageOrDoneEvent(
  acc: StreamAccumulator,
  ev: Extract<ChatStreamEvent, { type: "usage" | "done" }>
): void {
  if (ev.type === "done" && ev.messageId) acc.messageId = ev.messageId;
  acc.warnings = [...new Set([...acc.warnings, ...(ev.meta.warnings ?? [])])];
  acc.meta = {
    ...acc.meta,
    ...ev.meta,
    warnings: acc.warnings.length ? acc.warnings : undefined,
  };
}

export function applyStreamEvent(
  acc: StreamAccumulator,
  ev: ChatStreamEvent,
  callbacks?: StreamEventCallbacks
): void {
  switch (ev.type) {
    case "meta":
      applyMetaEvent(acc, ev, callbacks);
      break;
    case "step-start":
      acc.currentStepIndex = ev.stepIndex;
      break;
    case "reasoning-delta":
      if (acc.reasoningStartMs === null) acc.reasoningStartMs = Date.now();
      acc.reasoning += ev.text;
      appendTimelineDelta(acc, "reasoning", ev.text, ev.stepIndex);
      break;
    case "text-delta":
      if (acc.reasoningStartMs !== null && acc.reasoningDurationMs === undefined) {
        acc.reasoningDurationMs = Date.now() - acc.reasoningStartMs;
      }
      acc.content += ev.text;
      appendTimelineDelta(acc, "text", ev.text, ev.stepIndex);
      break;
    case "tool-call":
      applyToolCallEvent(acc, ev);
      break;
    case "tool-result":
      applyToolResultEvent(acc, ev);
      break;
    case "code-exec": {
      const idx = acc.codeExecs.findIndex((part) => part.id === ev.part.id);
      if (idx >= 0) {
        const nextExecs = [...acc.codeExecs];
        nextExecs[idx] = { ...nextExecs[idx], ...ev.part };
        acc.codeExecs = nextExecs;
        acc.timelineParts = acc.timelineParts.map((p) =>
          p.type === "code-execution" && p.id === ev.part.id ? { ...p, ...ev.part } : p
        );
      } else {
        acc.codeExecs = [...acc.codeExecs, ev.part];
        acc.timelineParts = [...acc.timelineParts, ev.part];
      }
      break;
    }
    case "generated-file":
      if (acc.timelineParts.some((p) => p.type === "generated-file" && p.id === ev.part.id)) break;
      acc.timelineParts = [...acc.timelineParts, ev.part];
      break;
    case "task-plan":
      upsertTaskPlanPart(acc, ev.part);
      break;
    case "source": {
      const existingIdx = acc.sources.findIndex((s) => s.url === ev.source.url);
      if (existingIdx < 0) {
        acc.sources = [...acc.sources, ev.source];
      } else {
        const next = [...acc.sources];
        next[existingIdx] = { ...next[existingIdx], ...ev.source };
        acc.sources = next;
      }
      break;
    }
    case "action-card":
      if (acc.actionCards.some((part) => part.id === ev.part.id)) break;
      acc.actionCards = [...acc.actionCards, ev.part];
      acc.timelineParts = [...acc.timelineParts, ev.part];
      break;
    case "viewer-navigate":
      callbacks?.onViewerNavigate?.(ev.unitIndex, ev.snippet, ev.reason);
      break;
    case "ui-action":
      if (ev.action.kind === "open_sandbox_preview") {
        dispatchOpenSandbox({
          entryFile: ev.action.entryFile,
          mode: "ide",
          outputTab: "preview",
        });
      } else if (ev.action.kind === "navigate_route") {
        dispatchWorkspaceNavigate({
          route: ev.action.route,
          label: ev.action.label,
        });
      }
      callbacks?.onUiAction?.(ev.action);
      break;
    case "citations":
      acc.citations = ev.citations;
      break;
    case "approval-required":
      applyApprovalRequiredEvent(acc, ev);
      break;
    case "client-tool-request": {
      const exists = acc.timelineParts.some(
        (p) => p.type === "code-execution" && p.toolCallId === ev.toolCallId
      );
      if (!exists) {
        const execPart: ChatCodeExecutionPart = {
          type: "code-execution",
          id: ev.toolCallId,
          language: "python",
          code: ev.code,
          outcome: "running",
          runId: ev.runId,
          toolCallId: ev.toolCallId,
          clientToolPending: true,
          workspaceFiles: ev.workspaceFiles,
          stepIndex: acc.currentStepIndex,
        };
        acc.codeExecs = [...acc.codeExecs, execPart];
        acc.timelineParts = [...acc.timelineParts, execPart];
      }
      break;
    }
    case "subagent-progress":
      upsertSubagentPart(acc, ev);
      break;
    case "steering-applied":
      if (!acc.timelineParts.some((p) => p.type === "steering" && p.id === ev.id)) {
        acc.timelineParts = [
          ...acc.timelineParts,
          {
            type: "steering",
            id: ev.id,
            text: ev.text,
            stepIndex: ev.stepIndex ?? acc.currentStepIndex,
          },
        ];
      }
      break;
    case "context-budget":
      acc.meta = { ...acc.meta, contextBudget: ev.budget };
      break;
    case "warning":
      if (!acc.warnings.includes(ev.message)) {
        acc.warnings = [...acc.warnings, ev.message];
        acc.meta = { ...acc.meta, warnings: acc.warnings };
      }
      break;
    case "error":
      acc.error = ev.message;
      break;
    case "usage":
    case "done":
      applyUsageOrDoneEvent(acc, ev);
      break;
  }
}

export function buildAccumulatorParts(acc: StreamAccumulator): ChatMessagePart[] {
  const parts: ChatMessagePart[] = acc.timelineParts.map((part) => {
    if (part.type === "reasoning" && part.durationMs === undefined && acc.reasoningDurationMs !== undefined) {
      return { ...part, durationMs: acc.reasoningDurationMs };
    }
    return part;
  });
  if (acc.sources.length > 0 || acc.searchQueries.length > 0) {
    parts.push({
      type: "sources",
      sources: acc.sources,
      searchQueries:
        acc.searchQueries.length > 0 ? acc.searchQueries : undefined,
    });
  }
  return parts;
}

export async function consumeChatEventStream(
  res: Response,
  onEvent: (ev: ChatStreamEvent) => void,
  signal?: AbortSignal
): Promise<void> {
  signal?.throwIfAborted();
  if (!res.body) return;
  const reader = res.body.getReader();
  const cancel = () => { void reader.cancel().catch(() => {}); };
  signal?.addEventListener("abort", cancel, { once: true });
  const decoder = new TextDecoder();
  let buffer = "";
  const dispatch = (line: string) => {
    signal?.throwIfAborted();
    if (!line.trim()) return;
    const event = JSON.parse(line) as ChatStreamEvent;
    if (!event || typeof event.type !== "string") throw new SyntaxError("Invalid chat event");
    onEvent(event);
  };
  try {
    while (true) {
      const { done, value } = await reader.read();
      if (done) break;
      buffer += decoder.decode(value, { stream: true });
      const lines = buffer.split("\n");
      buffer = lines.pop() ?? "";
      for (const line of lines) dispatch(line);
    }
    dispatch(buffer + decoder.decode());
  } catch (error) { cancel(); throw error; } finally {
    signal?.removeEventListener("abort", cancel);
    reader.releaseLock();
  }
}
