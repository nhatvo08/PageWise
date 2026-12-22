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

export function applyStreamEvent(
  acc: StreamAccumulator,
  ev: ChatStreamEvent,
  callbacks?: {
    onViewerNavigate?: (unitIndex: number, snippet?: string, reason?: string) => void;
    onUiAction?: (action: WorkspaceUiAction) => void;
    onSessionTitle?: (title: string) => void;
  }
): void {
  switch (ev.type) {
    case "meta":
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
      break;
    case "step-start":
      acc.currentStepIndex = ev.stepIndex;
      break;
    case "reasoning-delta": {
      if (acc.reasoningStartMs === null) acc.reasoningStartMs = Date.now();
      acc.reasoning += ev.text;
      const stepIdx = ev.stepIndex ?? acc.currentStepIndex;
      const last = acc.timelineParts[acc.timelineParts.length - 1];
      if (last && last.type === "reasoning" && (last.stepIndex ?? 0) === stepIdx) {
        acc.timelineParts[acc.timelineParts.length - 1] = {
          ...last,
          text: last.text + ev.text,
        };
      } else {
        acc.timelineParts = [
          ...acc.timelineParts,
          { type: "reasoning", text: ev.text, stepIndex: stepIdx },
        ];
      }
      break;
    }
    case "text-delta": {
      if (acc.reasoningStartMs !== null && acc.reasoningDurationMs === undefined) {
        acc.reasoningDurationMs = Date.now() - acc.reasoningStartMs;
      }
      acc.content += ev.text;
      const stepIdx = ev.stepIndex ?? acc.currentStepIndex;
      const last = acc.timelineParts[acc.timelineParts.length - 1];
      if (last && last.type === "text" && (last.stepIndex ?? 0) === stepIdx) {
        acc.timelineParts[acc.timelineParts.length - 1] = {
          ...last,
          text: last.text + ev.text,
        };
      } else {
        acc.timelineParts = [
          ...acc.timelineParts,
          { type: "text", text: ev.text, stepIndex: stepIdx },
        ];
      }
      break;
    }
    case "tool-call": {
      if (acc.tools.some((t) => t.id === ev.id)) break;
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
      break;
    }
    case "tool-result": {
      if (ev.status === "done" && ev.toolName.startsWith("propose_upsert_") && typeof window !== "undefined") {
        window.dispatchEvent(new Event("pagewise:plugins-changed"));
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
      } else {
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
      break;
    }
    case "code-exec":
      if (acc.codeExecs.some((part) => part.id === ev.part.id)) break;
      acc.codeExecs = [...acc.codeExecs, ev.part];
      acc.timelineParts = [...acc.timelineParts, ev.part];
      break;
    case "generated-file":
      if (
        acc.timelineParts.some(
          (p) => p.type === "generated-file" && p.id === ev.part.id
        )
      ) {
        break;
      }
      acc.timelineParts = [...acc.timelineParts, ev.part];
      break;
    case "task-plan": {
      const idx = acc.timelineParts.findIndex((p) => p.type === "task-plan");
      if (idx >= 0) {
        const next = [...acc.timelineParts];
        next[idx] = ev.part;
        acc.timelineParts = next;
      } else {
        acc.timelineParts = [...acc.timelineParts, ev.part];
      }
      break;
    }
    case "source":
      if (!acc.sources.some((s) => s.url === ev.source.url)) {
        acc.sources = [...acc.sources, ev.source];
      }
      break;
    case "action-card":
      if (acc.actionCards.some((part) => part.id === ev.part.id)) break;
      acc.actionCards = [...acc.actionCards, ev.part];
      acc.timelineParts = [...acc.timelineParts, ev.part];
      break;
    case "viewer-navigate":
      callbacks?.onViewerNavigate?.(ev.unitIndex, ev.snippet, ev.reason);
      break;
    case "ui-action":
      callbacks?.onUiAction?.(ev.action);
      break;
    case "citations":
      acc.citations = ev.citations;
      break;
    case "approval-required": {
      const partId = ev.approval.id;
      if (
        !acc.timelineParts.some(
          (p) => p.type === "approval-prompt" && p.id === partId
        )
      ) {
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
      break;
    }
    case "subagent-progress": {
      const sub = ev.event;
      const idx = acc.timelineParts.findIndex(
        (p) => p.type === "subagent" && p.id === sub.subagentId
      );
      const nextPart = {
        type: "subagent" as const,
        id: sub.subagentId,
        role: sub.role,
        status: sub.status,
        summary: sub.summary,
        stepIndex: sub.stepIndex ?? acc.currentStepIndex,
      };
      if (idx >= 0) {
        const next = [...acc.timelineParts];
        next[idx] = nextPart;
        acc.timelineParts = next;
      } else {
        acc.timelineParts = [...acc.timelineParts, nextPart];
      }
      break;
    }
    case "context-budget":
      acc.meta = {
        ...acc.meta,
        contextBudget: ev.budget,
      };
      break;
    case "warning":
      if (!acc.warnings.includes(ev.message)) {
        acc.warnings = [...acc.warnings, ev.message];
        acc.meta = {
          ...acc.meta,
          warnings: acc.warnings,
        };
      }
      break;
    case "error":
      acc.error = ev.message;
      break;
    case "usage":
    case "done": {
      if (ev.type === "done" && ev.messageId) acc.messageId = ev.messageId;
      acc.warnings = [...new Set([...acc.warnings, ...(ev.meta.warnings ?? [])])];
      acc.meta = {
        ...acc.meta,
        ...ev.meta,
        warnings: acc.warnings.length ? acc.warnings : undefined,
      };
      break;
    }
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
  } catch (error) {
    cancel();
    throw error;
  } finally {
    signal?.removeEventListener("abort", cancel);
    reader.releaseLock();
  }
}
