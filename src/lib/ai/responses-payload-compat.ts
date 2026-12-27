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

interface FunctionCallDraft {
  id: string;
  call_id: string;
  name: string;
  arguments: string;
}

interface ResponsesSseState {
  completedResponse: JsonRecord | null;
  baseResponse: JsonRecord;
  outputItems: JsonRecord[];
  textDeltas: string[];
  functionCalls: Map<number, FunctionCallDraft>;
}

function tryDirectResponsesJson(rawSse: string): Response | null {
  const trimmedRaw = rawSse.trim();
  if (!trimmedRaw.startsWith("{")) return null;
  try {
    const parsed: unknown = JSON.parse(trimmedRaw);
    if (!isRecord(parsed)) return null;
    if (isRecord(parsed.error) && !Array.isArray(parsed.output)) {
      return buildErrorJsonResponse(parsed.error);
    }
    return new Response(
      JSON.stringify(normalizeResponsesResponsePayload(parsed)),
      { status: 200, headers: { "content-type": "application/json" } }
    );
  } catch {
    return null;
  }
}

function createResponsesSseState(): ResponsesSseState {
  return {
    completedResponse: null,
    baseResponse: {
      id: `resp_${Date.now()}`,
      object: "response",
      created_at: Math.floor(Date.now() / 1000),
      status: "completed",
      model: "",
      output: [],
    },
    outputItems: [],
    textDeltas: [],
    functionCalls: new Map<number, FunctionCallDraft>(),
  };
}

function extractResponsesFailedError(event: JsonRecord): JsonRecord {
  const resp = isRecord(event.response) ? event.response : undefined;
  if (isRecord(resp?.error)) return resp.error;
  if (isRecord(event.error)) return event.error;
  return { message: "Upstream response failed", type: "upstream_error" };
}

function recordAddedFunctionCall(
  event: JsonRecord,
  functionCalls: Map<number, FunctionCallDraft>
): void {
  if (!isRecord(event.item) || event.item.type !== "function_call") return;
  const idx =
    typeof event.output_index === "number"
      ? event.output_index
      : functionCalls.size;
  const callId =
    typeof event.item.call_id === "string"
      ? event.item.call_id
      : `call_${Date.now()}_${idx}`;
  const id =
    typeof event.item.id === "string" && event.item.id ? event.item.id : callId;
  functionCalls.set(idx, {
    id,
    call_id: callId,
    name: typeof event.item.name === "string" ? event.item.name : "",
    arguments:
      typeof event.item.arguments === "string" ? event.item.arguments : "",
  });
}

const RESPONSES_EVENT_HANDLERS: Record<
  string,
  (event: JsonRecord, state: ResponsesSseState) => void
> = {
  "response.completed": (event, state) => {
    if (isRecord(event.response)) state.completedResponse = event.response;
  },
  "response.done": (event, state) => {
    if (isRecord(event.response)) state.completedResponse = event.response;
  },
  "response.incomplete": (event, state) => {
    if (isRecord(event.response)) state.completedResponse = event.response;
  },
  "response.created": (event, state) => {
    if (isRecord(event.response)) {
      state.baseResponse = { ...state.baseResponse, ...event.response };
    }
  },
  "response.in_progress": (event, state) => {
    if (isRecord(event.response)) {
      state.baseResponse = { ...state.baseResponse, ...event.response };
    }
  },
  "response.output_item.added": (event, state) => {
    recordAddedFunctionCall(event, state.functionCalls);
  },
  "response.function_call_arguments.delta": (event, state) => {
    if (typeof event.delta !== "string") return;
    const fc = state.functionCalls.get(toFiniteNumber(event.output_index, 0));
    if (fc) fc.arguments += event.delta;
  },
  "response.function_call_arguments.done": (event, state) => {
    if (typeof event.arguments !== "string") return;
    const fc = state.functionCalls.get(toFiniteNumber(event.output_index, 0));
    if (fc) fc.arguments = event.arguments;
  },
  "response.output_item.done": (event, state) => {
    if (isRecord(event.item)) state.outputItems.push(event.item);
  },
  "response.output_text.delta": (event, state) => {
    if (typeof event.delta === "string") state.textDeltas.push(event.delta);
  },
};

function applyResponsesSseEvent(
  event: JsonRecord,
  state: ResponsesSseState
): Response | null {
  const eventType = typeof event.type === "string" ? event.type : "";
  if (eventType === "error") {
    return buildErrorJsonResponse(
      isRecord(event.error) ? event.error : event,
      "Responses stream error"
    );
  }
  if (eventType === "response.failed") {
    return buildErrorJsonResponse(
      extractResponsesFailedError(event),
      "Upstream response failed"
    );
  }
  RESPONSES_EVENT_HANDLERS[eventType]?.(event, state);
  return null;
}

function buildSynthesizedResponsesOutput(state: ResponsesSseState): unknown[] {
  if (state.outputItems.length > 0) return state.outputItems;
  const synthesized: unknown[] = [];
  if (state.textDeltas.length > 0) {
    synthesized.push({
      type: "message",
      id: `msg_${Date.now()}`,
      status: "completed",
      role: "assistant",
      content: [
        { type: "output_text", text: state.textDeltas.join(""), annotations: [] },
      ],
    });
  }
  for (const [, fc] of Array.from(state.functionCalls.entries()).sort(
    (a, b) => a[0] - b[0]
  )) {
    synthesized.push({ type: "function_call", status: "completed", ...fc });
  }
  return synthesized;
}

function buildFinalResponsesPayload(state: ResponsesSseState): JsonRecord {
  if (state.completedResponse) {
    const hasCompletedOutput =
      Array.isArray(state.completedResponse.output) &&
      state.completedResponse.output.length > 0;
    return hasCompletedOutput
      ? state.completedResponse
      : {
          ...state.baseResponse,
          ...state.completedResponse,
          output: buildSynthesizedResponsesOutput(state),
        };
  }
  return {
    ...state.baseResponse,
    status: "completed",
    output: buildSynthesizedResponsesOutput(state),
  };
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
  const direct = tryDirectResponsesJson(rawSse);
  if (direct) return direct;

  const state = createResponsesSseState();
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
    const errorResponse = applyResponsesSseEvent(event, state);
    if (errorResponse) return errorResponse;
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

  return new Response(
    JSON.stringify(normalizeResponsesResponsePayload(buildFinalResponsesPayload(state))),
    { status: 200, headers: { "content-type": "application/json" } }
  );
}
