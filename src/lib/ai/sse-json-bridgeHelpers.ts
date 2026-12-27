export type JsonRecord = Record<string, unknown>;

export function isRecord(value: unknown): value is JsonRecord {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

type DirectJsonResult =
  | { kind: "error"; error: JsonRecord }
  | { kind: "json"; raw: string }
  | null;

export function parseDirectJsonSseFallback(rawSse: string): DirectJsonResult {
  const trimmed = rawSse.trim();
  if (!trimmed.startsWith("{")) return null;
  try {
    const parsed: unknown = JSON.parse(trimmed);
    if (isRecord(parsed) && isRecord(parsed.error)) {
      return { kind: "error", error: parsed.error };
    }
    return { kind: "json", raw: trimmed };
  } catch {
    return null;
  }
}

interface ChatToolCallDraft {
  id: string;
  type: string;
  function: { name: string; arguments: string };
}

interface ChatSseState {
  id: string;
  created: number;
  model: string;
  finishReason: string | null;
  usage: JsonRecord | undefined;
  contentParts: string[];
  reasoningParts: string[];
  toolCallsByIndex: Map<number, ChatToolCallDraft>;
}

export function createChatSseState(): ChatSseState {
  return {
    id: `chatcmpl_${Date.now()}`,
    created: Math.floor(Date.now() / 1000),
    model: "",
    finishReason: null,
    usage: undefined,
    contentParts: [],
    reasoningParts: [],
    toolCallsByIndex: new Map<number, ChatToolCallDraft>(),
  };
}

function mergeChatToolCalls(
  rawToolCalls: unknown[],
  toolCallsByIndex: Map<number, ChatToolCallDraft>
): void {
  for (const rawTc of rawToolCalls) {
    if (!isRecord(rawTc)) continue;
    const idx = typeof rawTc.index === "number" ? rawTc.index : 0;
    const existing = toolCallsByIndex.get(idx) ?? {
      id: `call_${Date.now()}_${idx}`,
      type: "function",
      function: { name: "", arguments: "" },
    };
    if (typeof rawTc.id === "string" && rawTc.id) existing.id = rawTc.id;
    if (typeof rawTc.type === "string" && rawTc.type) existing.type = rawTc.type;
    if (isRecord(rawTc.function)) {
      if (typeof rawTc.function.name === "string") {
        existing.function.name += rawTc.function.name;
      }
      if (typeof rawTc.function.arguments === "string") {
        existing.function.arguments += rawTc.function.arguments;
      }
    }
    toolCallsByIndex.set(idx, existing);
  }
}

export function applyChatSseChunk(
  chunk: JsonRecord,
  state: ChatSseState
): JsonRecord | null {
  if (isRecord(chunk.error)) return chunk.error;
  if (typeof chunk.id === "string" && chunk.id) state.id = chunk.id;
  if (typeof chunk.created === "number") state.created = chunk.created;
  if (typeof chunk.model === "string" && chunk.model) state.model = chunk.model;
  if (isRecord(chunk.usage)) state.usage = chunk.usage;

  const choices = Array.isArray(chunk.choices) ? chunk.choices : [];
  const first = choices[0];
  if (!isRecord(first)) return null;
  if (typeof first.finish_reason === "string" && first.finish_reason) {
    state.finishReason = first.finish_reason;
  }
  const delta = isRecord(first.delta) ? first.delta : undefined;
  if (!delta) return null;
  if (typeof delta.content === "string") state.contentParts.push(delta.content);
  if (typeof delta.reasoning_content === "string") {
    state.reasoningParts.push(delta.reasoning_content);
  } else if (typeof delta.reasoning === "string") {
    state.reasoningParts.push(delta.reasoning);
  }
  if (Array.isArray(delta.tool_calls)) {
    mergeChatToolCalls(delta.tool_calls, state.toolCallsByIndex);
  }
  return null;
}

export function buildChatCompletionPayload(state: ChatSseState): JsonRecord {
  const toolCalls = Array.from(state.toolCallsByIndex.entries())
    .sort((a, b) => a[0] - b[0])
    .map(([, tc]) => tc);
  const message: JsonRecord = {
    role: "assistant",
    content:
      state.contentParts.length > 0
        ? state.contentParts.join("")
        : toolCalls.length > 0
          ? null
          : "",
  };
  if (state.reasoningParts.length > 0) {
    message.reasoning_content = state.reasoningParts.join("");
  }
  if (toolCalls.length > 0) {
    message.tool_calls = toolCalls;
  }
  return {
    id: state.id,
    object: "chat.completion",
    created: state.created,
    model: state.model,
    choices: [
      {
        index: 0,
        message,
        finish_reason:
          state.finishReason ?? (toolCalls.length > 0 ? "tool_calls" : "stop"),
      },
    ],
    ...(state.usage ? { usage: state.usage } : {}),
  };
}

interface AnthropicSseState {
  message: JsonRecord;
  blocks: Map<number, JsonRecord>;
  toolInputBuffers: Map<number, string>;
}

export function createAnthropicSseState(): AnthropicSseState {
  return {
    message: {
      id: `msg_${Date.now()}`,
      type: "message",
      role: "assistant",
      model: "",
      content: [],
      stop_reason: "end_turn",
      stop_sequence: null,
      usage: { input_tokens: 0, output_tokens: 0 },
    },
    blocks: new Map<number, JsonRecord>(),
    toolInputBuffers: new Map<number, string>(),
  };
}

function applyAnthropicDelta(
  event: JsonRecord,
  state: AnthropicSseState
): void {
  if (!isRecord(event.delta)) return;
  const idx = typeof event.index === "number" ? event.index : 0;
  const block = state.blocks.get(idx) ?? { type: "text", text: "" };
  const deltaType = event.delta.type;
  if (deltaType === "text_delta" && typeof event.delta.text === "string") {
    block.text = `${typeof block.text === "string" ? block.text : ""}${event.delta.text}`;
  } else if (
    deltaType === "thinking_delta" &&
    typeof event.delta.thinking === "string"
  ) {
    block.thinking = `${typeof block.thinking === "string" ? block.thinking : ""}${event.delta.thinking}`;
  } else if (
    deltaType === "signature_delta" &&
    typeof event.delta.signature === "string"
  ) {
    block.signature = `${typeof block.signature === "string" ? block.signature : ""}${event.delta.signature}`;
  } else if (
    deltaType === "input_json_delta" &&
    typeof event.delta.partial_json === "string"
  ) {
    state.toolInputBuffers.set(
      idx,
      `${state.toolInputBuffers.get(idx) ?? ""}${event.delta.partial_json}`
    );
  }
  state.blocks.set(idx, block);
}

function applyAnthropicMessageDelta(
  event: JsonRecord,
  state: AnthropicSseState
): void {
  if (isRecord(event.delta)) {
    if (event.delta.stop_reason !== undefined) {
      state.message.stop_reason = event.delta.stop_reason;
    }
    if (event.delta.stop_sequence !== undefined) {
      state.message.stop_sequence = event.delta.stop_sequence;
    }
  }
  if (isRecord(event.usage)) {
    state.message.usage = {
      ...(isRecord(state.message.usage) ? state.message.usage : {}),
      ...event.usage,
    };
  }
}

export function applyAnthropicSseEvent(
  event: JsonRecord,
  state: AnthropicSseState
): JsonRecord | null {
  const type = typeof event.type === "string" ? event.type : "";
  if (type === "error") {
    return isRecord(event.error) ? event.error : event;
  }
  if (type === "message_start" && isRecord(event.message)) {
    state.message = { ...state.message, ...event.message, content: [] };
    return null;
  }
  if (type === "content_block_start" && isRecord(event.content_block)) {
    const idx = typeof event.index === "number" ? event.index : state.blocks.size;
    state.blocks.set(idx, { ...event.content_block });
    if (event.content_block.type === "tool_use") {
      state.toolInputBuffers.set(idx, "");
    }
    return null;
  }
  if (type === "content_block_delta") {
    applyAnthropicDelta(event, state);
    return null;
  }
  if (type === "message_delta") {
    applyAnthropicMessageDelta(event, state);
  }
  return null;
}

export function buildAnthropicMessagePayload(
  state: AnthropicSseState
): JsonRecord {
  const content = Array.from(state.blocks.entries())
    .sort((a, b) => a[0] - b[0])
    .map(([idx, block]) => {
      if (block.type === "tool_use") {
        const rawJson = state.toolInputBuffers.get(idx)?.trim();
        if (rawJson) {
          try {
            return { ...block, input: JSON.parse(rawJson) };
          } catch {
            return block;
          }
        }
      }
      return block;
    });
  return { ...state.message, content };
}
