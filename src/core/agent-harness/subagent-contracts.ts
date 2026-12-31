import type { SubAgentToolTrace } from "./index";

/**
 * Pure client-safe contracts for Milestone 3 Stateful Multi-Agent Orchestration:
 * - Specialized built-in agent types (researcher | coder | verifier | planner)
 * - Persistent, resumable subagent runs with full transcripts & tool traces
 * - Isolated sandbox diff proposals & guarded merge status
 */

export type BuiltInSubagentType = "researcher" | "coder" | "verifier" | "planner";
export type SubagentExecutionMode = "sync" | "background";
export type SubagentRunStatus = "running" | "done" | "error" | "aborted";
export type SubagentDiffStatus = "none" | "pending" | "applied" | "discarded";

export interface BuiltInSubagentDescriptor {
  readonly type: BuiltInSubagentType;
  readonly labelVi: string;
  readonly labelEn: string;
  readonly descVi: string;
  readonly descEn: string;
  readonly allowIsolatedSandboxWrite: boolean;
  readonly defaultMaxSteps: number;
}

export const BUILTIN_SUBAGENT_ROLES: readonly BuiltInSubagentDescriptor[] = [
  {
    type: "researcher",
    labelVi: "Nghiên cứu & Tra cứu",
    labelEn: "Researcher",
    descVi: "Tra cứu sâu tài liệu, ghi chú, web và SQL ở chế độ chỉ đọc an toàn",
    descEn: "Deep read-only search across documents, notes, web, and SQL",
    allowIsolatedSandboxWrite: false,
    defaultMaxSteps: 8,
  },
  {
    type: "coder",
    labelVi: "Lập trình Sandbox (Cô lập)",
    labelEn: "Isolated Sandbox Coder",
    descVi: "Viết và sửa mã trong bản sao sandbox cô lập rồi trả unified diff về agent chính",
    descEn: "Edits files inside an isolated sandbox clone and returns unified diffs to the parent",
    allowIsolatedSandboxWrite: true,
    defaultMaxSteps: 10,
  },
  {
    type: "verifier",
    labelVi: "Kiểm chứng & Phản biện",
    labelEn: "Verifier / Critic",
    descVi: "Kiểm tra kết quả, mã nguồn và lập luận theo tiêu chí hoàn thành (PASS/FAIL)",
    descEn: "Audits outputs, code, and reasoning against acceptance criteria (PASS/FAIL)",
    allowIsolatedSandboxWrite: false,
    defaultMaxSteps: 6,
  },
  {
    type: "planner",
    labelVi: "Kiến trúc & Lập kế hoạch",
    labelEn: "Planner",
    descVi: "Phân rã bài toán phức tạp thành lộ trình bước thực hiện rõ ràng, có thứ tự phụ thuộc",
    descEn: "Decomposes complex goals into ordered, dependency-aware execution plans",
    allowIsolatedSandboxWrite: false,
    defaultMaxSteps: 6,
  },
];

export interface SubagentFileDiff {
  relativePath: string;
  status: "added" | "modified" | "deleted";
  before?: string;
  after?: string;
  sizeDelta: number;
}

export interface SubagentTranscriptMessage {
  role: "user" | "assistant";
  text: string;
  createdAt: number;
}

export interface SubagentRunRecord {
  id: string;
  parentSessionId: string;
  parentRunId?: string | null;
  agentType: string;
  role: string;
  mode: SubagentExecutionMode;
  status: SubagentRunStatus;
  summary: string;
  messages: SubagentTranscriptMessage[];
  toolCalls: SubAgentToolTrace[];
  sandboxBranchId?: string | null;
  proposedDiffs: SubagentFileDiff[];
  diffStatus: SubagentDiffStatus;
  durationMs: number;
  inputTokens: number;
  outputTokens: number;
  error?: string | null;
  createdAt: number;
  updatedAt: number;
}

export interface CustomSubagentPreset {
  id: string;
  slug: string;
  name: string;
  description: string;
  systemPrompt: string;
  allowSandboxWrite: boolean;
  maxSteps: number;
  createdAt: number;
  updatedAt: number;
}
