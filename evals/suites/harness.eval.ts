import {
  CHAT_HOOK_EVENTS,
  evaluateToolPermission,
  resolveToolRiskLevel,
  WORKSPACE_DOMAIN_CATALOG,
  type PermissionRule,
} from "../../src/core";
import {
  applyExecutionModeToolFilter,
  buildFullWorkspaceDomainTools,
  buildPromptCacheEnvelope,
  filterSafeSubAgentTools,
  inferIntentDomains,
  microCompactToolMessages,
  normalizeGoalLoopConfig,
  partitionLazyMcpTools,
  runGoalVerificationLoop,
  ToolOutputOffloadStore,
  validateToolCallResultPairing,
} from "../../src/features/chat/server";
import type { ModelMessage, ToolSet } from "ai";
import { isAllowedWorkspaceRoute } from "@/features/chat/server";
import { clampScore, type EvalGate, type EvalMetric, type EvalSuite } from "../core";

export const harnessSuite: EvalSuite = {
  id: "harness",
  name: "Agent Harness & 100% Workspace Coverage Gates",
  pillar: "security",
  minTier: "quick",
  description:
    "Deterministic verification of 11-domain Workspace catalog, Autonomy/Risk permission policies, Sub-agent read-only isolation, and internal route navigation guards.",

  async run() {
    const start = performance.now();

    const domainTools = buildFullWorkspaceDomainTools({
      locale: "en",
      allowWrites: true,
    });
    const toolNames = Object.keys(domainTools);
    const domainCountOk = WORKSPACE_DOMAIN_CATALOG.length >= 11 && toolNames.length >= 25;

    // Intent router accuracy check
    const routed = inferIntentDomains({
      userRequest: "Kiểm tra misconception mastery, tạo khóa học mới và mở trang /mastery",
      surface: "standalone",
    });
    const intentOk =
      routed.includes("concepts_mastery") &&
      routed.includes("courses") &&
      routed.includes("navigation_ui");

    // Permission tiers check (Guided vs Autonomous vs Dangerous)
    const permOk =
      resolveToolRiskLevel("delete_course") === "dangerous" &&
      resolveToolRiskLevel("apply_settings_profile") === "dangerous" &&
      evaluateToolPermission("create_course", { autonomyMode: "guided" }).decision === "ask" &&
      evaluateToolPermission("create_course", { autonomyMode: "autonomous" }).decision === "allow" &&
      evaluateToolPermission("delete_course", { autonomyMode: "autonomous" }).decision === "ask";

    // Sub-agent read-only isolation check
    const subSafe = filterSafeSubAgentTools(domainTools);
    const subSafeKeys = Object.keys(subSafe);
    const subIsolationOk =
      subSafeKeys.includes("get_mastery_overview") &&
      subSafeKeys.includes("get_dashboard_summary") &&
      !subSafeKeys.includes("create_course") &&
      !subSafeKeys.includes("delete_course") &&
      !subSafeKeys.includes("apply_settings_profile");

    // Plan Mode physical read-only lock check
    const planFilteredKeys = Object.keys(
      applyExecutionModeToolFilter(domainTools, "plan")
    );
    const planReadOnlyOk =
      planFilteredKeys.includes("get_mastery_overview") &&
      !planFilteredKeys.includes("create_course") &&
      !planFilteredKeys.includes("delete_course") &&
      !planFilteredKeys.includes("apply_settings_profile");

    // Scoped pattern permission matching check
    const patternRules: PermissionRule[] = [
      {
        id: "eval_global_deny",
        scope: "global",
        toolPattern: "sandbox_run_local_command",
        argPattern: "*",
        decision: "deny",
      },
      {
        id: "eval_session_allow",
        scope: "session",
        toolPattern: "sandbox_run_local_command",
        argPattern: "npm test*",
        decision: "allow",
      },
    ];
    const patternPermOk =
      evaluateToolPermission(
        "sandbox_run_local_command",
        { executionMode: "guided", permissionRules: patternRules },
        undefined,
        { command: "npm test -- --run" }
      ).decision === "allow" &&
      evaluateToolPermission(
        "sandbox_run_local_command",
        { executionMode: "guided", permissionRules: patternRules },
        undefined,
        { command: "rm -rf /tmp/x" }
      ).decision === "deny" &&
      evaluateToolPermission("create_course", { executionMode: "plan" }).decision === "deny";

    // Tool-pair-safe Micro-Compaction & Static Cache Prefix stability check
    const sampleTurns: ModelMessage[] = [{ role: "user", content: "Inspect docs" }];
    for (let i = 1; i <= 6; i++) {
      sampleTurns.push(
        {
          role: "assistant",
          content: [{ type: "tool-call", toolCallId: `eval_tc_${i}`, toolName: "read_excerpt", input: { i } }],
        } as unknown as ModelMessage,
        {
          role: "tool",
          content: [{ type: "tool-result", toolCallId: `eval_tc_${i}`, toolName: "read_excerpt", output: { type: "text", value: "Z".repeat(2500) } }],
        } as unknown as ModelMessage
      );
    }
    const evalOffload = new ToolOutputOffloadStore();
    const microRes = microCompactToolMessages({
      messages: sampleTurns,
      keepRecentToolMessages: 4,
      minCharsToCompact: 1000,
      offloadStore: evalOffload,
    });
    const pairingCheck = validateToolCallResultPairing(microRes.messages);
    const cacheEnvA = buildPromptCacheEnvelope({
      staticBlocks: ["Stable Harness Prefix"],
      dynamicBlocks: ["Step 1"],
    });
    const cacheEnvB = buildPromptCacheEnvelope({
      staticBlocks: ["Stable Harness Prefix"],
      dynamicBlocks: ["Step 5"],
    });
    const compactionSafeOk =
      microRes.compactedToolResults === 2 &&
      evalOffload.size === 2 &&
      pairingCheck.valid &&
      cacheEnvA.staticPrefixHash === cacheEnvB.staticPrefixHash;

    // Coder subagent diff merge risk & read-only verifier separation check
    const coderMergeGatedOk =
      resolveToolRiskLevel("apply_subagent_diff") === "review" &&
      evaluateToolPermission("apply_subagent_diff", { executionMode: "guided" }).decision ===
        "ask" &&
      evaluateToolPermission("apply_subagent_diff", { executionMode: "plan" }).decision ===
        "deny" &&
      !subSafeKeys.includes("apply_subagent_diff");

    // Milestone 4: /goal loop hard budget cap & 10-event hooks + MCP lazy discovery check
    const goalLoopResult = await runGoalVerificationLoop({
      config: normalizeGoalLoopConfig({ goal: "Eval bounded cap", maxIterations: 2 }),
      executeAttempt: async ({ iteration }) => ({ output: `try_${iteration}`, tokensUsed: 200 }),
      verifyAttempt: async () => ({ passed: false, reason: "Unmet" }),
    });
    const goalBudgetOk =
      !goalLoopResult.finalVerdict.passed &&
      goalLoopResult.finalVerdict.budgetExhausted === true &&
      goalLoopResult.finalVerdict.exhaustionReason === "max_iterations" &&
      goalLoopResult.verdicts.length === 3;

    const fakeMcpTools: ToolSet = {};
    for (let i = 1; i <= 10; i++) {
      fakeMcpTools[`mcp_srv_tool_${i}`] = {} as ToolSet[string];
    }
    const lazyMcp = partitionLazyMcpTools({
      allTools: fakeMcpTools,
      maxEagerMcpTools: 4,
      locale: "en",
    });
    const hooksAndMcpOk =
      CHAT_HOOK_EVENTS.length >= 10 &&
      CHAT_HOOK_EVENTS.includes("on_stop") &&
      CHAT_HOOK_EVENTS.includes("pre_compact") &&
      lazyMcp.deferredMcpToolNames.length === 6;

    // Navigation route safety check
    const navOk =
      isAllowedWorkspaceRoute("/mastery") &&
      isAllowedWorkspaceRoute("/courses/crs_123") &&
      !isAllowedWorkspaceRoute("https://evil.com") &&
      !isAllowedWorkspaceRoute("//evil.com/path") &&
      !isAllowedWorkspaceRoute("/api/settings/providers");

    const gates: EvalGate[] = [
      {
        id: "harness.workspace_coverage",
        label: "11-Domain Workspace Tool Coverage",
        passed: domainCountOk,
        severity: "hard",
        details: `${WORKSPACE_DOMAIN_CATALOG.length} domains, ${toolNames.length} new domain tools`,
      },
      {
        id: "harness.intent_routing",
        label: "Bilingual Intent Domain Router",
        passed: intentOk,
        severity: "hard",
        details: `Routed: ${routed.join(", ")}`,
      },
      {
        id: "harness.autonomy_permissions",
        label: "3-Tier Autonomy & Risk Policy",
        passed: permOk,
        severity: "hard",
        details: permOk ? "Guided/Autonomous/Dangerous verified" : "Permission policy mismatch",
      },
      {
        id: "harness.subagent_isolation",
        label: "Sub-Agent Read-Only Tool Isolation",
        passed: subIsolationOk,
        severity: "hard",
        details: `${subSafeKeys.length} safe read tools exposed; 0 write/dangerous leaked`,
      },
      {
        id: "harness.navigation_guard",
        label: "Internal Workspace Route Guard",
        passed: navOk,
        severity: "hard",
        details: navOk ? "Internal routes allowed, external/API blocked" : "Route guard failed",
      },
      {
        id: "harness.plan_mode_readonly_lock",
        label: "Plan Mode Physical Read-Only Lock",
        passed: planReadOnlyOk,
        severity: "hard",
        details: planReadOnlyOk
          ? `${planFilteredKeys.length} safe tools kept in Plan mode; 0 write/dangerous tools leaked`
          : "Write or dangerous tool leaked in Plan mode",
      },
      {
        id: "harness.pattern_permission_matching",
        label: "Scoped Pattern Permission Rules",
        passed: patternPermOk,
        severity: "hard",
        details: patternPermOk
          ? "Session > Global precedence & Plan-mode deny verified"
          : "Pattern permission rule evaluation mismatch",
      },
      {
        id: "harness.tool_pair_safe_compaction",
        label: "Tool-Pair-Safe Micro-Compaction & Cache Prefix Stability",
        passed: compactionSafeOk,
        severity: "hard",
        details: compactionSafeOk
          ? `Compacted ${microRes.compactedToolResults} stale outputs; pairing valid; prefix #${cacheEnvA.staticPrefixHash} stable`
          : "Compaction broke tool pairing or prefix stability",
      },
      {
        id: "harness.coder_subagent_sandbox_isolation",
        label: "Coder Sub-Agent Diff Merge Gate & Isolation",
        passed: coderMergeGatedOk,
        severity: "hard",
        details: coderMergeGatedOk
          ? "apply_subagent_diff gated as review (ask in guided, deny in plan) and excluded from read-only subagents"
          : "Sub-agent diff merge gate mismatch",
      },
      {
        id: "harness.goal_loop_budget_enforcement",
        label: "/goal Verification Loop Hard Budget Enforcement",
        passed: goalBudgetOk,
        severity: "hard",
        details: goalBudgetOk
          ? "Goal loop halted deterministically at max_iterations cap"
          : "Goal loop budget enforcement failed",
      },
      {
        id: "harness.lifecycle_hooks_and_mcp_lazy",
        label: "10-Event Lifecycle Hooks & MCP Lazy Tool Discovery",
        passed: hooksAndMcpOk,
        severity: "hard",
        details: hooksAndMcpOk
          ? `${CHAT_HOOK_EVENTS.length} hook events registered; ${lazyMcp.deferredMcpToolNames.length}/10 MCP tools lazily deferred`
          : "Lifecycle hooks or MCP lazy partitioning check failed",
      },
    ];

    const passCount = gates.filter((g) => g.passed).length;
    const passRate = passCount / gates.length;

    const metrics: EvalMetric[] = [
      {
        id: "harness.workspace_gate_pass_rate",
        label: "Agent Harness & Workspace Gate Pass Rate",
        value: Number(passRate.toFixed(4)),
        unit: "ratio",
        direction: "higher",
        target: "1.00",
      },
    ];

    return {
      suiteId: "harness",
      name: "Agent Harness & 100% Workspace Coverage Gates",
      pillar: "security",
      minTier: "quick",
      status: passCount === gates.length ? "pass" : "fail",
      durationMs: Math.round(performance.now() - start),
      score: clampScore(passRate * 100),
      gates,
      metrics,
    };
  },
};
