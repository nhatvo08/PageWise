import { buildErrorJsonResponse } from "./sse-json-bridge";
import { isRecord, type JsonRecord } from "./responses-payload-compat";
import {
  buildSseFromJsonResponse,
  dispatchNormalizedSseEvent,
  type ResponsesStreamState,
} from "./responses-sse-compatHelpers";

export {
  collectResponsesSseAsJson,
  normalizeResponsesResponsePayload,
} from "./responses-payload-compat";

async function tryHandleJsonContentType(response: Response): Promise<Response | null> {
  const contentType = response.headers.get("content-type")?.toLowerCase() ?? "";
  if (!contentType.includes("application/json")) return null;
  const text = await response.text();
  try {
    const parsed: unknown = JSON.parse(text);
    if (isRecord(parsed)) {
      if (isRecord(parsed.error) && !Array.isArray(parsed.output)) {
        return buildErrorJsonResponse(parsed.error);
      }
      return buildSseFromJsonResponse(parsed);
    }
  } catch {
    // fall through
  }
  return new Response(text, {
    status: response.status,
    statusText: response.statusText,
    headers: response.headers,
  });
}

function createInitialStreamState(): ResponsesStreamState {
  return {
    seq: 0,
    defaultItemId: `msg_${Date.now()}`,
    sawAnyTextDelta: false,
    sawAnyMessageAdded: false,
    itemIdsByOutputIndex: new Map<number, string>(),
    textDeltaSeenForOutputIndex: new Set<number>(),
  };
}

function processSsePayload(
  payload: string,
  state: ResponsesStreamState,
  encoder: TextEncoder,
  controller: TransformStreamDefaultController<Uint8Array>
): void {
  const trimmed = payload.trim();
  if (!trimmed) return;
  if (trimmed === "[DONE]") {
    controller.enqueue(encoder.encode("data: [DONE]\n\n"));
    return;
  }
  let parsed: unknown;
  try {
    parsed = JSON.parse(trimmed);
  } catch {
    return;
  }
  if (!isRecord(parsed)) return;

  const emit = (eventObj: JsonRecord) => {
    const type = typeof eventObj.type === "string" ? eventObj.type : "";
    const prefix = type ? `event: ${type}\n` : "";
    controller.enqueue(
      encoder.encode(`${prefix}data: ${JSON.stringify(eventObj)}\n\n`)
    );
  };

  dispatchNormalizedSseEvent(parsed, state, emit);
}

function processSseBlock(
  block: string,
  state: ResponsesStreamState,
  encoder: TextEncoder,
  controller: TransformStreamDefaultController<Uint8Array>
): void {
  const dataLines: string[] = [];
  for (const line of block.split(/\r?\n/)) {
    if (line.startsWith("data:")) {
      dataLines.push(line.slice(5).trimStart());
    }
  }
  if (dataLines.length === 0) return;
  const joined = dataLines.join("\n").trim();
  if (!joined) return;
  if (joined === "[DONE]") {
    processSsePayload(joined, state, encoder, controller);
    return;
  }
  try {
    JSON.parse(joined);
    processSsePayload(joined, state, encoder, controller);
    return;
  } catch {
    // Multiple single-newline `data:` JSON frames in one block
  }
  for (const single of dataLines) {
    processSsePayload(single, state, encoder, controller);
  }
}

/**
 * Normalizes a streaming OpenAI Responses response so relay SSE quirks never
 * break `@ai-sdk/openai`'s strict chunk schema or produce silent empty replies.
 */
export async function normalizeResponsesSseResponse(
  response: Response
): Promise<Response> {
  if (!response.ok) return response;
  const jsonResponse = await tryHandleJsonContentType(response);
  if (jsonResponse) return jsonResponse;
  if (!response.body) return response;

  const decoder = new TextDecoder();
  const encoder = new TextEncoder();
  const state = createInitialStreamState();
  let buffer = "";

  const transformed = response.body.pipeThrough(
    new TransformStream<Uint8Array, Uint8Array>({
      transform(chunk, controller) {
        buffer += decoder.decode(chunk, { stream: true });
        const parts = buffer.split(/\r?\n\r?\n/);
        buffer = parts.pop() ?? "";
        for (const part of parts) {
          processSseBlock(part, state, encoder, controller);
        }
      },
      flush(controller) {
        buffer += decoder.decode();
        if (buffer.trim()) {
          processSseBlock(buffer, state, encoder, controller);
        }
      },
    })
  );

  const nextHeaders = new Headers(response.headers);
  nextHeaders.delete("content-length");
  if (!nextHeaders.has("content-type")) {
    nextHeaders.set("content-type", "text/event-stream; charset=utf-8");
  }

  return new Response(transformed, {
    status: response.status,
    statusText: response.statusText,
    headers: nextHeaders,
  });
}
