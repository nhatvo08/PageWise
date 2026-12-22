import { createRegistry } from "../registry";

export type ChatHookEvent = "before_send" | "before_tool_call" | "after_tool_call" | "after_response";
export interface ChatHookResult {
  value: unknown;
  blocked?: string;
  confirm?: string;
}
export interface ChatHookPlugin {
  id: string;
  event: ChatHookEvent;
  priority: number;
  run(value: unknown): Promise<ChatHookResult>;
}
export const chatHookRegistry = createRegistry<ChatHookPlugin>("chat-hooks");
