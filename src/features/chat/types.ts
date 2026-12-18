import type { ReasoningEffortOption } from "@/lib/ai/provider-options";
import type { ModelCapabilities } from "@/lib/ai/model-capabilities";
import type { NoteAction, NoteActionResult } from "./note-actions";
import type { HighlightColor, TutorMode } from "@/contracts";

export interface ChatRuntimeOptions {
  webSearch?: boolean;
  urlContext?: boolean;
  codeExecution?: boolean;
  agenticTools?: boolean;
  followPage?: boolean;
  autoPageVision?: boolean;
  reasoningEffort?: ReasoningEffortOption;
  thinkingBudget?: number | null;
  temperature?: number | null;
  maxTokens?: number | null;
}

export const DEFAULT_CHAT_RUNTIME_OPTIONS: Required<
  Pick<
    ChatRuntimeOptions,
    | "webSearch"
    | "urlContext"
    | "codeExecution"
    | "agenticTools"
    | "followPage"
    | "autoPageVision"
    | "reasoningEffort"
  >
> & {
  thinkingBudget: number | null;
  temperature: number | null;
  maxTokens: number | null;
} = {
  webSearch: false,
  urlContext: false,
  codeExecution: false,
  agenticTools: true,
  followPage: true,
  autoPageVision: false,
  reasoningEffort: "auto",
  thinkingBudget: null,
  temperature: null,
  maxTokens: null,
};

export interface PinnedContextItem {
  id: string;
  kind: "unit" | "toc" | "note" | "highlight";
  label: string;
  unitIndex?: number;
  endUnitIndex?: number;
  refId?: string;
}

export interface ChatAttachmentItem {
  id: string;
  name: string;
  mediaType: string;
  size: number;
  url: string;
  kind: "image" | "pdf" | "audio" | "document";
}

export interface ChatWebSource {
  id: string;
  url: string;
  title: string;
  snippet?: string;
}

export interface ChatCodeExecutionPart {
  type: "code-execution";
  id: string;
  language: string;
  code: string;
  stdout?: string;
  stderr?: string;
  outcome?: "ok" | "error" | "running";
}

export interface ChatToolInvocationPart {
  type: "tool-invocation";
  id: string;
  toolName: string;
  label: string;
  args?: Record<string, unknown>;
  summary?: string;
  status: "running" | "done" | "error";
  durationMs?: number;
}

export type ChatActionCardData =
  | NoteAction
    | {
      kind: "create_flashcards";
      /** Target document for standalone chats that are not bound to a document session. */
      documentId?: string;
      cards: Array<{
        front: string;
        back: string;
        unitIndex: number;
        cardType?: "qa" | "cloze";
      }>;
    }
  | {
      kind: "create_bookmark";
      unitIndex: number;
      title: string;
      note?: string;
    }
  | {
      kind: "create_highlight";
      unitIndex: number;
      exactQuote: string;
      color?: HighlightColor;
      note?: string;
    };

export interface ChatActionCardPart {
  type: "action-card";
  id: string;
  data: ChatActionCardData;
  status?: "pending" | "saved" | "dismissed";
  savedTarget?: NoteActionResult;
}

export interface ChatReasoningPart {
  type: "reasoning";
  text: string;
  durationMs?: number;
}

export interface ChatSourcesPart {
  type: "sources";
  sources: ChatWebSource[];
  searchQueries?: string[];
}

export type ChatMessagePart =
  | ChatReasoningPart
  | ChatToolInvocationPart
  | ChatCodeExecutionPart
  | ChatSourcesPart
  | ChatActionCardPart;

export interface ChatMessageMeta {
  model?: string;
  providerId?: string;
  providerName?: string;
  providerType?: string;
  compareGroupId?: string;
  compareSlot?: "A" | "B";
  inputTokens?: number;
  outputTokens?: number;
  reasoningTokens?: number;
  cachedTokens?: number;
  totalTokens?: number;
  durationMs?: number;
  ttftMs?: number;
  finishReason?: string;
  warnings?: string[];
  /** Note created from this assistant reply via the "Save to note" button. */
  savedNoteId?: string;
}

export interface ChatCitation {
  unitIndex: number;
  unitLabel: string;
  heading?: string;
  snippet: string;
}

export interface ChatMessageItem {
  id: string;
  role: "user" | "assistant";
  content: string;
  contextSnippet?: string | null;
  imageDataUrl?: string | null;
  citations: ChatCitation[];
  parts?: ChatMessagePart[];
  meta?: ChatMessageMeta;
  attachments?: ChatAttachmentItem[];
  parentMessageId?: string | null;
  branchIndex?: number;
  siblingIds?: string[];
}

export interface ChatSessionItem {
  id: string;
  title: string;
  mode: TutorMode;
  customSystemPrompt?: string;
  settings?: ChatRuntimeOptions;
}

export interface ChatProviderOption {
  id: string;
  name: string;
  model: string;
  providerType?: "openai-compatible" | "openai" | "google" | "anthropic";
  temperature?: number;
  maxTokens?: number;
  isDefaultChat: boolean;
  capabilities?: ModelCapabilities;
}

export type ChatStreamEvent =
  | {
      type: "meta";
      messageId: string;
      userMessageId?: string;
      sessionTitle?: string;
      model: string;
      providerName: string;
    }
  | { type: "reasoning-delta"; text: string }
  | { type: "text-delta"; text: string }
  | {
      type: "tool-call";
      id: string;
      toolName: string;
      label: string;
      args?: Record<string, unknown>;
    }
  | {
      type: "tool-result";
      id: string;
      toolName: string;
      summary: string;
      status: "done" | "error";
      durationMs?: number;
    }
  | {
      type: "code-exec";
      part: ChatCodeExecutionPart;
    }
  | {
      type: "source";
      source: ChatWebSource;
    }
  | {
      type: "action-card";
      part: ChatActionCardPart;
    }
  | {
      type: "viewer-navigate";
      unitIndex: number;
      snippet?: string;
      reason?: string;
    }
  | {
      type: "citations";
      citations: ChatCitation[];
    }
  | {
      type: "warning";
      message: string;
    }
  | {
      type: "usage";
      meta: ChatMessageMeta;
    }
  | {
      type: "error";
      message: string;
    }
  | {
      type: "done";
      messageId: string;
      meta: ChatMessageMeta;
    };
