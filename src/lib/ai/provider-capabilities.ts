import { isVisionModelName } from "./model-capabilities";
import type { ProviderType, ResolvedProviderConfig } from "./provider-factory";

export function clampTemperature(
  providerType: ProviderType,
  temperature: number
): number {
  const safe = Number.isFinite(temperature) ? temperature : 0.4;
  if (providerType === "anthropic") {
    return Math.max(0, Math.min(1, safe));
  }
  return Math.max(0, Math.min(2, safe));
}

export function isReasoningModel(
  model: string,
  cfg?: Pick<ResolvedProviderConfig, "options"> | null
): boolean {
  const override = cfg?.options?.isReasoningModelOverride;
  if (override === "enabled") return true;
  if (override === "disabled") return false;

  const m = model.toLowerCase();
  return (
    /\b(o1|o3|o4)(-|\b)/.test(m) ||
    m.includes("gpt-5") ||
    m.includes("gpt-6") ||
    m.includes("deepseek-r1") ||
    m.includes("deepseek-reasoner") ||
    m.includes("qwq") ||
    m.includes("qwen3") ||
    m.includes("grok-3-mini") ||
    /gemini-(2\.5|[3-9])/.test(m) ||
    m.includes("claude-3-7") ||
    m.includes("claude-3.7") ||
    m.includes("claude-sonnet-4") ||
    m.includes("claude-opus-4") ||
    m.includes("claude-4") ||
    m.includes("thinking")
  );
}

export function supportsNativeStructuredOutput(
  providerType: ProviderType,
  cfg?: Pick<ResolvedProviderConfig, "options"> | null
): boolean {
  const override = cfg?.options?.supportsStructuredOutputOverride;
  if (override === "enabled") return true;
  if (override === "disabled") return false;

  return (
    providerType === "openai" ||
    providerType === "google" ||
    providerType === "anthropic"
  );
}

export function supportsVisionModel(
  providerType: ProviderType,
  model: string,
  cfg?: Pick<ResolvedProviderConfig, "options"> | null
): boolean {
  const override = cfg?.options?.supportsVisionOverride;
  if (override === "enabled") return true;
  if (override === "disabled") return false;
  return isVisionModelName(providerType, model);
}

export function getEffectiveMaxTokens(
  cfg: ResolvedProviderConfig,
  requested: number
): number {
  if (!cfg.maxTokens || cfg.maxTokens <= 0) return requested;
  return Math.min(requested, cfg.maxTokens);
}
