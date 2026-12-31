import type {
  AutonomyMode,
  PermissionDecision,
  ToolPermissionPolicy,
  ToolRiskDescriptor,
  ToolRiskLevel,
} from "./index";
import type { PluginRegistry } from "../registry";

/**
 * Pure client-safe contracts for Milestone 1 Frontier Harness:
 * - 4 Execution Modes (ask | plan | guided | autonomous)
 * - Scoped Pattern Permission Rules (e.g. `sandbox_run_local_command(npm test:*)`)
 * - Rich Diff Preview for Approvals
 * - Interactive `ask_user_question` & `InteractivePlanProposal`
 * - Unified Turn Checkpoint & Rewind contracts
 */

export type ExecutionMode = "ask" | "plan" | "guided" | "autonomous";
export type RunPauseKind = "approval" | "question" | "plan_review";
export type PermissionRuleScope = "global" | "project" | "session";

export interface PermissionRule {
  id: string;
  scope: PermissionRuleScope;
  projectId?: string | null;
  sessionId?: string | null;
  /** Glob pattern matching tool name, e.g. `sandbox_run_local_command`, `propose_delete_*`, `*` */
  toolPattern: string;
  /** Optional glob pattern matching primary argument subject (command, url, path, title, etc.) */
  argPattern?: string | null;
  decision: PermissionDecision;
  note?: string;
  createdAt?: number;
  updatedAt?: number;
}

export interface ApprovalDiffPreview {
  kind: "text-diff" | "command" | "http" | "structured";
  title: string;
  targetPath?: string;
  before?: string;
  after?: string;
  command?: string;
  cwd?: string;
  url?: string;
  method?: string;
  summary?: string;
  /** Optional pre-filled pattern rule string e.g. `sandbox_run_local_command(npm test*)` */
  suggestedRule?: {
    toolPattern: string;
    argPattern?: string;
    label?: string;
  };
}

export interface AskQuestionItem {
  id: string;
  question: string;
  options: string[];
  multiSelect?: boolean;
  recommendedIndex?: number;
  allowOther?: boolean;
}

export interface AskQuestionPrompt {
  id: string;
  runId: string;
  title?: string;
  questions: AskQuestionItem[];
}

export type AskQuestionAnswers = Record<string, string[]>;

export interface InteractivePlanStep {
  id: string;
  title: string;
  detail?: string;
  owner?: string;
  status: "pending" | "in_progress" | "done" | "skipped";
}

export interface InteractivePlanProposal {
  id: string;
  runId: string;
  title: string;
  summary?: string;
  steps: InteractivePlanStep[];
  status: "pending" | "approved" | "executing" | "done" | "rejected";
  approvedMode?: Exclude<ExecutionMode, "ask" | "plan">;
  userFeedback?: string;
}

export interface TurnCheckpointRestoreScope {
  conversation: boolean;
  sandbox: boolean;
  artifacts: boolean;
  notes: boolean;
}

export interface TurnCheckpointNoteBaseline {
  noteId: string;
  title?: string;
  existed: boolean;
  previousVersionId?: string | null;
  previousContent?: string;
}

export interface TurnCheckpointArtifactBaseline {
  artifactKey: string;
  previousMaxVersion: number;
}

export interface TurnCheckpointSummary {
  id: string;
  sessionId: string;
  userMessageId: string;
  assistantMessageId: string;
  sandboxSnapshotId?: string | null;
  touchedTargets: string[];
  hasSandboxSnapshot: boolean;
  hasArtifactChanges: boolean;
  hasNoteChanges: boolean;
  createdAt: number;
}

export function resolveExecutionMode(policy?: {
  executionMode?: ExecutionMode;
  autonomyMode?: AutonomyMode;
  autoApproveSafeWrites?: boolean;
}): ExecutionMode {
  if (
    policy?.executionMode === "ask" ||
    policy?.executionMode === "plan" ||
    policy?.executionMode === "guided" ||
    policy?.executionMode === "autonomous"
  ) {
    return policy.executionMode;
  }
  if (policy?.autonomyMode === "autonomous" || policy?.autoApproveSafeWrites) {
    return "autonomous";
  }
  return "guided";
}

/**
 * Linear-time glob matcher supporting `*` (0+ chars) and `?` (single char).
 * Case-insensitive, safe against ReDoS on untrusted strings.
 */
export function matchesGlobPattern(pattern: string, value: string): boolean {
  const p = pattern.trim().toLowerCase();
  const s = value.trim().toLowerCase();
  if (!p) return false;
  if (p === "*") return true;

  let pi = 0;
  let si = 0;
  let starIdx = -1;
  let matchIdx = 0;

  while (si < s.length) {
    if (pi < p.length && (p[pi] === "?" || p[pi] === s[si])) {
      pi += 1;
      si += 1;
    } else if (pi < p.length && p[pi] === "*") {
      starIdx = pi;
      matchIdx = si;
      pi += 1;
    } else if (starIdx !== -1) {
      pi = starIdx + 1;
      matchIdx += 1;
      si = matchIdx;
    } else {
      return false;
    }
  }
  while (pi < p.length && p[pi] === "*") {
    pi += 1;
  }
  return pi === p.length;
}

