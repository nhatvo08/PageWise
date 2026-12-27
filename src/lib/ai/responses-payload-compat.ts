import {
  buildErrorJsonResponse,
  extractSseDataPayloads,
} from "./sse-json-bridge";

export type JsonRecord = Record<string, unknown>;

export function isRecord(value: unknown): value is JsonRecord {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

export function toFiniteNumber(value: unknown, fallback: number): number {
  return typeof value === "number" && Number.isFinite(value) ? value : fallback;
}

export function normalizeUsage(rawUsage: unknown): JsonRecord | undefined {
  if (!isRecord(rawUsage)) return undefined;
  const inputTokens = toFiniteNumber(
    rawUsage.input_tokens ?? rawUsage.prompt_tokens,
    0
  );
  const outputTokens = toFiniteNumber(
    rawUsage.output_tokens ?? rawUsage.completion_tokens,
    0
  );
  const normalized: JsonRecord = {
    ...rawUsage,
    input_tokens: inputTokens,
    output_tokens: outputTokens,
  };
  if (
    rawUsage.total_tokens !== undefined &&
    typeof rawUsage.total_tokens !== "number"
  ) {
    normalized.total_tokens = inputTokens + outputTokens;
  }
  return normalized;
}

export function normalizeOutputItem(rawItem: unknown, idx: number): unknown {
  if (!isRecord(rawItem)) return rawItem;
  const type = typeof rawItem.type === "string" ? rawItem.type : "";
  if (type === "message") {
    const id =
      typeof rawItem.id === "string" && rawItem.id.trim()
        ? rawItem.id
        : `msg_${Date.now()}_${idx}`;
    const rawContent = Array.isArray(rawItem.content) ? rawItem.content : [];
    const content = rawContent.map((part) => {
      if (!isRecord(part)) {
        return { type: "output_text", text: String(part ?? ""), annotations: [] };
      }
      if (part.type === "refusal") {
        return {
          ...part,
          refusal: typeof part.refusal === "string" ? part.refusal : "",
        };
      }
      return {
        ...part,
        type: "output_text",
        text: typeof part.text === "string" ? part.text : "",
        annotations: Array.isArray(part.annotations) ? part.annotations : [],
      };
    });
    return { ...rawItem, type: "message", role: "assistant", id, content };
  }
  if (type === "function_call") {
    const callId =
      typeof rawItem.call_id === "string" && rawItem.call_id
        ? rawItem.call_id
        : typeof rawItem.id === "string" && rawItem.id
          ? rawItem.id
          : `call_${Date.now()}_${idx}`;
    const id =
      typeof rawItem.id === "string" && rawItem.id ? rawItem.id : callId;
    const args =
      typeof rawItem.arguments === "string"
        ? rawItem.arguments
        : rawItem.arguments != null
          ? JSON.stringify(rawItem.arguments)
          : "{}";
    const status =
      rawItem.status === "in_progress" ||
      rawItem.status === "completed" ||
      rawItem.status === "incomplete"
        ? rawItem.status
        : "completed";
    return {
      ...rawItem,
      type: "function_call",
      id,
      call_id: callId,
      name: typeof rawItem.name === "string" ? rawItem.name : "",
      arguments: args,
      status,
    };
  }
  if (type === "reasoning") {
    const id =
      typeof rawItem.id === "string" && rawItem.id
        ? rawItem.id
        : `rs_${Date.now()}_${idx}`;
    const summary = Array.isArray(rawItem.summary)
      ? rawItem.summary
          .filter(isRecord)
          .map((s) => ({
            type: "summary_text",
            text: typeof s.text === "string" ? s.text : "",
          }))
      : [];
    return { ...rawItem, type: "reasoning", id, summary };
  }
  return rawItem;
}

export function normalizeResponsesResponsePayload(raw: JsonRecord): JsonRecord {
  const out: JsonRecord = { ...raw };
  if (typeof out.id !== "string" || !out.id) out.id = `resp_${Date.now()}`;
  if (typeof out.created_at !== "number") {
    out.created_at = Math.floor(Date.now() / 1000);
  }
  if (Array.isArray(out.output)) {
    out.output = out.output.map((item, idx) => normalizeOutputItem(item, idx));
  }
  if (out.usage !== undefined && out.usage !== null) {
    out.usage = normalizeUsage(out.usage);
  }
  if (isRecord(out.error)) {
    out.error = {
      ...out.error,
      message:
        typeof out.error.message === "string"
          ? out.error.message
          : "Responses API error",
      type:
        typeof out.error.type === "string" && out.error.type
          ? out.error.type
          : "api_error",
      code:
        typeof out.error.code === "string" && out.error.code
          ? out.error.code
          : typeof out.error.code === "number"
            ? String(out.error.code)
            : "upstream_error",
    };
  }
  return out;
}

export function extractMessageItemText(item: JsonRecord): string {
  if (!Array.isArray(item.content)) return "";
  return item.content
    .map((part) =>
      isRecord(part) &&
      (part.type === "output_text" || part.type === "text") &&
      typeof part.text === "string"
        ? part.text
        : ""
    )
    .join("");
}

/**
 * Converts an OpenAI Responses SSE stream into a single JSON `Response` object
 * so non-streaming callers (`generateText`, connection tests, structured tasks)
 * work transparently against stream-only Responses relays (e.g. Xingchi/sub2api).
 */
export async function collectResponsesSseAsJson(
  sseResponse: Response
): Promise<Response> {
  const rawSse = await sseResponse.text();
  const trimmedRaw = rawSse.trim();
  if (trimmedRaw.startsWith("{")) {
    try {
      const parsed: unknown = JSON.parse(trimmedRaw);
      if (isRecord(parsed)) {
        if (isRecord(parsed.error) && !Array.isArray(parsed.output)) {
          return buildErrorJsonResponse(parsed.error);
        }
        return new Response(
          JSON.stringify(normalizeResponsesResponsePayload(parsed)),
          { status: 200, headers: { "content-type": "application/json" } }
        );
      }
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
  const outputItems: JsonRecord[] = [];
  const textDeltas: string[] = [];
  const functionCalls = new Map<
    number,
    { id: string; call_id: string; name: string; arguments: string }
  >();

  for (const payload of extractSseDataPayloads(rawSse)) {
    let event: unknown;
    try {
      event = JSON.parse(payload);
    } catch {
      continue;
    }
    if (!isRecord(event)) continue;

    const eventType = typeof event.type === "string" ? event.type : "";
    if (eventType === "error") {
      return buildErrorJsonResponse(
        isRecord(event.error) ? event.error : event,
        "Responses stream error"
      );
    }
    if (eventType === "response.failed") {
      const resp = isRecord(event.response) ? event.response : undefined;
      const errObj = isRecord(resp?.error)
        ? resp.error
        : isRecord(event.error)
          ? event.error
          : { message: "Upstream response failed", type: "upstream_error" };
      return buildErrorJsonResponse(errObj, "Upstream response failed");
    }
    if (
      (eventType === "response.completed" ||
        eventType === "response.done" ||
        eventType === "response.incomplete") &&
      isRecord(event.response)
    ) {
      completedResponse = event.response;
      continue;
    }
    if (
      (eventType === "response.created" ||
        eventType === "response.in_progress") &&
      isRecord(event.response)
    ) {
      baseResponse = { ...baseResponse, ...event.response };
      continue;
    }
    if (eventType === "response.output_item.added" && isRecord(event.item)) {
      if (event.item.type === "function_call") {
        const idx =
          typeof event.output_index === "number"
            ? event.output_index
            : functionCalls.size;
        const callId =
          typeof event.item.call_id === "string"
            ? event.item.call_id
            : `call_${Date.now()}_${idx}`;
        const id =
          typeof event.item.id === "string" && event.item.id
            ? event.item.id
            : callId;
        functionCalls.set(idx, {
          id,
          call_id: callId,
          name: typeof event.item.name === "string" ? event.item.name : "",
          arguments:
            typeof event.item.arguments === "string"
              ? event.item.arguments
              : "",
        });
      }
      continue;
    }
    if (
      eventType === "response.function_call_arguments.delta" &&
      typeof event.delta === "string"
    ) {
      const fc = functionCalls.get(toFiniteNumber(event.output_index, 0));
      if (fc) fc.arguments += event.delta;
      continue;
    }
    if (
      eventType === "response.function_call_arguments.done" &&
      typeof event.arguments === "string"
    ) {
      const fc = functionCalls.get(toFiniteNumber(event.output_index, 0));
      if (fc) fc.arguments = event.arguments;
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

  const buildSynthesizedOutput = (): unknown[] => {
    if (outputItems.length > 0) return outputItems;
    const synthesized: unknown[] = [];
    if (textDeltas.length > 0) {
      synthesized.push({
        type: "message",
        id: `msg_${Date.now()}`,
        status: "completed",
        role: "assistant",
        content: [
          { type: "output_text", text: textDeltas.join(""), annotations: [] },
        ],
      });
    }
    for (const [, fc] of Array.from(functionCalls.entries()).sort(
      (a, b) => a[0] - b[0]
    )) {
      synthesized.push({ type: "function_call", status: "completed", ...fc });
    }
    return synthesized;
  };

  let finalPayload: JsonRecord;
  if (completedResponse) {
    const hasCompletedOutput =
      Array.isArray(completedResponse.output) &&
      completedResponse.output.length > 0;
    finalPayload = hasCompletedOutput
      ? completedResponse
      : {
          ...baseResponse,
          ...completedResponse,
          output: buildSynthesizedOutput(),
        };
  } else {
    finalPayload = {
      ...baseResponse,
      status: "completed",
      output: buildSynthesizedOutput(),
    };
  }

  return new Response(
    JSON.stringify(normalizeResponsesResponsePayload(finalPayload)),
    { status: 200, headers: { "content-type": "application/json" } }
  );
}
