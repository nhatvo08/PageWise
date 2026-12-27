import { isOfficialProviderBaseUrl } from "./provider-endpoint-security";
import {
  resolveOpenAiApiMode,
  type AiProviderOptions,
} from "./provider-options";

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
  return (
    /\b(o1|o3|o4)(-|\b)/.test(modelLower) ||
    modelLower.includes("gpt-5") ||
    modelLower.includes("gpt-6")
  );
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
    modelLower.includes("gpt-5") ||
    modelLower.includes("gpt-6")
  );
}

export function isVisionModelName(providerType: string, model: string): boolean {
  const m = model.trim().toLowerCase();
  if (providerType === "google") return m.includes("gemini");
  if (providerType === "anthropic") return m.includes("claude");
  if (providerType === "openai") {
    return (
      m.includes("gpt-4") ||
      m.includes("gpt-5") ||
      m.includes("gpt-6") ||
      m.includes("o1") ||
      m.includes("o3") ||
      m.includes("o4")
    );
  }
  return (
    m.includes("vision") ||
    m.includes("vl") ||
    m.includes("gpt-4") ||
    m.includes("gpt-5") ||
    m.includes("gpt-6") ||
    m.includes("o1") ||
    m.includes("o3") ||
    m.includes("o4") ||
    m.includes("gemini") ||
    m.includes("claude") ||
    m.includes("llava") ||
    m.includes("pixtral") ||
    m.includes("gemma3") ||
    m.includes("gemma-3")
  );
}

function resolveReasoningSupport(
  providerType: ModelProviderProtocol,
  modelLower: string,
  override: "auto" | "enabled" | "disabled"
): boolean {
  if (override === "enabled") return true;
  if (override === "disabled") return false;
  if (providerType === "google") {
    return (
      modelLower.includes("gemini-2.5") ||
      isGemini3OrNewer(modelLower) ||
      modelLower.includes("thinking")
    );
  }
  if (providerType === "openai") return isOpenAiReasoningModel(modelLower);
  if (providerType === "anthropic") return isAnthropicThinkingModel(modelLower);
  return isCompatReasoningModel(modelLower);
}

export function resolveModelCapabilities(
  input: CapabilityInput
): ModelCapabilities {
  const { providerType, model, baseUrl = "", options } = input;
  const m = model.trim().toLowerCase();
  const cleanBaseUrl = baseUrl.trim().replace(/\/+$/, "");

  const resolvedOpenAiApiMode = resolveOpenAiApiMode({
    providerType,
    options,
    baseUrl: cleanBaseUrl,
  });

  // Vision
  const visionOverride = options?.supportsVisionOverride ?? "auto";
  const supportsVision =
    visionOverride === "enabled"
      ? true
      : visionOverride === "disabled"
        ? false
        : isVisionModelName(providerType, m);

  // Reasoning
  const supportsReasoning = resolveReasoningSupport(
    providerType,
    m,
    options?.isReasoningModelOverride ?? "auto"
  );

  // Native provider capabilities (server-executed tools require official hosts;
  // custom third-party relays often reject official-only tool schemas with 400)
  const isOfficialHost = isOfficialProviderBaseUrl(providerType, cleanBaseUrl);
  const isGoogleModern = providerType === "google" && isGemini2OrNewer(m);
  const isGoogleMixed = providerType === "google" && isGemini3OrNewer(m);
  const isOpenAiResponses =
    providerType === "openai" && resolvedOpenAiApiMode === "responses";
  const isAnthropicModern = providerType === "anthropic" && m.includes("claude");

  const supportsNativeWebSearch =
    isOfficialHost &&
    (isGoogleModern || isOpenAiResponses || isAnthropicModern);
  const supportsFallbackWebSearch = !supportsNativeWebSearch;
  const supportsNativeUrlContext =
    isOfficialHost && (isGoogleModern || isAnthropicModern);
  const supportsFallbackUrlFetch = !supportsNativeUrlContext;
  const supportsNativeCodeExecution =
    isOfficialHost &&
    (isGoogleModern || isOpenAiResponses || isAnthropicModern);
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
