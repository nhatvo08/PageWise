import type { ChatStreamEvent } from "./types";

export async function consumeChatEventStream(
  res: Response,
  onEvent: (ev: ChatStreamEvent) => void,
  signal?: AbortSignal
): Promise<void> {
  signal?.throwIfAborted();
  if (!res.body) return;
  const reader = res.body.getReader();
  const cancel = () => {
    void reader.cancel().catch(() => {});
  };
  signal?.addEventListener("abort", cancel, { once: true });
  const decoder = new TextDecoder();
  let buffer = "";
  const dispatch = (line: string) => {
    signal?.throwIfAborted();
    if (!line.trim()) return;
    const event = JSON.parse(line) as ChatStreamEvent;
    if (!event || typeof event.type !== "string") {
      throw new SyntaxError("Invalid chat event");
    }
    onEvent(event);
  };
  try {
    while (true) {
      const { done, value } = await reader.read();
      if (done) break;
      buffer += decoder.decode(value, { stream: true });
      const lines = buffer.split("\n");
      buffer = lines.pop() ?? "";
      for (const line of lines) dispatch(line);
    }
    dispatch(buffer + decoder.decode());
  } catch (error) {
    cancel();
    throw error;
  } finally {
    signal?.removeEventListener("abort", cancel);
    reader.releaseLock();
  }
}
