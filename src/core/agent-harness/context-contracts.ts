/**
 * Pure client-safe contracts for Milestone 2 Frontier Context Engineering:
 * - Hierarchical Instruction Rules (Global -> Project -> Session)
 * - Persistent Auto-Memory with provenance & pinning
 * - Prompt-Cache Prefix Stability & Context Inspection Reports
 */

export type InstructionRuleScope = "global" | "project" | "session";

export interface ChatInstructionRuleItem {
  id: string;
  scope: InstructionRuleScope;
  projectId?: string | null;
  sessionId?: string | null;
  title: string;
  contentMarkdown: string;
  enabled: boolean;
  priority: number;
  createdAt: number;
  updatedAt: number;
}

export type ChatMemoryScope = "global" | "project";
export type ChatMemoryCategory = "preference" | "fact" | "decision" | "workflow";
export type ChatMemoryProvenance = "manual" | "auto_extracted";

export interface ChatMemoryEntryItem {
  id: string;
  scope: ChatMemoryScope;
  projectId?: string | null;
  category: ChatMemoryCategory;
  content: string;
  sourceSessionId?: string | null;
  sourceMessageId?: string | null;
  provenance: ChatMemoryProvenance;
  pinned: boolean;
  confidence: number;
  createdAt: number;
  updatedAt: number;
}

export interface ContextTokenBucket {
  id:
    | "static_system"
    | "rules"
    | "memories"
    | "rag"
    | "workspace_files"
    | "history"
    | "tool_outputs";
  labelVi: string;
  labelEn: string;
  tokens: number;
  percent: number;
}

export interface ContextInspectionReport {
  sessionId: string;
  contextWindow: number;
  totalEstimatedTokens: number;
  utilizationRatio: number;
  staticPrefixHash: string;
  staticPrefixTokens: number;
  dynamicSuffixTokens: number;
  cacheReadTokens: number;
  cacheWriteTokens: number;
  buckets: ContextTokenBucket[];
  loadedRules: Array<{
    id: string;
    scope: InstructionRuleScope;
    title: string;
    tokens: number;
  }>;
  loadedMemoriesCount: number;
  compacted: boolean;
  rollingSummaryChars: number;
  offloadedOutputs: number;
}
