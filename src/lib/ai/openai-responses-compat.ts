import {
  DEFAULT_CODEX_COMPAT_USER_AGENT,
  isClientNotAllowedError,
} from "./provider-request-fetch";

const DEFAULT_RESPONSES_INSTRUCTIONS = "You are a helpful assistant.";

const CODEX_INCOMPATIBLE_OPTIONAL_PARAMS = [
  "max_output_tokens",
  "max_tokens",
  "max_completion_tokens",
  "temperature",
  "top_p",
  "frequency_penalty",
  "presence_penalty",
  "seed",
  "stop",
  "metadata",
  "user",
] as const;

type JsonRecord = Record<string, unknown>;

function isRecord(value: unknown): value is JsonRecord {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

function isStreamRequiredError(responseText: string): boolean {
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

function isOpaqueUpstreamBadRequest(responseText: string): boolean {
  const lower = responseText.toLowerCase();
  if (
    lower.includes("invalid_api_key") ||
    lower.includes("invalid api key") ||
    lower.includes("model_not_found") ||
    lower.includes("does not exist") ||
    lower.includes("context_length_exceeded") ||
    lower.includes("insufficient_quota") ||
    lower.includes("rate_limit")
  ) {
    return false;
  }
  return (
    lower.includes("upstream request failed") ||
    lower.includes("upstream_error") ||
    lower.includes("bad_response_status_code") ||
    lower.includes("upstream error") ||
    lower.trim().length === 0
  );
}

export function stripCodexIncompatibleParams(rawBody: string): string | null {
  let parsed: unknown;
  try {
    parsed = JSON.parse(rawBody);
  } catch {
    return null;
  }
  if (!isRecord(parsed)) return null;
  const next: JsonRecord = { ...parsed };
  let removed = false;
  for (const key of CODEX_INCOMPATIBLE_OPTIONAL_PARAMS) {
    if (key in next) {
      delete next[key];
      removed = true;
    }
  }
  return removed ? JSON.stringify(next) : null;
}

async function readResponseTextSafely(response: Response): Promise<string> {
  try {
    return (await response.clone().text()).slice(0, 4096);
  } catch {
    return "";
  }
}

function extractMessageText(content: unknown): string {
  if (typeof content === "string") return content;
  if (!Array.isArray(content)) return "";
  return content
    .map((part) => {
      if (typeof part === "string") return part;
      if (isRecord(part) && typeof part.text === "string") return part.text;
      return "";
    })
    .filter(Boolean)
    .join("\n");
}

function isSystemTextMessage(item: unknown): item is JsonRecord {
  if (!isRecord(item)) return false;
  const type = item.type;
  if (type !== undefined && type !== "message") return false;
  return (
    (item.role === "system" || item.role === "developer") &&
    item.content !== undefined
  );
}

/**
 * Some custom Responses gateways only forward `instructions` and silently drop
 * system/developer messages placed inside `input`, require stateless requests
 * with non-empty `instructions`, and reject `previous_response_id`. Normalize
 * those fields while keeping the rest of the OpenAI Responses request untouched.
 */
export function rewriteOpenAiResponsesRequestBody(rawBody: string): string {
  let parsed: unknown;
  try {
    parsed = JSON.parse(rawBody);
  } catch {
    return rawBody;
  }
  if (!isRecord(parsed)) return rawBody;

  const body: JsonRecord = { ...parsed };
  delete body.previous_response_id;
  body.store = false;

  if (Array.isArray(body.input)) {
    const systemTexts: string[] = [];
    const remainingInput: unknown[] = [];

    for (const item of body.input) {
      if (!isSystemTextMessage(item)) {
        remainingInput.push(item);
        continue;
      }
      const text = extractMessageText(item.content);
      if (text) systemTexts.push(text);
    }

    if (systemTexts.length > 0) {
      if (remainingInput.length === 0) {
        // The gateway needs at least one non-system input item; degrade a
        // system-only payload to a user message instead of sending empty input.
        body.input = [
          {
            role: "user",
            content: systemTexts.map((text) => ({
              type: "input_text",
              text,
            })),
          },
        ];
      } else {
        body.input = remainingInput;
        const existingInstructions =
          typeof body.instructions === "string" ? body.instructions.trim() : "";
        body.instructions = [existingInstructions, ...systemTexts]
          .filter(Boolean)
          .join("\n\n");
      }
    } else {
      body.input = remainingInput;
    }
  }

  if (
    typeof body.instructions !== "string" ||
    body.instructions.trim().length === 0
  ) {
    body.instructions = DEFAULT_RESPONSES_INSTRUCTIONS;
  }

  return JSON.stringify(body);
}

export function getCaseInsensitiveHeader(
  headers: Record<string, string>,
  name: string
): string | undefined {
  const target = name.toLowerCase();
  for (const [key, value] of Object.entries(headers)) {
    if (key.toLowerCase() === target) return value;
  }
  return undefined;
}

function isNonStreamingJsonBody(rawBody: string): boolean {
  try {
    const parsed: unknown = JSON.parse(rawBody);
    return isRecord(parsed) && parsed.stream !== true;
  } catch {
    return false;
  }
}

function withStreamEnabled(rawBody: string): string | null {
  try {
    const parsed: unknown = JSON.parse(rawBody);
    if (!isRecord(parsed)) return null;
    return JSON.stringify({ ...parsed, stream: true });
  } catch {
    return null;
  }
}

/**
 * Converts an OpenAI Responses SSE stream into a single JSON `Response` object
 * so non-streaming callers (`generateText`, connection tests, structured tasks)
 * work transparently against stream-only Responses relays (e.g. Codex/sub2api).
 */
export async function collectResponsesSseAsJson(
  sseResponse: Response
): Promise<Response> {
  const rawSse = await sseResponse.text();
  const trimmedRaw = rawSse.trim();
  if (trimmedRaw.startsWith("{")) {
    try {
      JSON.parse(trimmedRaw);
      return new Response(trimmedRaw, {
        status: 200,
        headers: { "content-type": "application/json" },
      });
    } catch {
      // Not plain JSON; proceed with SSE parsing
    }
  }
  let completedResponse: JsonRecord | null = null;
  let baseResponse: JsonRecord = {
    id: `resp_${Date.now()}`,
    object: "response",
    created_at: Math.floor(Date.now() / 1000),
    status: "completed",
    model: "",
    output: [],
  };
  const outputItems: unknown[] = [];
  const textDeltas: string[] = [];

  for (const rawBlock of rawSse.split(/\r?\n\r?\n/)) {
    const dataLines: string[] = [];
    for (const line of rawBlock.split(/\r?\n/)) {
      if (line.startsWith("data:")) {
        dataLines.push(line.slice(5).trimStart());
      }
    }
    if (dataLines.length === 0) continue;
    const payload = dataLines.join("\n").trim();
    if (!payload || payload === "[DONE]") continue;

    let event: unknown;
    try {
      event = JSON.parse(payload);
    } catch {
      continue;
    }
    if (!isRecord(event)) continue;

    const eventType = typeof event.type === "string" ? event.type : "";
    if (
      (eventType === "response.completed" || eventType === "response.done") &&
      isRecord(event.response)
    ) {
      completedResponse = event.response;
      continue;
    }
    if (eventType === "response.created" && isRecord(event.response)) {
      baseResponse = { ...baseResponse, ...event.response };
      continue;
    }
    if (eventType === "response.output_item.done" && isRecord(event.item)) {
      outputItems.push(event.item);
      continue;
    }
    if (
      eventType === "response.output_text.delta" &&
      typeof event.delta === "string"
    ) {
      textDeltas.push(event.delta);
    }
  }

  let finalPayload: JsonRecord;
  if (completedResponse) {
    finalPayload = completedResponse;
  } else {
    const synthesizedOutput =
      outputItems.length > 0
        ? outputItems
        : textDeltas.length > 0
          ? [
              {
                type: "message",
                id: `msg_${Date.now()}`,
                status: "completed",
                role: "assistant",
                content: [
                  {
                    type: "output_text",
                    text: textDeltas.join(""),
                    annotations: [],
                  },
                ],
              },
            ]
          : [];
    finalPayload = {
      ...baseResponse,
      status: "completed",
      output: synthesizedOutput,
    };
  }

  return new Response(JSON.stringify(finalPayload), {
    status: 200,
    headers: { "content-type": "application/json" },
  });
}

/**
 * Creates a fetch implementation for custom OpenAI Responses endpoints.
 *
 * The AI SDK appends its own suffix to User-Agent, which breaks gateways that
 * compare the first client token against an allowlist. This wrapper writes the
 * selected User-Agent exactly, applies Responses protocol normalization, and
 * bridges stream-only relays when a non-streaming call is rejected.
 */
export function createOpenAiResponsesCompatFetch(
  userAgent?: string,
  baseFetch: typeof fetch = (input, init) => globalThis.fetch(input, init)
): typeof fetch {
  const resolvedUserAgent =
    userAgent?.trim() || DEFAULT_CODEX_COMPAT_USER_AGENT;

  return async (input, init) => {
    const body =
      typeof init?.body === "string"
        ? rewriteOpenAiResponsesRequestBody(init.body)
        : init?.body;
    const fetchWithOptions = (
      userAgentValue: string,
      requestBody: BodyInit | null | undefined,
      acceptSse = false
    ) => {
      const headers = new Headers(init?.headers);
      headers.set("user-agent", userAgentValue);
      if (
        userAgentValue.toLowerCase().startsWith("codex_cli_rs") &&
        !headers.has("originator")
      ) {
        headers.set("originator", "codex_cli_rs");
      }
      if (acceptSse) {
        headers.set("accept", "text/event-stream");
      }
      return baseFetch(input, { ...init, headers, body: requestBody });
    };

    let activeUserAgent = resolvedUserAgent;
    let response = await fetchWithOptions(activeUserAgent, body);
    if (
      response.status === 403 &&
      activeUserAgent !== DEFAULT_CODEX_COMPAT_USER_AGENT &&
      typeof body === "string"
    ) {
      let responseText = "";
      try {
        responseText = await response.clone().text();
      } catch {
        responseText = "";
      }
      if (isClientNotAllowedError(responseText)) {
        activeUserAgent = DEFAULT_CODEX_COMPAT_USER_AGENT;
        response = await fetchWithOptions(activeUserAgent, body);
      }
    }

    if (
      (response.status === 400 ||
        response.status === 403 ||
        response.status === 422) &&
      typeof body === "string"
    ) {
      const errorText = await readResponseTextSafely(response);
      const nonStreaming = isNonStreamingJsonBody(body);

      if (nonStreaming && isStreamRequiredError(errorText)) {
        const streamBody = withStreamEnabled(body);
        if (streamBody) {
          let sseResponse = await fetchWithOptions(
            activeUserAgent,
            streamBody,
            true
          );
          if (sseResponse.status === 400 || sseResponse.status === 422) {
            const sseErrorText = await readResponseTextSafely(sseResponse);
            if (isOpaqueUpstreamBadRequest(sseErrorText)) {
              const strippedStreamBody =
                stripCodexIncompatibleParams(streamBody);
              if (strippedStreamBody) {
                sseResponse = await fetchWithOptions(
                  activeUserAgent,
                  strippedStreamBody,
                  true
                );
              }
            }
          }
          const contentType =
            sseResponse.headers.get("content-type")?.toLowerCase() ?? "";
          if (sseResponse.ok && !contentType.includes("application/json")) {
            return collectResponsesSseAsJson(sseResponse);
          }
          return sseResponse;
        }
      }

      if (
        (response.status === 400 || response.status === 422) &&
        isOpaqueUpstreamBadRequest(errorText)
      ) {
        if (nonStreaming) {
          const streamBody = withStreamEnabled(body);
          const fallbackBody = streamBody
            ? (stripCodexIncompatibleParams(streamBody) ?? streamBody)
            : null;
          if (fallbackBody) {
            const sseResponse = await fetchWithOptions(
              activeUserAgent,
              fallbackBody,
              true
            );
            const contentType =
              sseResponse.headers.get("content-type")?.toLowerCase() ?? "";
            if (sseResponse.ok && !contentType.includes("application/json")) {
              return collectResponsesSseAsJson(sseResponse);
            }
            return sseResponse;
          }
        } else {
          const strippedBody = stripCodexIncompatibleParams(body);
          if (strippedBody) {
            return fetchWithOptions(activeUserAgent, strippedBody, true);
          }
        }
      }
    }

    return response;
  };
}
