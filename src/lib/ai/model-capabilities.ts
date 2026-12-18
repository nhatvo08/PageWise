import type { AiProviderOptions } from "./provider-options";

export type ModelProviderProtocol =
  | "openai-compatible"
  | "openai"
  | "google"
  | "anthropic";

export interface ModelCapabilities {
  providerType: ModelProviderProtocol;
  resolvedOpenAiApiMode: "responses" | "chat";
  supportsVision: boolean;
  supportsPdfNative: boolean;
  supportsAudioNative: boolean;
  supportsReasoning: boolean;
  supportsReasoningEffort: boolean;
  supportsThinkingBudget: boolean;
  supportsNativeWebSearch: boolean;
  supportsFallbackWebSearch: boolean;
  supportsNativeUrlContext: boolean;
  supportsFallbackUrlFetch: boolean;
  supportsNativeCodeExecution: boolean;
  supportsFallbackCodeExecution: boolean;
  supportsFunctionCalling: boolean;
  supportsMixedProviderAndCustomTools: boolean;
  supportsPromptCaching: boolean;
  /** True when model emits <think> tags or reasoning_content on OpenAI-compatible gateways */
  usesTagReasoningExtraction: boolean;
}

export interface CapabilityInput {
  providerType: ModelProviderProtocol;
  model: string;
  baseUrl?: string;
  options?: Partial<AiProviderOptions> | null;
}

function isGemini3OrNewer(modelLower: string): boolean {
  const m = /gemini-(\d+)(?:\.(\d+))?/.exec(modelLower);
  if (!m) return false;
  const major = Number(m[1]);
  return Number.isFinite(major) && major >= 3;
}

function isGemini2OrNewer(modelLower: string): boolean {
  const m = /gemini-(\d+)(?:\.(\d+))?/.exec(modelLower);
  if (!m) return false;
  const major = Number(m[1]);
  return Number.isFinite(major) && major >= 2;
}

function isOpenAiReasoningModel(modelLower: string): boolean {
  return /\b(o1|o3|o4)(-|\b)/.test(modelLower) || modelLower.includes("gpt-5");
}

function isAnthropicThinkingModel(modelLower: string): boolean {
  return (
    modelLower.includes("claude-3-7") ||
    modelLower.includes("claude-3.7") ||
    modelLower.includes("claude-sonnet-4") ||
    modelLower.includes("claude-opus-4") ||
    modelLower.includes("claude-haiku-4") ||
    modelLower.includes("claude-4")
  );
}

function isCompatReasoningModel(modelLower: string): boolean {
  return (
    modelLower.includes("deepseek-r1") ||
    modelLower.includes("deepseek-reasoner") ||
    modelLower.includes("qwq") ||
    modelLower.includes("qwen3") ||
    modelLower.includes("qwen-3") ||
    modelLower.includes("thinking") ||
    modelLower.includes("grok-3-mini") ||
    /\b(o1|o3|o4)(-|\b)/.test(modelLower) ||
    modelLower.includes("gpt-5")
  );
}

