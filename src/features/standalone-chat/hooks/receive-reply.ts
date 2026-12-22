import type { Dispatch, SetStateAction } from "react";
import { consumeChatReply, type ChatMessageItem, type ChatReplySnapshot } from "@/features/chat";
import type { StandaloneMessageItem } from "../types";

interface ReplyTarget {
  assistantId: string;
  userId?: string;
  slot?: "A" | "B";
  groupId?: string;
}

function mergeReply(message: ChatMessageItem, snapshot: ChatReplySnapshot): ChatMessageItem {
  return { ...message, ...snapshot, meta: { ...message.meta, ...snapshot.meta } };
}

export async function receiveReply(
  response: Response,
  target: ReplyTarget,
  options: {
    locale: "vi" | "en";
    signal: AbortSignal;
    setMessages: Dispatch<SetStateAction<StandaloneMessageItem[]>>;
    onChunk?: () => void;
  }
) {
  if (!response.ok) {
    const data = await response.json().catch(() => null);
    throw new Error(data?.error || `HTTP ${response.status}`);
  }
  let assistantId = target.assistantId;
  return consumeChatReply(response, {
    initialId: assistantId,
    locale: options.locale,
    signal: options.signal,
    onUpdate(snapshot, userMessageId) {
      const previousId = assistantId;
      assistantId = snapshot.id;
      options.setMessages((messages) => messages.map((msg) => {
        if (msg.id === target.userId && userMessageId) return { ...msg, id: userMessageId };
        if (!target.slot) return msg.id === previousId ? mergeReply(msg, snapshot) : msg;
        if (msg.meta?.compareGroupId !== target.groupId || !msg.compareSiblings) return msg;
        const siblings = msg.compareSiblings.map((sibling) =>
          sibling.meta?.compareSlot === target.slot ? mergeReply(sibling, snapshot) : sibling
        );
        return {
          ...(target.slot === "A" ? siblings[0] : msg),
          compareSiblings: siblings,
        };
      }));
      options.onChunk?.();
    },
  });
}
