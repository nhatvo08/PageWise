import { z } from "zod";
import type { QuickAiAction, TextSelectionInfo } from "@/contracts";
import { AI_PARAM_LIMITS } from "@/lib/ai/provider-options";
import type { ChatRuntimeOptions } from "./types";

export type {
  ChatActionCardData,
  ChatActionCardPart,
  ChatApprovalPromptPart,
  ChatAskQuestionPart,
  ChatAttachmentItem,
  ChatCitation,
  ChatCodeExecutionPart,
  ChatGeneratedFilePart,
  ChatInteractivePlanPart,
  ChatMessageItem,
  ChatMessageMeta,
  ChatMessagePart,
  ChatProviderOption,
  ChatReasoningPart,
  ChatSteeringPart,
  ChatSubAgentPart,
  ChatTaskPlanPart,
  ChatTaskPlanStep,
  ChatTextPart,
  ChatRuntimeOptions,
  ChatSessionItem,
  ChatSourcesPart,
  ChatStreamEvent,
  ChatStudioContext,
  ChatToolInvocationPart,
  ChatWebSource,
  PinnedContextItem,
  WorkspaceProposalAction,
  WorkspaceUiAction,
} from "./types";
export { DEFAULT_CHAT_RUNTIME_OPTIONS } from "./types";

const pinnedContextSchema = z.object({
  id: z.string().min(1).max(120),
  kind: z.enum(["unit", "toc", "note", "highlight"]),
  label: z.string().min(1).max(200),
  unitIndex: z.number().int().min(1).optional(),
  endUnitIndex: z.number().int().min(1).optional(),
  refId: z.string().max(120).optional(),
});

export const chatRuntimeOptionsSchema = z.object({
  webSearch: z.boolean().optional(),
  urlContext: z.boolean().optional(),
  codeExecution: z.boolean().optional(),
  agenticTools: z.boolean().optional(),
  followPage: z.boolean().optional(),
  autoPageVision: z.boolean().optional(),
  executionMode: z.enum(["ask", "plan", "guided", "autonomous"]).optional(),
  autonomyMode: z.enum(["guided", "autonomous"]).optional(),
  autoApproveSafeWrites: z.boolean().optional(),
  alwaysAllowTools: z.array(z.string().min(1).max(100)).max(50).optional(),
  deniedTools: z.array(z.string().min(1).max(100)).max(50).optional(),
  disabledDomains: z
    .array(
      z.enum([
        "documents",
        "notes",
        "study_fsrs",
        "concepts_mastery",
        "courses",
        "library_ingestion",
        "dashboard_sessions",
        "sandbox",
        "artifacts",
        "settings_automation",
        "navigation_ui",
      ])
    )
    .max(11)
    .optional(),
  reasoningEffort: z
    .enum(["auto", "none", "minimal", "low", "medium", "high"])
    .optional(),
  thinkingBudget: z
    .number()
    .int()
    .min(AI_PARAM_LIMITS.MIN_THINKING_BUDGET)
    .max(AI_PARAM_LIMITS.MAX_THINKING_BUDGET)
    .nullable()
    .optional(),
  temperature: z.number().min(0).max(2).nullable().optional(),
  maxTokens: z
    .number()
    .int()
    .min(AI_PARAM_LIMITS.MIN_MAX_TOKENS)
    .max(AI_PARAM_LIMITS.MAX_MAX_TOKENS)
    .nullable()
    .optional(),
  pinnedContexts: z.array(pinnedContextSchema).max(12).optional(),
});

export function sanitizeChatRuntimeOptions<T extends ChatRuntimeOptions>(
  opts?: T | null
): T {
  if (!opts || typeof opts !== "object") return {} as T;
  const next: ChatRuntimeOptions = { ...opts };

  if (opts.temperature !== undefined) {
    if (opts.temperature === null || !Number.isFinite(opts.temperature)) {
      next.temperature = null;
    } else {
      next.temperature = Math.max(0, Math.min(2, Number(opts.temperature)));
    }
  }

  if (opts.maxTokens !== undefined) {
    if (opts.maxTokens === null || !Number.isFinite(opts.maxTokens)) {
      next.maxTokens = null;
    } else {
      next.maxTokens = Math.max(
        AI_PARAM_LIMITS.MIN_MAX_TOKENS,
        Math.min(AI_PARAM_LIMITS.MAX_MAX_TOKENS, Math.round(opts.maxTokens))
      );
    }
  }

  if (opts.thinkingBudget !== undefined) {
    if (opts.thinkingBudget === null || !Number.isFinite(opts.thinkingBudget)) {
      next.thinkingBudget = null;
    } else {
      next.thinkingBudget = Math.max(
        AI_PARAM_LIMITS.MIN_THINKING_BUDGET,
        Math.min(
          AI_PARAM_LIMITS.MAX_THINKING_BUDGET,
          Math.round(opts.thinkingBudget)
        )
      );
    }
  }

  return next as T;
}

const chatAttachmentSchema = z.object({
  id: z.string().min(1).max(120),
  name: z.string().min(1).max(260),
  mediaType: z.string().min(1).max(120),
  size: z.number().int().min(0).max(15 * 1024 * 1024),
  url: z.string().min(1).max(500),
  kind: z.enum(["image", "pdf", "audio", "document"]),
});

export const chatRequestSchema = z.object({
  documentId: z.string().min(1),
  sessionId: z.string().min(1),
  message: z.string().min(1).max(32000),
  commandId: z.literal("summarize").optional(),
  scope: z.enum(["selection", "unit", "book"]).optional().default("book"),
  mode: z
    .enum(["general", "standard", "socratic", "intuitive", "exam"])
    .optional()
    .default("standard"),
  currentUnit: z.number().int().min(1).optional().default(1),
  selectedText: z.string().max(4000).optional(),
  selectedUnitLabel: z.string().max(100).optional(),
  includeNotes: z.boolean().optional().default(false),
  studyMode: z.boolean().optional(),
  escapeHatch: z.boolean().optional(),
  regenerate: z.boolean().optional().default(false),
  regenerateMessageId: z.string().min(1).max(160).optional(),
  imageDataUrl: z.string().min(32).max(6_000_000).optional(),
  pageSnapshotDataUrl: z.string().min(32).max(6_000_000).optional(),
  providerId: z.string().optional(),
  locale: z.enum(["vi", "en"]).optional().default("vi"),
  streamFormat: z.enum(["text", "events"]).optional(),
  runtimeOptions: chatRuntimeOptionsSchema.optional(),
  customSystemPrompt: z.string().max(4000).optional(),
  pinnedContexts: z.array(pinnedContextSchema).max(12).optional(),
  attachments: z.array(chatAttachmentSchema).max(5).optional(),
  editMessageId: z.string().min(1).optional(),
  parentMessageId: z.string().nullable().optional(),
  studioContext: z
    .object({
      activeTab: z
        .enum(["chat", "notes", "flashcards", "quiz", "mindmap", "coach"])
        .optional(),
      openNoteId: z.string().max(160).nullable().optional(),
      openNoteTitle: z.string().max(200).nullable().optional(),
    })
    .optional(),
});

export type ChatRequestInput = z.infer<typeof chatRequestSchema>;

export interface PendingChatTrigger {
  selection?: TextSelectionInfo | null;
  action?: QuickAiAction;
  customPrompt?: string;
  imageDataUrl?: string | null;
  overrideScope?: "selection" | "unit" | "book";
  unitIndex?: number;
  nonce: number;
}
