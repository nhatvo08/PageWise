import {
  applyAnthropicSseEvent,
  applyChatSseChunk,
  buildAnthropicMessagePayload,
  buildChatCompletionPayload,
  createAnthropicSseState,
  createChatSseState,
  isRecord,
  parseDirectJsonSseFallback,
  type JsonRecord,
} from "./sse-json-bridgeHelpers";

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

function mapEmbeddedErrorToHttpStatus(errorObj: JsonRecord): number {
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

function buildDirectJsonResponseIfPresent(rawSse: string): Response | null {
  const direct = parseDirectJsonSseFallback(rawSse);
  if (!direct) return null;
  if (direct.kind === "error") return buildErrorJsonResponse(direct.error);
  return new Response(direct.raw, {
    status: 200,
    headers: { "content-type": "application/json" },
  });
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
  const direct = buildDirectJsonResponseIfPresent(rawSse);
  if (direct) return direct;

  const state = createChatSseState();
  let parsedEvents = 0;
  for (const payload of extractSseDataPayloads(rawSse)) {
    let chunk: unknown;
    try {
      chunk = JSON.parse(payload);
    } catch {
      continue;
    }
    if (!isRecord(chunk)) continue;
    parsedEvents += 1;
    const errorObj = applyChatSseChunk(chunk, state);
    if (errorObj) return buildErrorJsonResponse(errorObj);
  }
  if (parsedEvents === 0 && rawSse.trim().length > 0) {
    return buildErrorJsonResponse(
      {
        code: "invalid_upstream_response",
        message: "Upstream returned a non-SSE/non-JSON response",
      },
      "Upstream returned a non-SSE/non-JSON response"
    );
  }

  return new Response(JSON.stringify(buildChatCompletionPayload(state)), {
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
  const direct = buildDirectJsonResponseIfPresent(rawSse);
  if (direct) return direct;

  const state = createAnthropicSseState();
  let parsedEvents = 0;
  for (const payload of extractSseDataPayloads(rawSse)) {
    let event: unknown;
    try {
      event = JSON.parse(payload);
    } catch {
      continue;
    }
    if (!isRecord(event)) continue;
    parsedEvents += 1;
    const errorObj = applyAnthropicSseEvent(event, state);
    if (errorObj) return buildErrorJsonResponse(errorObj, "Anthropic stream failed");
  }
  if (parsedEvents === 0 && rawSse.trim().length > 0) {
    return buildErrorJsonResponse(
      {
        code: "invalid_upstream_response",
        message: "Upstream returned a non-SSE/non-JSON response",
      },
      "Upstream returned a non-SSE/non-JSON response"
    );
  }

  return new Response(JSON.stringify(buildAnthropicMessagePayload(state)), {
    status: 200,
    headers: { "content-type": "application/json" },
  });
}
