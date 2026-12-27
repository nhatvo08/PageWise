type JsonRecord = Record<string, unknown>;

function isRecord(value: unknown): value is JsonRecord {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

export function isStreamRequiredError(responseText: string): boolean {
  const lower = responseText.toLowerCase();
  return (
    lower.includes("batch_processing_not_allowed") ||
    lower.includes("stream=true") ||
    lower.includes("stream: true") ||
    lower.includes("stream must be set to true") ||
    lower.includes("stream must be true") ||
    lower.includes("only streaming is supported") ||
    lower.includes("must be streamed") ||
    lower.includes("streaming is required") ||
    (lower.includes("stream") && lower.includes("required")) ||
    /仅支持流式|不支持非流式|必须.*流式/.test(responseText)
  );
}

/**
 * Extracts JSON event payloads from an SSE body, tolerating both standard
 * blank-line-delimited SSE blocks and non-standard single-newline `data:` lines.
 */
export function extractSseDataPayloads(rawSse: string): string[] {
  const payloads: string[] = [];
  for (const rawBlock of rawSse.split(/\r?\n\r?\n/)) {
    const dataLines: string[] = [];
    for (const line of rawBlock.split(/\r?\n/)) {
      if (line.startsWith("data:")) {
        dataLines.push(line.slice(5).trimStart());
      }
    }
    if (dataLines.length === 0) continue;
    const joined = dataLines.join("\n").trim();
    if (!joined || joined === "[DONE]") continue;
    try {
      JSON.parse(joined);
      payloads.push(joined);
      continue;
    } catch {
      // Some relays omit blank lines between SSE events, causing multiple
      // `data: {...}` lines to appear inside a single block.
    }
    for (const single of dataLines) {
      const trimmed = single.trim();
      if (!trimmed || trimmed === "[DONE]") continue;
      payloads.push(trimmed);
    }
  }
  return payloads;
}

export function mapEmbeddedErrorToHttpStatus(errorObj: JsonRecord): number {
  const rawCode = errorObj.code ?? errorObj.status ?? errorObj.status_code;
  if (typeof rawCode === "number" && rawCode >= 400 && rawCode <= 599) {
    return rawCode;
  }
  if (typeof rawCode === "string" && /^\d{3}$/.test(rawCode.trim())) {
    const n = Number(rawCode.trim());
    if (n >= 400 && n <= 599) return n;
  }
  const text = [errorObj.code, errorObj.type, errorObj.message]
    .filter((v): v is string => typeof v === "string")
    .join(" ")
    .toLowerCase();
  if (text.includes("rate_limit") || text.includes("too_many_requests")) {
    return 429;
  }
  if (text.includes("authentication") || text.includes("invalid_api_key")) {
    return 401;
  }
  if (text.includes("permission") || text.includes("forbidden")) {
    return 403;
  }
  if (text.includes("not_found") || text.includes("model_not_found")) {
    return 404;
  }
  if (
    text.includes("invalid_request") ||
    text.includes("bad_request") ||
    text.includes("context_length")
  ) {
    return 400;
  }
  if (text.includes("timeout")) return 504;
  if (text.includes("overload") || text.includes("unavailable")) return 503;
  return 502;
}

export function buildErrorJsonResponse(
  errorObj: JsonRecord,
  fallbackMessage = "Upstream stream failed"
): Response {
  const status = mapEmbeddedErrorToHttpStatus(errorObj);
  const message =
    typeof errorObj.message === "string" && errorObj.message.trim()
      ? errorObj.message
      : fallbackMessage;
  const type =
    typeof errorObj.type === "string" && errorObj.type.trim()
      ? errorObj.type
      : status >= 500
        ? "upstream_error"
        : "api_error";
  const code =
    typeof errorObj.code === "string" || typeof errorObj.code === "number"
      ? String(errorObj.code)
      : String(status);
  return new Response(
    JSON.stringify({
      error: {
        message,
        type,
        code,
      },
    }),
    {
      status,
      headers: { "content-type": "application/json" },
    }
  );
}

/**
 * Converts an OpenAI Chat Completions SSE stream (`chat.completion.chunk`) into
 * a single `chat.completion` JSON Response so non-streaming callers work against
 * stream-only `/v1/chat/completions` relays.
 */
export async function collectChatCompletionsSseAsJson(
  sseResponse: Response
): Promise<Response> {
  const rawSse = await sseResponse.text();
  const trimmed = rawSse.trim();
  if (trimmed.startsWith("{")) {
    try {
      const parsed: unknown = JSON.parse(trimmed);
      if (isRecord(parsed) && isRecord(parsed.error)) {
        return buildErrorJsonResponse(parsed.error);
      }
      return new Response(trimmed, {
        status: 200,
        headers: { "content-type": "application/json" },
      });
    } catch {
      // proceed as SSE
    }
  }

  let id = `chatcmpl_${Date.now()}`;
  let created = Math.floor(Date.now() / 1000);
  let model = "";
  let finishReason: string | null = null;
  let usage: JsonRecord | undefined;
  const contentParts: string[] = [];
  const reasoningParts: string[] = [];
  const toolCallsByIndex = new Map<
    number,
    { id: string; type: string; function: { name: string; arguments: string } }
  >();

  for (const payload of extractSseDataPayloads(rawSse)) {
    let chunk: unknown;
    try {
      chunk = JSON.parse(payload);
    } catch {
      continue;
    }
    if (!isRecord(chunk)) continue;
    if (isRecord(chunk.error)) {
      return buildErrorJsonResponse(chunk.error);
    }
    if (typeof chunk.id === "string" && chunk.id) id = chunk.id;
    if (typeof chunk.created === "number") created = chunk.created;
    if (typeof chunk.model === "string" && chunk.model) model = chunk.model;
    if (isRecord(chunk.usage)) usage = chunk.usage;

    const choices = Array.isArray(chunk.choices) ? chunk.choices : [];
    const first = choices[0];
    if (!isRecord(first)) continue;
    if (typeof first.finish_reason === "string" && first.finish_reason) {
      finishReason = first.finish_reason;
    }
    const delta = isRecord(first.delta) ? first.delta : undefined;
    if (!delta) continue;
    if (typeof delta.content === "string") contentParts.push(delta.content);
    if (typeof delta.reasoning_content === "string") {
      reasoningParts.push(delta.reasoning_content);
    } else if (typeof delta.reasoning === "string") {
      reasoningParts.push(delta.reasoning);
    }
    if (Array.isArray(delta.tool_calls)) {
      for (const rawTc of delta.tool_calls) {
        if (!isRecord(rawTc)) continue;
        const idx = typeof rawTc.index === "number" ? rawTc.index : 0;
        const existing = toolCallsByIndex.get(idx) ?? {
          id: `call_${Date.now()}_${idx}`,
          type: "function",
          function: { name: "", arguments: "" },
        };
        if (typeof rawTc.id === "string" && rawTc.id) existing.id = rawTc.id;
        if (typeof rawTc.type === "string" && rawTc.type) {
          existing.type = rawTc.type;
        }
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
  }

  const toolCalls = Array.from(toolCallsByIndex.entries())
    .sort((a, b) => a[0] - b[0])
    .map(([, tc]) => tc);
  const message: JsonRecord = {
    role: "assistant",
    content: contentParts.length > 0 ? contentParts.join("") : toolCalls.length > 0 ? null : "",
  };
  if (reasoningParts.length > 0) {
    message.reasoning_content = reasoningParts.join("");
  }
  if (toolCalls.length > 0) {
    message.tool_calls = toolCalls;
  }

  const finalPayload: JsonRecord = {
    id,
    object: "chat.completion",
    created,
    model,
    choices: [
      {
        index: 0,
        message,
        finish_reason: finishReason ?? (toolCalls.length > 0 ? "tool_calls" : "stop"),
      },
    ],
    ...(usage ? { usage } : {}),
  };

  return new Response(JSON.stringify(finalPayload), {
    status: 200,
    headers: { "content-type": "application/json" },
  });
}

/**
 * Converts an Anthropic Messages SSE stream into a single Anthropic Message
 * JSON Response for stream-only Anthropic relays.
 */
export async function collectAnthropicSseAsJson(
  sseResponse: Response
): Promise<Response> {
  const rawSse = await sseResponse.text();
  const trimmed = rawSse.trim();
  if (trimmed.startsWith("{")) {
    try {
      const parsed: unknown = JSON.parse(trimmed);
      if (isRecord(parsed) && isRecord(parsed.error)) {
        return buildErrorJsonResponse(parsed.error);
      }
      return new Response(trimmed, {
        status: 200,
        headers: { "content-type": "application/json" },
      });
    } catch {
      // proceed as SSE
    }
  }

  let message: JsonRecord = {
    id: `msg_${Date.now()}`,
    type: "message",
    role: "assistant",
    model: "",
    content: [],
    stop_reason: "end_turn",
    stop_sequence: null,
    usage: { input_tokens: 0, output_tokens: 0 },
  };
  const blocks = new Map<number, JsonRecord>();
  const toolInputBuffers = new Map<number, string>();

  for (const payload of extractSseDataPayloads(rawSse)) {
    let event: unknown;
    try {
      event = JSON.parse(payload);
    } catch {
      continue;
    }
    if (!isRecord(event)) continue;
    const type = typeof event.type === "string" ? event.type : "";
    if (type === "error") {
      const errObj = isRecord(event.error) ? event.error : event;
      return buildErrorJsonResponse(errObj, "Anthropic stream failed");
    }
    if (type === "message_start" && isRecord(event.message)) {
      message = { ...message, ...event.message, content: [] };
      continue;
    }
    if (type === "content_block_start" && isRecord(event.content_block)) {
      const idx = typeof event.index === "number" ? event.index : blocks.size;
      blocks.set(idx, { ...event.content_block });
      if (event.content_block.type === "tool_use") {
        toolInputBuffers.set(idx, "");
      }
      continue;
    }
    if (type === "content_block_delta" && isRecord(event.delta)) {
      const idx = typeof event.index === "number" ? event.index : 0;
      const block = blocks.get(idx) ?? { type: "text", text: "" };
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
        toolInputBuffers.set(
          idx,
          `${toolInputBuffers.get(idx) ?? ""}${event.delta.partial_json}`
        );
      }
      blocks.set(idx, block);
      continue;
    }
    if (type === "message_delta") {
      if (isRecord(event.delta)) {
        if (event.delta.stop_reason !== undefined) {
          message.stop_reason = event.delta.stop_reason;
        }
        if (event.delta.stop_sequence !== undefined) {
          message.stop_sequence = event.delta.stop_sequence;
        }
      }
      if (isRecord(event.usage)) {
        message.usage = {
          ...(isRecord(message.usage) ? message.usage : {}),
          ...event.usage,
        };
      }
    }
  }

  const content = Array.from(blocks.entries())
    .sort((a, b) => a[0] - b[0])
    .map(([idx, block]) => {
      if (block.type === "tool_use") {
        const rawJson = toolInputBuffers.get(idx)?.trim();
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

  return new Response(JSON.stringify({ ...message, content }), {
    status: 200,
    headers: { "content-type": "application/json" },
  });
}
