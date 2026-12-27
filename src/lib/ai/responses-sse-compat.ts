import { buildErrorJsonResponse } from "./sse-json-bridge";
import {
  extractMessageItemText,
  isRecord,
  normalizeOutputItem,
  normalizeResponsesResponsePayload,
  normalizeUsage,
  toFiniteNumber,
  type JsonRecord,
} from "./responses-payload-compat";

export {
  collectResponsesSseAsJson,
  normalizeResponsesResponsePayload,
} from "./responses-payload-compat";

function buildSseFromJsonResponse(jsonPayload: JsonRecord): Response {
  const normalized = normalizeResponsesResponsePayload(jsonPayload);
  const events: Array<{ event: string; data: JsonRecord }> = [];
  const respId = String(normalized.id ?? `resp_${Date.now()}`);
  const createdAt = toFiniteNumber(
    normalized.created_at,
    Math.floor(Date.now() / 1000)
  );
  const model = typeof normalized.model === "string" ? normalized.model : "";

  events.push({
    event: "response.created",
    data: {
      type: "response.created",
      response: { id: respId, created_at: createdAt, model },
    },
  });

  const output = Array.isArray(normalized.output) ? normalized.output : [];
  output.forEach((rawItem, outputIndex) => {
    if (!isRecord(rawItem)) return;
    if (rawItem.type === "message") {
      const itemId = String(rawItem.id ?? `msg_${Date.now()}_${outputIndex}`);
      events.push({
        event: "response.output_item.added",
        data: {
          type: "response.output_item.added",
          output_index: outputIndex,
          item: { type: "message", id: itemId },
        },
      });
      const text = extractMessageItemText(rawItem);
      if (text) {
        events.push({
          event: "response.output_text.delta",
          data: {
            type: "response.output_text.delta",
            item_id: itemId,
            output_index: outputIndex,
            delta: text,
          },
        });
      }
      events.push({
        event: "response.output_item.done",
        data: {
          type: "response.output_item.done",
          output_index: outputIndex,
          item: { type: "message", id: itemId },
        },
      });
    } else if (rawItem.type === "function_call") {
      events.push({
        event: "response.output_item.added",
        data: {
          type: "response.output_item.added",
          output_index: outputIndex,
          item: { ...rawItem, arguments: "" },
        },
      });
      if (typeof rawItem.arguments === "string" && rawItem.arguments) {
        events.push({
          event: "response.function_call_arguments.delta",
          data: {
            type: "response.function_call_arguments.delta",
            item_id: String(rawItem.id),
            output_index: outputIndex,
            delta: rawItem.arguments,
          },
        });
      }
      events.push({
        event: "response.output_item.done",
        data: {
          type: "response.output_item.done",
          output_index: outputIndex,
          item: rawItem,
        },
      });
    }
  });

  events.push({
    event: "response.completed",
    data: { type: "response.completed", response: normalized },
  });

  const body = events
    .map((e) => `event: ${e.event}\ndata: ${JSON.stringify(e.data)}\n\n`)
    .join("");
  return new Response(body, {
    status: 200,
    headers: { "content-type": "text/event-stream; charset=utf-8" },
  });
}

/**
 * Normalizes a streaming OpenAI Responses response so relay SSE quirks never
 * break `@ai-sdk/openai`'s strict chunk schema or produce silent empty replies.
 */
