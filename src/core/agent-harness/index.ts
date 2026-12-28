import { createRegistry } from "../registry";

/**
 * Socket 7: Unified Agent Harness Contracts (client-safe).
 * Shared across Reader Chat, Standalone Chat, Course Chat, and UI components.
 *
 * NEVER import `@/db`, `node:fs`, `better-sqlite3`, or `@/features/*\/server` here.
 */

export type ToolRiskLevel = "safe" | "review" | "dangerous";
export type PermissionDecision = "allow" | "ask" | "deny";

export interface ToolRiskDescriptor {
  readonly id: string;
  readonly toolName: string;
  readonly riskLevel: ToolRiskLevel;
  readonly description?: string;
}

export interface ToolPermissionPolicy {
  /** Session-level auto-approve mode for non-dangerous tools. */
  autoApproveSafeWrites?: boolean;
  /** Tool names explicitly approved for the rest of the session. */
  alwaysAllowTools?: string[];
  /** Tool names explicitly denied for the session. */
  deniedTools?: string[];
}

export interface ContextBudgetSnapshot {
  contextWindow: number;
  systemTokens: number;
  memoryTokens: number;
  ragTokens: number;
  historyTokens: number;
  toolOutputTokens: number;
  totalEstimatedTokens: number;
  utilizationRatio: number;
  compacted?: boolean;
  offloadedOutputs?: number;
}

export interface PendingApprovalItem {
  id: string;
  toolCallId: string;
  toolName: string;
  label: string;
  riskLevel: ToolRiskLevel;
  args?: Record<string, unknown>;
  summary?: string;
  stepIndex: number;
}

export interface SubAgentToolTrace {
  toolName: string;
  label?: string;
  status: "running" | "done" | "error";
}

export interface SubAgentProgressEvent {
  subagentId: string;
  batchId?: string;
  role: string;
  status: "running" | "done" | "error";
  summary?: string;
  activeTool?: string;
  toolCalls?: SubAgentToolTrace[];
  durationMs?: number;
  stepIndex?: number;
}

export interface HarnessToolCallRecord {
  toolCallId: string;
  toolName: string;
  argsFingerprint: string;
  stepIndex: number;
  ok: boolean;
  durationMs: number;
}

export interface HarnessLoopState {
  stepIndex: number;
  maxSteps: number;
  consecutiveErrors: number;
  doomLoopTripped: boolean;
  pausedForApproval: boolean;
  pendingApprovals: PendingApprovalItem[];
  toolHistory: HarnessToolCallRecord[];
  budgetSnapshot?: ContextBudgetSnapshot;
}

export interface HarnessMiddleware {
  readonly id: string;
  readonly order?: number;
  beforeStep?: (ctx: {
    stepIndex: number;
    maxSteps: number;
    state: HarnessLoopState;
  }) => void | Promise<void>;
  beforeTool?: (ctx: {
    toolName: string;
    toolCallId: string;
    args: unknown;
    stepIndex: number;
    state: HarnessLoopState;
  }) => { block?: boolean; reason?: string } | void | Promise<{ block?: boolean; reason?: string } | void>;
  afterTool?: (ctx: {
    toolName: string;
    toolCallId: string;
    args: unknown;
    output: unknown;
    durationMs: number;
    stepIndex: number;
    state: HarnessLoopState;
  }) => unknown | Promise<unknown>;
  onStepFinish?: (ctx: {
    stepIndex: number;
    finishReason?: string;
    state: HarnessLoopState;
  }) => void | Promise<void>;
}

export const toolRiskRegistry = createRegistry<ToolRiskDescriptor>("tool-risk");
export const harnessMiddlewareRegistry =
  createRegistry<HarnessMiddleware>("harness-middleware");

const DANGEROUS_TOOL_PATTERNS = [
  /^propose_delete_/i,
  /^delete_/i,
  /^remove_/i,
];

const REVIEW_TOOL_PATTERNS = [
  /^propose_/i,
  /^run_workspace_js$/i,
  /^run_workspace_python$/i,
  /^code_execution$/i,
  /^code_interpreter$/i,
  /^create_artifact_file$/i,
  /^write_artifact$/i,
];

/**
 * Resolves the risk tier for any tool name.
 * Checks explicit `toolRiskRegistry` entries first, then falls back to safe naming conventions.
 */
export function resolveToolRiskLevel(
  toolName: string,
  registry = toolRiskRegistry
): ToolRiskLevel {
  const registered = registry.list().find((d) => d.toolName === toolName);
  if (registered) return registered.riskLevel;

  if (DANGEROUS_TOOL_PATTERNS.some((re) => re.test(toolName))) {
    return "dangerous";
  }
  if (REVIEW_TOOL_PATTERNS.some((re) => re.test(toolName))) {
    return "review";
  }
  return "safe";
}

/**
 * Evaluates whether a tool invocation is allowed, requires approval, or is denied
 * under the active session permission policy.
 */
export function evaluateToolPermission(
  toolName: string,
  policy?: ToolPermissionPolicy,
  registry = toolRiskRegistry
): { decision: PermissionDecision; riskLevel: ToolRiskLevel } {
  const riskLevel = resolveToolRiskLevel(toolName, registry);

  if (policy?.deniedTools?.includes(toolName)) {
    return { decision: "deny", riskLevel };
  }
  if (riskLevel === "safe") {
    return { decision: "allow", riskLevel };
  }
  if (policy?.alwaysAllowTools?.includes(toolName)) {
    return { decision: "allow", riskLevel };
  }
  if (riskLevel === "review" && policy?.autoApproveSafeWrites) {
    return { decision: "allow", riskLevel };
  }
  return { decision: "ask", riskLevel };
}
