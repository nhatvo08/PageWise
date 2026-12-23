import type { ChatActionCardPart, ChatMessageMeta } from "./types";

export interface StreamProgress {
  artifactFences: Map<string, string>;
  firstTokenAt: number | null;
  reasoningStartedAt: number | null;
  reasoningEndedAt: number | null;
  streamErrored: boolean;
  emptyReply: boolean;
  assistantPersisted: boolean;
  timedOut: boolean;
  streamedText: string;
  reasoningText: string;
  finalTextResolved: string;
  currentStepIndex: number;
  fallback: ChatActionCardPart | null;
  latestMeta: ChatMessageMeta;
}

export interface StreamPart {
  type: string;
  id?: string;
  text?: string;
  delta?: string;
  toolCallId?: string;
  toolName?: string;
  input?: unknown;
  output?: unknown;
  result?: unknown;
  error?: unknown;
  errorText?: string;
  preliminary?: boolean;
  sourceType?: string;
  url?: string;
  title?: string;
  mediaType?: string;
  file?: { base64?: string; mediaType?: string; uint8Array?: Uint8Array };
}
