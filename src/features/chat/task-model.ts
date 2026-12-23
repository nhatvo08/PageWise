import type { LanguageModel } from "ai";
import { resolveAiTaskRuntime } from "@/features/settings/server";
import { createLanguageModelFromConfig } from "@/lib/ai/provider-factory";

export function auxiliaryModel(id: "chatCompaction" | "chatSubagent", fallback: LanguageModel) {
  if (
    typeof fallback === "object" &&
    fallback !== null &&
    "provider" in fallback &&
    typeof fallback.provider === "string" &&
    fallback.provider.startsWith("mock")
  ) {
    return fallback;
  }
  const { config, source } = resolveAiTaskRuntime(id);
  if (!config) return fallback;
  if (id === "chatSubagent" && source === "role-default") return fallback;
  return createLanguageModelFromConfig(config);
}
