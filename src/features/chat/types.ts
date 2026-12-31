import type { ReasoningEffortOption } from "@/lib/ai/provider-options";
import type { ModelCapabilities } from "@/lib/ai/model-capabilities";
import type {
  AskQuestionAnswers,
  AskQuestionPrompt,
  AutonomyMode,
  ContextBudgetSnapshot,
  ExecutionMode,
  InteractivePlanProposal,
  PendingApprovalItem,
  SubAgentProgressEvent,
  TurnCheckpointSummary,
  WorkspaceDomainId,
} from "@/core";
import type { TutorMode } from "@/contracts";
import type { ChatActionCardPart } from "./action-card-types";
export {
  type WorkspaceProposalAction, type ChatActionCardData, type ChatActionCardPart,
} from "./action-card-types";

export interface ChatRuntimeOptions {
  webSearch?: boolean;
  urlContext?: boolean;
  codeExecution?: boolean;
  agenticTools?: boolean;
  followPage?: boolean;
  autoPageVision?: boolean;
  executionMode?: ExecutionMode;
  autonomyMode?: AutonomyMode;
  autoApproveSafeWrites?: boolean;
  alwaysAllowTools?: string[];
  deniedTools?: string[];
  disabledDomains?: WorkspaceDomainId[];
  reasoningEffort?: ReasoningEffortOption;
  thinkingBudget?: number | null;
  temperature?: number | null;
  maxTokens?: number | null;
  pinnedContexts?: PinnedContextItem[];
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

export type WorkspaceFileKind =
  | "image"
  | "pdf"
  | "audio"
  | "spreadsheet"
  | "presentation"
  | "ebook"
  | "document"
  | "code"
  | "data";

export interface WorkspaceFileMetadata {
  language?: string;
  lineCount?: number;
  pageCount?: number;
  slideCount?: number;
  sheetNames?: string[];
  rowCount?: number;
  charCount?: number;
}

export interface ChatWorkspaceFileItem {
  id: string;
  sessionId: string | null;
  projectId: string | null;
  scope: "session" | "project";
  relativePath: string;
  originalName: string;
  mediaType: string;
  kind: WorkspaceFileKind;
  size: number;
  metadata: WorkspaceFileMetadata;
  url: string;
  createdAt: number;
}

export interface ChatWebSource {
  id: string;
  url: string;
  title: string;
  snippet?: string;
  domain?: string;
  publishedDate?: string;
  author?: string;
  category?: "official" | "academic" | "docs" | "news" | "reference" | "community" | "web";
  readStatus?: "full" | "pdf" | "playwright" | "snippet";
  qualityScore?: number;
  engines?: string[];
}

export interface ChatCodeExecutionPart {
  type: "code-execution";
  id: string;
  language: string;
  code: string;
  stdout?: string;
  stderr?: string;
  outcome?: "ok" | "error" | "running";
  runId?: string;
  toolCallId?: string;
  clientToolPending?: boolean;
  images?: Array<{ name: string; dataUrl: string }>;
  workspaceFiles?: Array<{ relativePath: string; url: string; size: number }>;
  stepIndex?: number;
}

export interface ChatToolInvocationPart {
  type: "tool-invocation";
  id: string;
  toolName: string;
  label: string;
  args?: Record<string, unknown>;
  summary?: string;
  outputPreview?: string;
  status: "running" | "done" | "error";
  durationMs?: number;
  stepIndex?: number;
}

export interface ChatStudioContext {
  activeTab?: "chat" | "notes" | "flashcards" | "quiz" | "mindmap" | "coach";
  openNoteId?: string | null;
  openNoteTitle?: string | null;
}

export interface ChatReasoningPart {
  type: "reasoning";
  text: string;
  durationMs?: number;
  stepIndex?: number;
}

export interface ChatTextPart {
  type: "text";
  text: string;
  stepIndex?: number;
}

export interface ChatSourcesPart {
  type: "sources";
  sources: ChatWebSource[];
  searchQueries?: string[];
  stepIndex?: number;
}

export interface ChatGeneratedFilePart {
  type: "generated-file";
  id: string;
  fileName: string;
  storedFileName: string;
  mediaType: string;
  size: number;
  url: string;
  previewContent?: string;
  language?: string;
  stepIndex?: number;
}

export interface ChatTaskPlanStep {
  title: string;
  status: "pending" | "in_progress" | "done";
}

export interface ChatTaskPlanPart {
  type: "task-plan";
  id: string;
  title: string;
  steps: ChatTaskPlanStep[];
  stepIndex?: number;
}

export interface ChatApprovalPromptPart {
  type: "approval-prompt";
  id: string;
  runId: string;
  approval: PendingApprovalItem;
  status: "pending" | "approved" | "rejected";
  stepIndex?: number;
}

export interface ChatSubAgentPart {
  type: "subagent";
  id: string;
  batchId?: string;
  role: string;
  status: "running" | "done" | "error";
  summary?: string;
  activeTool?: string;
  toolCalls?: Array<{
    toolName: string;
    label?: string;
    status: "running" | "done" | "error";
  }>;
  durationMs?: number;
  stepIndex?: number;
}

export interface ChatSteeringPart {
  type: "steering";
  id: string;
  text: string;
  stepIndex?: number;
}

export interface ChatAskQuestionPart {
  type: "ask-question";
  id: string;
  runId: string;
  prompt: AskQuestionPrompt;
  status: "pending" | "answered" | "dismissed";
  answers?: AskQuestionAnswers;
  stepIndex?: number;
}

export interface ChatInteractivePlanPart {
  type: "plan-proposal";
  id: string;
  runId: string;
  plan: InteractivePlanProposal;
  stepIndex?: number;
}

export type ChatMessagePart =
  | ChatReasoningPart
  | ChatTextPart
  | ChatToolInvocationPart
  | ChatCodeExecutionPart
  | ChatSourcesPart
  | ChatActionCardPart
  | ChatGeneratedFilePart
  | ChatTaskPlanPart
  | ChatApprovalPromptPart
  | ChatSubAgentPart
  | ChatSteeringPart
  | ChatAskQuestionPart
  | ChatInteractivePlanPart;

export type WorkspaceUiAction =
  | {
      kind: "open_studio_tab";
      tab: "chat" | "notes" | "flashcards" | "quiz" | "mindmap" | "coach";
      reason?: string;
    }
  | {
      kind: "open_note";
      noteId: string;
      title?: string;
    }
  | {
      kind: "launch_quiz";
      unitIndex?: number;
      remedial?: boolean;
    }
  | {
      kind: "start_flashcard_review";
    }
  | {
      kind: "open_sandbox_preview";
      entryFile: string;
    }
  | {
      kind: "navigate_route";
      route: string;
      label?: string;
    }
  | {
      kind: "course_open_passage";
      documentId: string;
      unitIndex: number;
      query?: string;
      compareDocumentId?: string;
      compareUnitIndex?: number;
      reason?: string;
    }
  | {
      kind: "course_open_studio_view";
      view: "home" | "exam" | "mastery" | "item";
      itemId?: string;
      focus?: boolean;
      reason?: string;
    };

export interface ChatMessageMeta {
  citedChunks?: ChatCitation[];
  retrievedChunks?: ChatCitation[];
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
  /** Real token-budget snapshot computed by the Agent Harness Context Engine. */
  contextBudget?: ContextBudgetSnapshot;
  /** Deterministic auto-routing decision when Auto model mode is enabled. */
  routedTier?: "fast" | "balanced" | "deep";
  routedReason?: string;
  /** Estimated USD cost for this turn when pricing metadata is available. */
  estimatedCostUsd?: number;
}

export interface ChatCitation {
  index?: number;
  documentId?: string;
  documentTitle?: string;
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
  isPinned?: boolean;
  updatedAt?: number;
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
  contextWindow?: number | null;
  options?: { contextWindow?: number | null } | null;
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
  | { type: "step-start"; stepIndex: number }
  | { type: "reasoning-delta"; text: string; stepIndex?: number }
  | { type: "text-delta"; text: string; stepIndex?: number }
  | {
      type: "tool-call";
      id: string;
      toolName: string;
      label: string;
      args?: Record<string, unknown>;
      stepIndex?: number;
    }
  | {
      type: "tool-result";
      id: string;
      toolName: string;
      summary: string;
      outputPreview?: string;
      status: "done" | "error";
      durationMs?: number;
      stepIndex?: number;
    }
  | {
      type: "code-exec";
      part: ChatCodeExecutionPart;
    }
  | {
      type: "generated-file";
      part: ChatGeneratedFilePart;
    }
  | {
      type: "task-plan";
      part: ChatTaskPlanPart;
    }
  | { type: "source"; source: ChatWebSource }
  | { type: "action-card"; part: ChatActionCardPart }
  | { type: "viewer-navigate"; unitIndex: number; snippet?: string; reason?: string }
  | { type: "ui-action"; action: WorkspaceUiAction }
  | { type: "citations"; citations: ChatCitation[] }
  | { type: "approval-required"; runId: string; approval: PendingApprovalItem }
  | { type: "question-required"; runId: string; prompt: AskQuestionPrompt }
  | { type: "plan-proposal"; runId: string; plan: InteractivePlanProposal }
  | { type: "turn-checkpoint"; checkpoint: TurnCheckpointSummary }
  | {
      type: "client-tool-request";
      runId: string;
      toolCallId: string;
      toolName: "run_workspace_python";
      code: string;
      workspaceFiles?: Array<{ relativePath: string; url: string; size: number }>;
    }
  | { type: "subagent-progress"; event: SubAgentProgressEvent }
  | { type: "steering-applied"; id: string; text: string; stepIndex?: number }
  | { type: "context-budget"; budget: ContextBudgetSnapshot }
  | { type: "warning"; message: string }
  | { type: "usage"; meta: ChatMessageMeta }
  | { type: "error"; message: string }
  | { type: "done"; messageId: string; meta: ChatMessageMeta };
