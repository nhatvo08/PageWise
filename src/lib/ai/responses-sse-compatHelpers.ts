import {
  extractMessageItemText,
  isRecord,
  normalizeOutputItem,
  normalizeResponsesResponsePayload,
  normalizeUsage,
  toFiniteNumber,
  type JsonRecord,
} from "./responses-payload-compat";

export interface ResponsesStreamState {
  seq: number;
  defaultItemId: string;
  sawAnyTextDelta: boolean;
  sawAnyMessageAdded: boolean;
  itemIdsByOutputIndex: Map<number, string>;
  textDeltaSeenForOutputIndex: Set<number>;
}

type SseEventEmitter = (eventObj: JsonRecord) => void;

function appendSynthesizedItemEvents(
  rawItem: unknown,
  outputIndex: number,
  events: Array<{ event: string; data: JsonRecord }>
): void {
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
    return;
  }
  if (rawItem.type === "function_call") {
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
}

export function buildSseFromJsonResponse(jsonPayload: JsonRecord): Response {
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
    appendSynthesizedItemEvents(rawItem, outputIndex, events);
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

function ensureMessageAdded(
  state: ResponsesStreamState,
  emit: SseEventEmitter,
  outputIndex: number,
  itemId: string
): void {
  if (state.sawAnyMessageAdded) return;
  state.sawAnyMessageAdded = true;
  state.itemIdsByOutputIndex.set(outputIndex, itemId);
  emit({
    type: "response.output_item.added",
    output_index: outputIndex,
    item: { type: "message", id: itemId },
  });
}

function handleLifecycleEvent(
  event: JsonRecord,
  type: string,
  emit: SseEventEmitter
): void {
  const resp = isRecord(event.response) ? event.response : {};
  emit({
    ...event,
    type,
    response: {
      ...resp,
      id: typeof resp.id === "string" && resp.id ? resp.id : `resp_${Date.now()}`,
      created_at: toFiniteNumber(resp.created_at, Math.floor(Date.now() / 1000)),
      model: typeof resp.model === "string" ? resp.model : "",
    },
  });
}

function handleOutputItemAdded(
  event: JsonRecord,
  state: ResponsesStreamState,
  emit: SseEventEmitter
): void {
  if (!isRecord(event.item)) {
    emit(event);
    return;
  }
  const outputIndex = toFiniteNumber(event.output_index, 0);
  const item = normalizeOutputItem(event.item, outputIndex) as JsonRecord;
  if (typeof item.id === "string") {
    state.itemIdsByOutputIndex.set(outputIndex, item.id);
    if (item.type === "message") {
      state.defaultItemId = item.id;
      state.sawAnyMessageAdded = true;
    }
  }
  emit({ ...event, output_index: outputIndex, item });
}

function handleOutputTextDelta(
  event: JsonRecord,
  state: ResponsesStreamState,
  emit: SseEventEmitter
): void {
  const outputIndex = toFiniteNumber(event.output_index, 0);
  const itemId =
    typeof event.item_id === "string" && event.item_id
      ? event.item_id
      : state.itemIdsByOutputIndex.get(outputIndex) ?? state.defaultItemId;
  ensureMessageAdded(state, emit, outputIndex, itemId);
  state.sawAnyTextDelta = true;
  state.textDeltaSeenForOutputIndex.add(outputIndex);
  emit({
    ...event,
    item_id: itemId,
    output_index: outputIndex,
    delta: typeof event.delta === "string" ? event.delta : "",
  });
}

function handleReasoningSummaryEvent(
  event: JsonRecord,
  type: string,
  state: ResponsesStreamState,
  emit: SseEventEmitter
): void {
  const outputIndex = toFiniteNumber(event.output_index, 0);
  const itemId =
    typeof event.item_id === "string" && event.item_id
      ? event.item_id
      : state.itemIdsByOutputIndex.get(outputIndex) ?? `rs_${Date.now()}`;
  emit({
    ...event,
    item_id: itemId,
    output_index: outputIndex,
    summary_index: toFiniteNumber(event.summary_index, 0),
    ...(type === "response.reasoning_summary_text.delta"
      ? { delta: typeof event.delta === "string" ? event.delta : "" }
      : {}),
  });
}

function handleOutputItemDone(
  event: JsonRecord,
  state: ResponsesStreamState,
  emit: SseEventEmitter
): void {
  if (!isRecord(event.item)) {
    emit(event);
    return;
  }
  const outputIndex = toFiniteNumber(event.output_index, 0);
  const item = normalizeOutputItem(event.item, outputIndex) as JsonRecord;
  if (item.type === "message") {
    const itemId = String(item.id ?? state.defaultItemId);
    const text = extractMessageItemText(item);
    if (text && !state.textDeltaSeenForOutputIndex.has(outputIndex)) {
      ensureMessageAdded(state, emit, outputIndex, itemId);
      state.sawAnyTextDelta = true;
      state.textDeltaSeenForOutputIndex.add(outputIndex);
      emit({
        type: "response.output_text.delta",
        item_id: itemId,
        output_index: outputIndex,
        delta: text,
      });
    }
  }
  emit({ ...event, output_index: outputIndex, item });
}

function handleResponseFailed(
  event: JsonRecord,
  state: ResponsesStreamState,
  emit: SseEventEmitter
): void {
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
  emit({
    ...event,
    type: "response.failed",
    sequence_number: toFiniteNumber(event.sequence_number, state.seq),
    response: {
      ...resp,
      ...(errObj ? { error: errObj } : {}),
      ...(resp.usage !== undefined ? { usage: normalizeUsage(resp.usage) } : {}),
    },
  });
}

function handleResponseCompleted(
  event: JsonRecord,
  type: string,
  state: ResponsesStreamState,
  emit: SseEventEmitter
): void {
  const resp = isRecord(event.response) ? event.response : {};
  if (!state.sawAnyTextDelta && Array.isArray(resp.output)) {
    resp.output.forEach((rawItem: unknown, idx: number) => {
      if (!isRecord(rawItem) || rawItem.type !== "message") return;
      const text = extractMessageItemText(rawItem);
      if (!text) return;
      const itemId =
        typeof rawItem.id === "string" && rawItem.id
          ? rawItem.id
          : `msg_${Date.now()}_${idx}`;
      ensureMessageAdded(state, emit, idx, itemId);
      state.sawAnyTextDelta = true;
      emit({
        type: "response.output_text.delta",
        item_id: itemId,
        output_index: idx,
        delta: text,
      });
      emit({
        type: "response.output_item.done",
        output_index: idx,
        item: { type: "message", id: itemId },
      });
    });
  }
  emit({
    ...event,
    type,
    response: {
      ...resp,
      ...(resp.usage !== undefined ? { usage: normalizeUsage(resp.usage) } : {}),
    },
  });
}

const STREAM_EVENT_DISPATCH: Record<
  string,
  (event: JsonRecord, type: string, state: ResponsesStreamState, emit: SseEventEmitter) => void
> = {
  "response.created": (e, t, _s, emit) => handleLifecycleEvent(e, t, emit),
  "response.in_progress": (e, t, _s, emit) => handleLifecycleEvent(e, t, emit),
  "response.output_item.added": (e, _t, s, emit) => handleOutputItemAdded(e, s, emit),
  "response.output_text.delta": (e, _t, s, emit) => handleOutputTextDelta(e, s, emit),
  "response.reasoning_summary_text.delta": handleReasoningSummaryEvent,
  "response.reasoning_summary_part.added": handleReasoningSummaryEvent,
  "response.reasoning_summary_part.done": handleReasoningSummaryEvent,
  "response.output_item.done": (e, _t, s, emit) => handleOutputItemDone(e, s, emit),
  "response.failed": (e, _t, s, emit) => handleResponseFailed(e, s, emit),
  "response.completed": handleResponseCompleted,
  "response.incomplete": handleResponseCompleted,
};

export function dispatchNormalizedSseEvent(
  rawEvent: JsonRecord,
  state: ResponsesStreamState,
  emit: SseEventEmitter
): void {
  state.seq += 1;
  let event = rawEvent;
  let type = typeof event.type === "string" ? event.type : "";
  if (!type && isRecord(event.error)) type = "error";
  if (type === "response.done") {
    type = "response.completed";
    event = { ...event, type };
  }
  const handler = STREAM_EVENT_DISPATCH[type];
  if (handler) {
    handler(event, type, state, emit);
    return;
  }
  emit(event);
}
