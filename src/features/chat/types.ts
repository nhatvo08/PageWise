import type { ReasoningEffortOption } from "@/lib/ai/provider-options";
import type { ModelCapabilities } from "@/lib/ai/model-capabilities";
import type {
  ContextBudgetSnapshot,
  PendingApprovalItem,
  SubAgentProgressEvent,
} from "@/core";
import type { NoteAction, NoteActionResult } from "./note-actions";
import type { HighlightColor, TutorMode } from "@/contracts";

export interface ChatRuntimeOptions {
  webSearch?: boolean;
  urlContext?: boolean;
  codeExecution?: boolean;
  agenticTools?: boolean;
  followPage?: boolean;
  autoPageVision?: boolean;
  autoApproveSafeWrites?: boolean;
  alwaysAllowTools?: string[];
  deniedTools?: string[];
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
}

export interface ChatCodeExecutionPart {
  type: "code-execution";
  id: string;
  language: string;
  code: string;
  stdout?: string;
  stderr?: string;
  outcome?: "ok" | "error" | "running";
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

export type WorkspaceProposalAction =
  | {
      kind: "update_flashcard";
      flashcardId: string;
      frontPreview: string;
      front?: string;
      back?: string;
      isSuspended?: boolean;
      buryHours?: number;
      reason?: string;
    }
  | {
      kind: "delete_flashcard";
      flashcardId: string;
      frontPreview: string;
      reason?: string;
    }
  | {
      kind: "create_quiz";
      documentId: string;
      title: string;
      scopeLabel?: string;
      questions: Array<{
        id: string;
        type: "mcq" | "short_answer";
        question: string;
        options?: string[];
        correctAnswer: string;
        explanation: string;
        unitIndex: number;
      }>;
    }
  | {
      kind: "create_summary";
      documentId: string;
      scopeKey: string;
      scopeLabel: string;
      format: "overview" | "study_guide" | "glossary" | "cheatsheet";
      summaryMarkdown: string;
      mermaidCode?: string;
    }
  | {
      kind: "update_highlight";
      highlightId: string;
      quotePreview: string;
      color?: HighlightColor;
      note?: string;
    }
  | {
      kind: "delete_highlight";
      highlightId: string;
      quotePreview: string;
    }
  | {
      kind: "update_document_metadata";
      documentId: string;
      documentTitle: string;
      title?: string;
      folder?: string;
      tags?: string[];
    }
  | {
      kind: "update_learner_profile";
      dailyGoalMinutes?: number;
      learnerLevel?: "beginner" | "intermediate" | "advanced";
      explanationStyle?: "concise" | "balanced" | "academic";
      customStudyInstructions?: string;
      reason?: string;
    }
  | {
      kind: "create_course_studio_item";
      courseId: string;
      courseTitle: string;
      itemKind: "note" | "study_guide" | "briefing" | "faq" | "comparison" | "mindmap";
      title: string;
      contentMarkdown: string;
    };

export type ChatActionCardData =
  | NoteAction
  | WorkspaceProposalAction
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
      documentId?: string;
      unitIndex: number;
      title: string;
      note?: string;
    }
  | {
      kind: "create_highlight";
      documentId?: string;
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
  stepIndex?: number;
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
  role: string;
  status: "running" | "done" | "error";
  summary?: string;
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
  | ChatSubAgentPart;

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
    };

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
  /** Real token-budget snapshot computed by the Agent Harness Context Engine. */
  contextBudget?: ContextBudgetSnapshot;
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
      type: "ui-action";
      action: WorkspaceUiAction;
    }
  | {
      type: "citations";
      citations: ChatCitation[];
    }
  | {
      type: "approval-required";
      runId: string;
      approval: PendingApprovalItem;
    }
  | {
      type: "subagent-progress";
      event: SubAgentProgressEvent;
    }
  | {
      type: "context-budget";
      budget: ContextBudgetSnapshot;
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
