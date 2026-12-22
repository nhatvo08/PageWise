import { translations, type Locale } from "@/lib/i18n/translations";
import { hasReplyContent } from "./message-parts";
import {
  applyStreamEvent,
  buildAccumulatorParts,
  consumeChatEventStream,
  createStreamAccumulator,
} from "./stream-client";
import type { ChatCitation, ChatMessageItem } from "./types";

export type ChatReplySnapshot = Pick<ChatMessageItem, "id" | "content" | "parts" | "citations" | "meta">;

type ReplyOptions = Parameters<typeof applyStreamEvent>[2] & {
  locale: Locale;
  signal: AbortSignal;
  initialId: string;
  initialCitations?: ChatCitation[];
  onUpdate: (snapshot: ChatReplySnapshot, userMessageId?: string) => void;
};

// Each request (including each comparison slot) has its own accumulator.
// Publish immutable snapshots at most once per animation frame, plus a final flush.
export async function consumeChatReply(response: Response, options: ReplyOptions) {
  const { signal, locale, initialId, initialCitations, onUpdate } = options;
  const acc = createStreamAccumulator(initialId, initialCitations);
  let finished = false;
  let frame: number | undefined;
  const flush = () => {
    frame = undefined;
    if (signal.aborted) return;
    onUpdate({
      id: acc.messageId,
      content: acc.content,
      parts: buildAccumulatorParts(acc),
      citations: acc.citations,
      meta: { ...acc.meta },
    }, acc.userMessageId);
  };
  const schedule = () => {
    if (frame === undefined && typeof requestAnimationFrame === "function") {
      frame = requestAnimationFrame(flush);
    }
  };
  try {
    signal.throwIfAborted();
    if (response.headers.get("content-type")?.includes("text/plain") && response.body) {
      const reader = response.body.pipeThrough(new TextDecoderStream()).getReader();
      try {
        while (true) {
          const { value, done } = await reader.read();
          if (done) break;
          acc.content += value;
          schedule();
        }
        finished = true;
      } finally {
        reader.releaseLock();
      }
    } else {
      await consumeChatEventStream(response, (event) => {
        signal.throwIfAborted();
        applyStreamEvent(acc, event, options);
        if (event.type === "done") finished = true;
        schedule();
      });
    }
  } catch (error) {
    if (signal.aborted) throw error;
    acc.error ||= translations[locale].chatInterrupted;
  } finally {
    if (frame !== undefined) cancelAnimationFrame(frame);
    flush();
  }
  signal.throwIfAborted();
  const visible = hasReplyContent(acc.content, acc.timelineParts);
  if (!finished) acc.error ||= translations[locale].chatInterrupted;
  else if (!visible && acc.meta.finishReason !== "aborted") {
    acc.error ||= translations[locale].chatEmptyReply;
  }
  return { error: acc.error, visible, content: acc.content, messageId: acc.messageId };
}
