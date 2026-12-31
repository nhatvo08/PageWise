import type { ChatMessagePart } from "./types";

export function hasTimelineParts(parts: ChatMessagePart[]): boolean {
  return parts.some((part) =>
    (part.type === "reasoning" && Boolean(part.text.trim())) ||
    part.type === "tool-invocation" ||
    part.type === "subagent" ||
    part.type === "approval-prompt"
  );
}

// Tool traces and reasoning alone are not a usable answer.
export function hasReplyContent(content: string, parts: ChatMessagePart[]): boolean {
  return Boolean(content.trim()) || parts.some((part) =>
    part.type === "action-card" ||
    part.type === "code-execution" ||
    part.type === "generated-file" ||
    part.type === "task-plan" ||
    part.type === "approval-prompt" ||
    part.type === "ask-question" ||
    part.type === "plan-proposal"
  );
}
