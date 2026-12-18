import type {
  ChatActionCardPart,
  ChatCitation,
  ChatCodeExecutionPart,
  ChatMessageMeta,
  ChatMessagePart,
  ChatStreamEvent,
  ChatToolInvocationPart,
  ChatWebSource,
} from "./types";

export interface StreamAccumulator {
  messageId: string;
  userMessageId?: string;
  sessionTitle?: string;
  content: string;
  reasoning: string;
  reasoningStartMs: number | null;
  reasoningDurationMs?: number;
  tools: ChatToolInvocationPart[];
  codeExecs: ChatCodeExecutionPart[];
  sources: ChatWebSource[];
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
    tools: [],
    codeExecs: [],
    sources: [],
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
    onViewerNavigate?: (unitIndex: number, snippet?: string) => void;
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
    case "reasoning-delta":
      if (acc.reasoningStartMs === null) acc.reasoningStartMs = Date.now();
      acc.reasoning += ev.text;
      break;
    case "text-delta":
      if (acc.reasoningStartMs !== null && acc.reasoningDurationMs === undefined) {
        acc.reasoningDurationMs = Date.now() - acc.reasoningStartMs;
      }
      acc.content += ev.text;
      break;
    case "tool-call":
      if (acc.tools.some((t) => t.id === ev.id)) break;
      acc.tools = [
        ...acc.tools,
        {
          type: "tool-invocation",
          id: ev.id,
          toolName: ev.toolName,
          label: ev.label,
          args: ev.args,
          status: "running",
        },
      ];
      break;
    case "tool-result":
      acc.tools = acc.tools.map((t) =>
        t.id === ev.id
          ? {
              ...t,
              status: ev.status,
              summary: ev.summary,
              durationMs: ev.durationMs,
            }
          : t
      );
      break;
    case "code-exec":
      if (acc.codeExecs.some((part) => part.id === ev.part.id)) break;
      acc.codeExecs = [...acc.codeExecs, ev.part];
      break;
    case "source":
      if (!acc.sources.some((s) => s.url === ev.source.url)) {
        acc.sources = [...acc.sources, ev.source];
      }
      break;
    case "action-card":
      if (acc.actionCards.some((part) => part.id === ev.part.id)) break;
      acc.actionCards = [...acc.actionCards, ev.part];
      break;
    case "viewer-navigate":
      callbacks?.onViewerNavigate?.(ev.unitIndex, ev.snippet);
      break;
    case "citations":
      acc.citations = ev.citations;
      break;
    case "warning":
      if (!acc.warnings.includes(ev.message)) {
        acc.warnings = [...acc.warnings, ev.message];
      }
      break;
    case "usage":
      acc.meta = { ...acc.meta, ...ev.meta };
      break;
    case "error":
      acc.error = ev.message;
      break;
    case "done":
      acc.meta = { ...acc.meta, ...ev.meta };
      break;
  }
}

export function buildAccumulatorParts(acc: StreamAccumulator): ChatMessagePart[] {
  const parts: ChatMessagePart[] = [];
  if (acc.reasoning.trim()) {
    parts.push({
      type: "reasoning",
      text: acc.reasoning,
      durationMs: acc.reasoningDurationMs,
    });
  }
  for (const t of acc.tools) parts.push(t);
  for (const c of acc.codeExecs) parts.push(c);
  if (acc.sources.length > 0) {
    parts.push({
      type: "sources",
      sources: acc.sources,
    });
  }
  for (const a of acc.actionCards) parts.push(a);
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
