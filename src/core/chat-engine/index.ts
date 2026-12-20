import { createRegistry } from "../registry";

/**
 * Socket 2: Unified Chat / Agent Engine contracts.
 * Shared across Reader Chat, Standalone Chat, and Course Chat.
 */

export type ChatSurface = "reader" | "standalone" | "course";
export type ChatRunStatus = "running" | "done" | "error" | "aborted";

export interface ChatRunSummaryContract {
  runId: string;
  sessionId: string;
  surface?: ChatSurface;
  assistantId: string;
  userMessageId?: string;
  compareGroupId?: string;
  compareSlot?: "A" | "B";
  providerId?: string;
  providerName?: string;
  model?: string;
  startedAt: number;
  status: ChatRunStatus;
}

export interface ChatEngineAdapter<
  TInput = Record<string, unknown>,
  TOutput = Response,
> {
  readonly id: string;
  readonly surface: ChatSurface;
  readonly description: string;
  run: (input: TInput, signal?: AbortSignal) => Promise<TOutput>;
}

export interface RecoveredToolCall {
  name: string;
  args: Record<string, unknown>;
  raw?: string;
}

export interface ToolCallRecoveryHook {
  readonly id: string;
  readonly priority?: number;
  /** Detect and extract fallback tool calls (e.g. DSML / XML fenced calls) from plain text. */
  extract: (text: string) => {
    calls: RecoveredToolCall[];
    cleanedText: string;
  };
}

export const chatEngineRegistry =
  createRegistry<ChatEngineAdapter>("chat-engines");
export const toolCallRecoveryRegistry =
  createRegistry<ToolCallRecoveryHook>("tool-call-recovery");
