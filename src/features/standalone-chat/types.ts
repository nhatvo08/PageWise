import type {
  ChatMessageItem,
  ChatRuntimeOptions,
} from "@/features/chat";

export interface WorkspaceRefItem {
  kind: "document" | "note" | "course";
  id: string;
  title: string;
  subtitle?: string;
}

export interface StandaloneRuntimeOptions extends ChatRuntimeOptions {
  workspaceTools?: boolean;
  isBriefing?: boolean;
  hasUnreadBriefing?: boolean;
  scheduledWorkflowId?: string;
  workspaceRefs?: WorkspaceRefItem[];
}

export interface StandaloneSessionItem {
  id: string;
  kind: "standalone" | "document";
  documentId: string | null;
  documentTitle?: string | null;
  projectId: string | null;
  assistantId: string | null;
  providerId: string | null;
  isPinned: boolean;
  title: string;
  mode: string;
  customSystemPrompt: string;
  settings: StandaloneRuntimeOptions;
  createdAt: number;
  updatedAt: number;
}

export interface ChatProjectItem {
  id: string;
  name: string;
  description: string;
  icon: string;
  color: string;
  systemPrompt: string;
  pinnedRefs: WorkspaceRefItem[];
  defaultProviderId: string | null;
  sessionCount?: number;
  createdAt: number;
  updatedAt: number;
}

export interface ChatAssistantItem {
  id: string;
  name: string;
  description: string;
  icon: string;
  systemPrompt: string;
  defaultProviderId: string | null;
  defaultRuntime: StandaloneRuntimeOptions;
  starterPrompts: string[];
  isBuiltIn?: boolean;
  createdAt: number;
  updatedAt: number;
}

export interface StandaloneMessageItem extends ChatMessageItem {
  /** Sibling compare variant when this message was generated in Compare Mode */
  compareSiblings?: ChatMessageItem[];
}

export interface StandaloneActiveRunSummary {
  runId: string;
  sessionId: string;
  assistantId: string;
  userMessageId?: string;
  compareGroupId?: string;
  compareSlot?: "A" | "B";
  providerId: string;
  providerName: string;
  model: string;
  status: "running" | "done" | "error" | "aborted";
  startedAt: number;
}
