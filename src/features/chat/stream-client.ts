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
    case "warning":
      if (!acc.warnings.includes(ev.message)) {
        acc.warnings = [...acc.warnings, ev.message];
        acc.meta = {
          ...acc.meta,
          warnings: acc.warnings,
        };
      }
      break;
    case "usage":
      acc.meta = {
        ...acc.meta,
        ...ev.meta,
        warnings:
          ev.meta.warnings && ev.meta.warnings.length > 0
            ? ev.meta.warnings
            : acc.warnings.length > 0
              ? acc.warnings
              : undefined,
      };
      break;
    case "error":
      acc.error = ev.message;
      break;
    case "done":
      acc.meta = {
        ...acc.meta,
        ...ev.meta,
        warnings:
          ev.meta.warnings && ev.meta.warnings.length > 0
            ? ev.meta.warnings
            : acc.warnings.length > 0
              ? acc.warnings
              : undefined,
      };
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
  onEvent: (ev: ChatStreamEvent) => void
): Promise<void> {
  if (!res.body) return;
  const reader = res.body.getReader();
  const decoder = new TextDecoder();
  let buffer = "";

  while (true) {
    const { done, value } = await reader.read();
    if (done) break;
    buffer += decoder.decode(value, { stream: true });
    let nlIdx = buffer.indexOf("\n");
    while (nlIdx !== -1) {
      const line = buffer.slice(0, nlIdx).trim();
      buffer = buffer.slice(nlIdx + 1);
      if (line) {
        try {
          onEvent(JSON.parse(line) as ChatStreamEvent);
        } catch {
          // ignore non-JSON line
        }
      }
      nlIdx = buffer.indexOf("\n");
    }
  }

  const tail = buffer.trim();
  if (tail) {
    try {
      onEvent(JSON.parse(tail) as ChatStreamEvent);
    } catch {
      // ignore trailing fragment
    }
  }
}
