"use client";

import { memo } from "react";
import { ChatMessageBubble, type ChatMessageBubbleProps } from "./ChatMessageBubble";
import { indexConversation } from "../conversation";

type Props = Omit<ChatMessageBubbleProps, "msg" | "isLastAssistant" | "prevUserPrompt"> & {
  messages: ChatMessageBubbleProps["msg"][];
};

export const ReaderMessageList = memo(function ReaderMessageList({ messages, ...props }: Props) {
  const { previousPrompts, lastAssistant } = indexConversation(messages);
  return messages.map((msg, idx) => (
    <ChatMessageBubble
      key={msg.id}
      msg={msg}
      isLastAssistant={idx === lastAssistant}
      prevUserPrompt={previousPrompts[idx]}
      {...props}
    />
  ));
});
