import { isLocalLoopbackProvider } from "@/features/sovereignty/server";
import type { ResolvedProviderConfig } from "@/lib/ai/provider-factory";
import { ApiError } from "@/shared/api/route-handler";
import { getAiBudgetStatus, getAiGovernanceSettings } from "./governance-service";

export interface GovernanceEnforceInput {
  locale?: "vi" | "en";
  config: ResolvedProviderConfig | null;
  fallbackProviders: ResolvedProviderConfig[];
  repairConfig: ResolvedProviderConfig | null;
  fastProvider?: ResolvedProviderConfig | null;
  skipGovernance?: boolean;
}

export interface GovernanceEnforceResult {
  config: ResolvedProviderConfig | null;
  fallbackProviders: ResolvedProviderConfig[];
  repairConfig: ResolvedProviderConfig | null;
  degradedByBudget: boolean;
}

/**
 * Enforces exclusive `/settings` AI Governance rules:
 * 1. Global Air-Gap / Local-Only Kill-Switch (blocks all cloud providers).
 * 2. Daily/Monthly USD & Token Budget Caps (`warn` | `degrade_fast` | `block`).
 */
export function enforceAiGovernanceForTask(
  input: GovernanceEnforceInput
): GovernanceEnforceResult {
  if (input.skipGovernance) {
    return {
      config: input.config,
      fallbackProviders: input.fallbackProviders,
      repairConfig: input.repairConfig,
      degradedByBudget: false,
    };
  }

  const locale = input.locale ?? "vi";
  const gov = getAiGovernanceSettings();
  let config = input.config;
  let fallbackProviders = input.fallbackProviders;
  let repairConfig = input.repairConfig;
  let degradedByBudget = false;

  // 1. Global Air-Gap Local-Only Kill-Switch
  if (gov.airGapLocalOnly) {
    const localFallbacks = fallbackProviders.filter((p) => isLocalLoopbackProvider(p));
    const localRepair = isLocalLoopbackProvider(repairConfig) ? repairConfig : null;
    if (config && !isLocalLoopbackProvider(config)) {
      const replacement = localFallbacks[0] ?? null;
      if (replacement) {
        config = replacement;
        fallbackProviders = localFallbacks.slice(1);
        repairConfig = localRepair ?? replacement;
      } else {
        throw new ApiError(
          403,
          locale === "en"
            ? "Blocked by Global AI Air-Gap (Local-Only): cloud AI providers are disabled in /settings → Governance. Configure a local loopback provider (e.g. Ollama) or turn off Air-Gap."
            : "Đã chặn bởi chế độ Air-Gap Local-Only toàn cục: các nhà cung cấp AI đám mây đang bị khóa trong /settings → Quản trị AI. Hãy dùng provider cục bộ (Ollama) hoặc tắt Air-Gap.",
          "AI_AIR_GAP_BLOCKED"
        );
      }
    } else {
      fallbackProviders = localFallbacks;
      repairConfig = localRepair;
    }
  }

  // 2. Daily / Monthly Spend & Token Budget Enforcement
  const hasAnyLimit =
    gov.dailyBudgetUsd > 0 || gov.monthlyBudgetUsd > 0 || gov.dailyTokenLimit > 0;
  if (hasAnyLimit && config) {
    const budget = getAiBudgetStatus();
    if (budget.exceededReasons.length > 0) {
      if (gov.budgetEnforcement === "block") {
        throw new ApiError(
          429,
          locale === "en"
            ? `Blocked by AI Budget Policy (${budget.exceededReasons.join(", ")}). Adjust limits in /settings → AI Governance.`
            : `Đã chặn do vượt hạn mức ngân sách AI (${budget.exceededReasons.join(", ")}). Điều chỉnh hạn mức tại /settings → Quản trị AI.`,
          "AI_BUDGET_EXCEEDED"
        );
      }
      if (gov.budgetEnforcement === "degrade_fast") {
        const fast = input.fastProvider ?? null;
        const eligibleFast =
          fast && (!gov.airGapLocalOnly || isLocalLoopbackProvider(fast)) ? fast : null;
        if (eligibleFast && eligibleFast.id !== config.id) {
          config = eligibleFast;
          degradedByBudget = true;
        }
      }
    }
  }

  return { config, fallbackProviders, repairConfig, degradedByBudget };
}
