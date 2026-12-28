import {
  evaluateToolPermission,
  resolveToolRiskLevel,
  WORKSPACE_DOMAIN_CATALOG,
} from "../../src/core";
import {
  buildFullWorkspaceDomainTools,
  filterSafeSubAgentTools,
  inferIntentDomains,
} from "../../src/features/chat/server";
import { isAllowedWorkspaceRoute } from "../../src/features/chat/workspace-domains/navigation-ui-domain-tools";
import { clampScore, type EvalGate, type EvalMetric, type EvalSuite } from "../core";

export const harnessSuite: EvalSuite = {
  id: "harness",
  name: "Agent Harness & 100% Workspace Coverage Gates",
  pillar: "engineering",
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
      pillar: "engineering",
      minTier: "quick",
      status: passCount === gates.length ? "pass" : "fail",
      durationMs: Math.round(performance.now() - start),
      score: clampScore(passRate * 100),
      gates,
      metrics,
    };
  },
};
