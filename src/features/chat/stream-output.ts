import { DsmlTextStreamFilter } from "./dsml";
import type { StreamProgress } from "./stream-progress";
import type { ChatStreamEvent } from "./types";

// Only publish the last successful write per id. A subsequent interruption
// must not discard a complete artifact while the model is writing its recap.
export function appendStudioResults(
  text: string,
  progress: StreamProgress,
  appendText: (delta: string, stepIndex: number) => void,
  events: ChatStreamEvent[],
) {
  for (const fence of progress.artifactFences.values()) {
    if (text.includes(fence)) continue;
    const delta = (text.trim() ? "\n\n" : "") + fence;
    text += delta;
    appendText(delta, progress.currentStepIndex);
    events.push({ type: "text-delta", text: delta, stepIndex: progress.currentStepIndex });
  }
  return text;
}

export function plainTextBody(
  body: ReadableStream<Uint8Array>,
  finish: Promise<void>,
  progress: StreamProgress,
  events: ChatStreamEvent[],
  filtered: boolean,
  cleanup: () => void,
) {
  const reader = body.getReader();
  const decoder = new TextDecoder();
  const encoder = new TextEncoder();
  const filter = new DsmlTextStreamFilter();
  let cancelled = false;
  return new ReadableStream<Uint8Array>({
    async start(controller) {
      const emit = (text: string) => {
        if (text && !cancelled) controller.enqueue(encoder.encode(text));
      };
      try {
        while (!cancelled) {
          const { done, value } = await reader.read();
          if (done) break;
          if (!filtered) filter.push(decoder.decode(value, { stream: true }), emit);
        }
        if (!filtered) {
          filter.push(decoder.decode(), emit);
          filter.flush(emit);
        }
        if (!progress.streamErrored) {
          await Promise.race([finish, new Promise<void>(resolve => {
            const timer = setTimeout(resolve, 3000);
            timer.unref?.();
          })]);
        }
        if (progress.streamErrored && !progress.assistantPersisted) cleanup();
        if (filtered) emit(progress.finalTextResolved);
        else for (const event of events) if (event.type === "text-delta") emit(event.text);
        if (!cancelled) controller.close();
      } catch (error) {
        if (!progress.assistantPersisted) cleanup();
        if (!cancelled) controller.error(error);
      } finally {
        reader.releaseLock();
      }
    },
    cancel() {
      cancelled = true;
      return reader.cancel().catch(() => {});
    },
  });
}
