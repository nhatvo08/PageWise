import type { ProviderFormState } from "./types";

export function isLocalAi(form: Pick<ProviderFormState, "providerType" | "baseUrl">) {
  if (form.providerType !== "openai-compatible") return false;
  try {
    const url = new URL(form.baseUrl);
    return ["http:", "https:"].includes(url.protocol) &&
      ["localhost", "127.0.0.1", "[::1]"].includes(url.hostname);
  } catch { return false; }
}

export function applyLocalAiPreset(form: ProviderFormState): ProviderFormState {
  if (!isLocalAi(form)) return form;
  return {
    ...form,
    maxTokens: Math.min(form.maxTokens || 2048, 2048),
    options: {
      ...form.options,
      contextWindow: Math.min(form.options.contextWindow || 8192, 8192),
      timeoutMs: Math.max(form.options.timeoutMs || 0, 180000),
      jsonRepair: "strict",
    },
  };
}