/**
 * Extracts a deterministic primary subject string from tool arguments
 * so pattern rules like `sandbox_run_local_command(npm test*)` or
 * `import_library_url(https://docs.python.org/*)` can match cleanly.
 */
export function extractToolArgSubject(toolName: string, args: unknown): string {
  if (typeof args === "string") return args.slice(0, 600);
  if (!args || typeof args !== "object") return "";
  const rec = args as Record<string, unknown>;
  const candidates = [
    rec.command,
    rec.cmd,
    rec.url,
    rec.relativePath,
    rec.path,
    rec.filePath,
    rec.entryFile,
    rec.title,
    rec.name,
    rec.profileId,
    rec.route,
    rec.query,
    rec.noteId,
    rec.courseId,
    rec.documentId,
  ];
  for (const val of candidates) {
    if (typeof val === "string" && val.trim()) {
      return val.trim().slice(0, 600);
    }
  }
  try {
    return JSON.stringify(rec).slice(0, 600);
  } catch {
    return toolName;
  }
}

/**
 * Parses shorthand rule syntax like `sandbox_run_local_command(npm test*)`
 * into `{ toolPattern, argPattern }`.
 */
export function parsePermissionRuleExpression(expr: string): {
  toolPattern: string;
  argPattern?: string;
} {
  const trimmed = expr.trim();
  const openIdx = trimmed.indexOf("(");
  if (openIdx > 0 && trimmed.endsWith(")")) {
    const toolPattern = trimmed.slice(0, openIdx).trim();
    const argPattern = trimmed.slice(openIdx + 1, -1).trim();
    return {
      toolPattern,
      ...(argPattern ? { argPattern } : {}),
    };
  }
  return { toolPattern: trimmed };
}

export function formatPermissionRuleExpression(rule: {
  toolPattern: string;
  argPattern?: string | null;
}): string {
  const tool = rule.toolPattern.trim();
  const arg = rule.argPattern?.trim();
  return arg ? `${tool}(${arg})` : tool;
}

const SCOPE_PRIORITY: Record<PermissionRuleScope, number> = {
  session: 3,
  project: 2,
  global: 1,
};

const DECISION_TIE_BREAK: Record<PermissionDecision, number> = {
  deny: 3,
  ask: 2,
  allow: 1,
};

export interface EvaluatedPermissionResult {
  decision: PermissionDecision;
  riskLevel: ToolRiskLevel;
  matchedRuleId?: string;
  reason?: string;
}

export function evaluatePatternPermission(args: {
  toolName: string;
  toolArgs?: unknown;
  riskLevel: ToolRiskLevel;
  policy?: ToolPermissionPolicy;
  rules?: readonly PermissionRule[];
  registry?: PluginRegistry<ToolRiskDescriptor>;
}): EvaluatedPermissionResult {
  const { toolName, toolArgs, riskLevel, policy } = args;
  const mode = resolveExecutionMode(policy);

  // Explicit tool deny list always wins
  if (policy?.deniedTools?.includes(toolName)) {
    return { decision: "deny", riskLevel };
  }

  // Ask & Plan modes physically forbid review/dangerous mutations
  if (mode === "ask" && riskLevel !== "safe") {
    return { decision: "deny", riskLevel };
  }
  if (
    mode === "plan" &&
    riskLevel !== "safe" &&
    toolName !== "submit_execution_plan" &&
    toolName !== "ask_user_question"
  ) {
    return { decision: "deny", riskLevel };
  }

  // Evaluate scoped pattern rules: session > project > global; within same scope: deny > ask > allow
  const allRules = [...(policy?.permissionRules ?? []), ...(args.rules ?? [])];
  if (allRules.length > 0) {
    const subject = extractToolArgSubject(toolName, toolArgs);
    const matched = allRules.filter((rule) => {
      if (!matchesGlobPattern(rule.toolPattern, toolName)) return false;
      if (rule.argPattern && rule.argPattern.trim()) {
        return matchesGlobPattern(rule.argPattern, subject);
      }
      return true;
    });

    if (matched.length > 0) {
      matched.sort((a, b) => {
        const scopeDiff =
          (SCOPE_PRIORITY[b.scope] ?? 0) - (SCOPE_PRIORITY[a.scope] ?? 0);
        if (scopeDiff !== 0) return scopeDiff;
        const specA = a.argPattern?.trim() ? 1 : 0;
        const specB = b.argPattern?.trim() ? 1 : 0;
        if (specB !== specA) return specB - specA;
        return DECISION_TIE_BREAK[b.decision] - DECISION_TIE_BREAK[a.decision];
      });
      const winner = matched[0];
      return {
        decision: winner.decision,
        riskLevel,
        matchedRuleId: winner.id,
        reason: `matched_${winner.scope}_rule`,
      };
    }
  }

  if (riskLevel === "safe") {
    return { decision: "allow", riskLevel };
  }
  if (policy?.alwaysAllowTools?.includes(toolName)) {
    return { decision: "allow", riskLevel };
  }
  if (riskLevel === "review" && mode === "autonomous") {
    return { decision: "allow", riskLevel };
  }
  return { decision: "ask", riskLevel };
}