export function resolveModelCapabilities(
  input: CapabilityInput
): ModelCapabilities {
  const { providerType, model, baseUrl = "", options } = input;
  const m = model.trim().toLowerCase();
  const cleanBaseUrl = baseUrl.trim().replace(/\/+$/, "");

  const openaiApiModeOpt = options?.openaiApiMode ?? "auto";
  const resolvedOpenAiApiMode: "responses" | "chat" =
    providerType === "openai"
      ? openaiApiModeOpt === "chat"
        ? "chat"
        : openaiApiModeOpt === "responses"
          ? "responses"
          : cleanBaseUrl
            ? "chat"
            : "responses"
      : "chat";

  // Vision
  const visionOverride = options?.supportsVisionOverride ?? "auto";
  let supportsVision = false;
  if (visionOverride === "enabled") {
    supportsVision = true;
  } else if (visionOverride === "disabled") {
    supportsVision = false;
  } else if (providerType === "google") {
    supportsVision = m.includes("gemini");
  } else if (providerType === "anthropic") {
    supportsVision = m.includes("claude");
  } else if (providerType === "openai") {
    supportsVision =
      m.includes("gpt-4") ||
      m.includes("gpt-5") ||
      m.includes("o1") ||
      m.includes("o3") ||
      m.includes("o4");
  } else {
    supportsVision =
      m.includes("vision") ||
      m.includes("vl") ||
      m.includes("gpt-4") ||
      m.includes("gpt-5") ||
      m.includes("o1") ||
      m.includes("o3") ||
      m.includes("o4") ||
      m.includes("gemini") ||
      m.includes("claude") ||
      m.includes("llava") ||
      m.includes("pixtral") ||
      m.includes("gemma3") ||
      m.includes("gemma-3");
  }

  // Reasoning
  const reasoningOverride = options?.isReasoningModelOverride ?? "auto";
  let supportsReasoning = false;
  if (reasoningOverride === "enabled") {
    supportsReasoning = true;
  } else if (reasoningOverride === "disabled") {
    supportsReasoning = false;
  } else if (providerType === "google") {
    supportsReasoning =
      m.includes("gemini-2.5") ||
      isGemini3OrNewer(m) ||
      m.includes("thinking");
  } else if (providerType === "openai") {
    supportsReasoning = isOpenAiReasoningModel(m);
  } else if (providerType === "anthropic") {
    supportsReasoning = isAnthropicThinkingModel(m);
  } else {
    supportsReasoning = isCompatReasoningModel(m);
  }

  // Native provider capabilities
  const isGoogleModern = providerType === "google" && isGemini2OrNewer(m);
  const isGoogleMixed = providerType === "google" && isGemini3OrNewer(m);
  const isOpenAiResponses =
    providerType === "openai" && resolvedOpenAiApiMode === "responses";
  const isAnthropicModern = providerType === "anthropic" && m.includes("claude");

  const supportsNativeWebSearch =
    isGoogleModern || isOpenAiResponses || isAnthropicModern;
  const supportsFallbackWebSearch = !supportsNativeWebSearch;
  const supportsNativeUrlContext = isGoogleModern || isAnthropicModern;
  const supportsFallbackUrlFetch = !supportsNativeUrlContext;
  const supportsNativeCodeExecution =
    isGoogleModern || isOpenAiResponses || isAnthropicModern;
  const supportsFallbackCodeExecution = !supportsNativeCodeExecution;

  const supportsPdfNative =
    (providerType === "google" && m.includes("gemini")) ||
    isAnthropicModern ||
    isOpenAiResponses;

  const supportsAudioNative =
    providerType === "google" && m.includes("gemini");

  const supportsReasoningEffort =
    supportsReasoning &&
    (providerType === "openai" ||
      providerType === "google" ||
      providerType === "anthropic" ||
      providerType === "openai-compatible");

  const supportsThinkingBudget =
    supportsReasoning &&
    (providerType === "google" || providerType === "anthropic");

  const supportsFunctionCalling = true;
  const supportsMixedProviderAndCustomTools =
    providerType === "google" ? isGoogleMixed : true;

  const supportsPromptCaching = providerType === "anthropic";
  const usesTagReasoningExtraction =
    providerType === "openai-compatible" && supportsReasoning;

  return {
    providerType,
    resolvedOpenAiApiMode,
    supportsVision,
    supportsPdfNative,
    supportsAudioNative,
    supportsReasoning,
    supportsReasoningEffort,
    supportsThinkingBudget,
    supportsNativeWebSearch,
    supportsFallbackWebSearch,
    supportsNativeUrlContext,
    supportsFallbackUrlFetch,
    supportsNativeCodeExecution,
    supportsFallbackCodeExecution,
    supportsFunctionCalling,
    supportsMixedProviderAndCustomTools,
    supportsPromptCaching,
    usesTagReasoningExtraction,
  };
}