export async function normalizeResponsesSseResponse(
  response: Response
): Promise<Response> {
  if (!response.ok) return response;
  const contentType = response.headers.get("content-type")?.toLowerCase() ?? "";
  if (contentType.includes("application/json")) {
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

  if (!response.body) return response;

  const decoder = new TextDecoder();
  const encoder = new TextEncoder();
  let buffer = "";
  let seq = 0;
  let defaultItemId = `msg_${Date.now()}`;
  let sawAnyTextDelta = false;
  let sawAnyMessageAdded = false;
  const itemIdsByOutputIndex = new Map<number, string>();
  const textDeltaSeenForOutputIndex = new Set<number>();

  const emitEvent = (
    controller: TransformStreamDefaultController<Uint8Array>,
    eventObj: JsonRecord
  ) => {
    const type = typeof eventObj.type === "string" ? eventObj.type : "";
    const prefix = type ? `event: ${type}\n` : "";
    controller.enqueue(
      encoder.encode(`${prefix}data: ${JSON.stringify(eventObj)}\n\n`)
    );
  };

  const ensureMessageAdded = (
    controller: TransformStreamDefaultController<Uint8Array>,
    outputIndex: number,
    itemId: string
  ) => {
    if (sawAnyMessageAdded) return;
    sawAnyMessageAdded = true;
    itemIdsByOutputIndex.set(outputIndex, itemId);
    emitEvent(controller, {
      type: "response.output_item.added",
      output_index: outputIndex,
      item: { type: "message", id: itemId },
    });
  };

  const processDataPayload = (
    payload: string,
    controller: TransformStreamDefaultController<Uint8Array>
  ) => {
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

    seq += 1;
    let event: JsonRecord = parsed;
    let type = typeof event.type === "string" ? event.type : "";
    if (!type && isRecord(event.error)) type = "error";
    if (type === "response.done") {
      type = "response.completed";
      event = { ...event, type };
    }

    if (type === "response.created" || type === "response.in_progress") {
      const resp = isRecord(event.response) ? event.response : {};
      emitEvent(controller, {
        ...event,
        type,
        response: {
          ...resp,
          id:
            typeof resp.id === "string" && resp.id
              ? resp.id
              : `resp_${Date.now()}`,
          created_at: toFiniteNumber(
            resp.created_at,
            Math.floor(Date.now() / 1000)
          ),
          model: typeof resp.model === "string" ? resp.model : "",
        },
      });
      return;
    }

    if (type === "response.output_item.added" && isRecord(event.item)) {
      const outputIndex = toFiniteNumber(event.output_index, 0);
      const item = normalizeOutputItem(event.item, outputIndex) as JsonRecord;
      if (typeof item.id === "string") {
        itemIdsByOutputIndex.set(outputIndex, item.id);
        if (item.type === "message") {
          defaultItemId = item.id;
          sawAnyMessageAdded = true;
        }
      }
      emitEvent(controller, { ...event, output_index: outputIndex, item });
      return;
    }

    if (type === "response.output_text.delta") {
      const outputIndex = toFiniteNumber(event.output_index, 0);
      const itemId =
        typeof event.item_id === "string" && event.item_id
          ? event.item_id
          : itemIdsByOutputIndex.get(outputIndex) ?? defaultItemId;
      ensureMessageAdded(controller, outputIndex, itemId);
      sawAnyTextDelta = true;
      textDeltaSeenForOutputIndex.add(outputIndex);
      emitEvent(controller, {
        ...event,
        item_id: itemId,
        output_index: outputIndex,
        delta: typeof event.delta === "string" ? event.delta : "",
      });
      return;
    }

    if (
      type === "response.reasoning_summary_text.delta" ||
      type === "response.reasoning_summary_part.added" ||
      type === "response.reasoning_summary_part.done"
    ) {
      const outputIndex = toFiniteNumber(event.output_index, 0);
      const itemId =
        typeof event.item_id === "string" && event.item_id
          ? event.item_id
          : itemIdsByOutputIndex.get(outputIndex) ?? `rs_${Date.now()}`;
      emitEvent(controller, {
        ...event,
        item_id: itemId,
        output_index: outputIndex,
        summary_index: toFiniteNumber(event.summary_index, 0),
        ...(type === "response.reasoning_summary_text.delta"
          ? { delta: typeof event.delta === "string" ? event.delta : "" }
          : {}),
      });
      return;
    }

    if (type === "response.output_item.done" && isRecord(event.item)) {
      const outputIndex = toFiniteNumber(event.output_index, 0);
      const item = normalizeOutputItem(event.item, outputIndex) as JsonRecord;
      if (item.type === "message") {
        const itemId = String(item.id ?? defaultItemId);
        const text = extractMessageItemText(item);
        if (text && !textDeltaSeenForOutputIndex.has(outputIndex)) {
          ensureMessageAdded(controller, outputIndex, itemId);
          sawAnyTextDelta = true;
          textDeltaSeenForOutputIndex.add(outputIndex);
          emitEvent(controller, {
            type: "response.output_text.delta",
            item_id: itemId,
            output_index: outputIndex,
            delta: text,
          });
        }
      }
      emitEvent(controller, { ...event, output_index: outputIndex, item });
      return;
    }

    if (type === "response.failed") {
      const resp = isRecord(event.response) ? event.response : {};
      const errObj = isRecord(resp.error)
        ? {
            ...resp.error,
            message:
              typeof resp.error.message === "string"
                ? resp.error.message
                : "Upstream response failed",
          }
        : undefined;
      emitEvent(controller, {
        ...event,
        type: "response.failed",
        sequence_number: toFiniteNumber(event.sequence_number, seq),
        response: {
          ...resp,
          ...(errObj ? { error: errObj } : {}),
          ...(resp.usage !== undefined
            ? { usage: normalizeUsage(resp.usage) }
            : {}),
        },
      });
      return;
    }

    if (type === "response.completed" || type === "response.incomplete") {
      const resp = isRecord(event.response) ? event.response : {};
      if (!sawAnyTextDelta && Array.isArray(resp.output)) {
        resp.output.forEach((rawItem: unknown, idx: number) => {
          if (!isRecord(rawItem) || rawItem.type !== "message") return;
          const text = extractMessageItemText(rawItem);
          if (!text) return;
          const itemId =
            typeof rawItem.id === "string" && rawItem.id
              ? rawItem.id
              : `msg_${Date.now()}_${idx}`;
          ensureMessageAdded(controller, idx, itemId);
          sawAnyTextDelta = true;
          emitEvent(controller, {
            type: "response.output_text.delta",
            item_id: itemId,
            output_index: idx,
            delta: text,
          });
          emitEvent(controller, {
            type: "response.output_item.done",
            output_index: idx,
            item: { type: "message", id: itemId },
          });
        });
      }
      emitEvent(controller, {
        ...event,
        type,
        response: {
          ...resp,
          ...(resp.usage !== undefined
            ? { usage: normalizeUsage(resp.usage) }
            : {}),
        },
      });
      return;
    }

    emitEvent(controller, event);
  };

  const processBlock = (
    block: string,
    controller: TransformStreamDefaultController<Uint8Array>
  ) => {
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
      processDataPayload(joined, controller);
      return;
    }
    try {
      JSON.parse(joined);
      processDataPayload(joined, controller);
      return;
    } catch {
      // Multiple single-newline `data:` JSON frames in one block
    }
    for (const single of dataLines) {
      processDataPayload(single, controller);
    }
  };

  const transformed = response.body.pipeThrough(
    new TransformStream<Uint8Array, Uint8Array>({
      transform(chunk, controller) {
        buffer += decoder.decode(chunk, { stream: true });
        const parts = buffer.split(/\r?\n\r?\n/);
        buffer = parts.pop() ?? "";
        for (const part of parts) processBlock(part, controller);
      },
      flush(controller) {
        buffer += decoder.decode();
        if (buffer.trim()) processBlock(buffer, controller);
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
