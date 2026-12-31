import { createRegistry } from "../registry";

export const CHAT_HOOK_EVENTS = [
  "session_start",
  "before_send",
  "before_step",
  "before_tool_call",
  "after_tool_call",
  "pre_compact",
  "subagent_start",
  "subagent_stop",
  "on_stop",
  "after_response",
] as const;

export type ChatHookEvent = (typeof CHAT_HOOK_EVENTS)[number];

export interface ChatHookResult {
  value: unknown;
  blocked?: string;
  confirm?: string;
  /** Used by `on_stop` verification hooks to request a bounded self-correction retry. */
  continueWithFeedback?: string;
}

export interface ChatHookPlugin {
  id: string;
  event: ChatHookEvent;
  priority: number;
  run(value: unknown): Promise<ChatHookResult>;
}

export const chatHookRegistry = createRegistry<ChatHookPlugin>("chat-hooks");
