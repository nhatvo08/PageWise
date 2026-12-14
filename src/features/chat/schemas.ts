import { z } from "zod";
import type { QuickAiAction, TextSelectionInfo, TutorMode } from "@/contracts";

export const chatRequestSchema = z.object({
  documentId: z.string().min(1),
  sessionId: z.string().min(1),
  message: z.string().min(1).max(8000),
  scope: z.enum(["selection", "unit", "book"]).optional().default("book"),
  mode: z
    .enum(["standard", "socratic", "intuitive", "exam"])
    .optional()
    .default("standard"),
  currentUnit: z.number().int().min(1).optional().default(1),
  selectedText: z.string().max(4000).optional(),
  selectedUnitLabel: z.string().max(100).optional(),
  includeNotes: z.boolean().optional().default(false),
  regenerate: z.boolean().optional().default(false),
  providerId: z.string().optional(),
  locale: z.enum(["vi", "en"]).optional().default("vi"),
});

export type ChatRequestInput = z.infer<typeof chatRequestSchema>;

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
  citations: ChatCitation[];
}

export interface ChatSessionItem {
  id: string;
  title: string;
  mode: TutorMode;
}

export interface ChatProviderOption {
  id: string;
  name: string;
  model: string;
  isDefaultChat: boolean;
}

export interface PendingChatTrigger {
  selection?: TextSelectionInfo | null;
  action?: QuickAiAction;
  customPrompt?: string;
  overrideScope?: "selection" | "unit" | "book";
  unitIndex?: number;
  nonce: number;
}
