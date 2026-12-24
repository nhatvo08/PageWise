import { createOpenAICompatible } from "@ai-sdk/openai-compatible";
import { createOpenAI } from "@ai-sdk/openai";
import { createGoogleGenerativeAI } from "@ai-sdk/google";
import { createAnthropic } from "@ai-sdk/anthropic";
import type { LanguageModelV4, EmbeddingModelV4 } from "@ai-sdk/provider";
import { eq, desc } from "drizzle-orm";
import { getDb, schema } from "@/db";
import { decryptSecret } from "@/lib/crypto";
import {
  isOfficialOpenAiBaseUrl,
  normalizeProviderBaseUrl,
  resolveSdkBaseUrl,
} from "./provider-endpoint-security";
import {
  getProviderModelForRole,
  parseProviderModelsJson,
  type ProviderModelEntry,
  type ProviderModelRole,
} from "./provider-models";
import {
  getOpenAICompatibleProviderKey,
  parseProviderOptionsJson,
  resolveOpenAiApiMode,
  sanitizeCustomHeaders,
  type AiProviderOptions,
} from "./provider-options";
import { createProviderRequestFetch } from "./provider-request-fetch";
import { AiCredentialsError } from "./provider-error";
import {
  createOpenAiResponsesCompatFetch,
  getCaseInsensitiveHeader,
} from "./openai-responses-compat";

export {
  applyModelSystemPrefix,
  buildAiSdkProviderOptions,
  buildGenerationCallParams,
  DEFAULT_PROVIDER_OPTIONS,
  getEffectiveTimeoutMs,
  getOpenAICompatibleProviderKey,
  normalizeProviderOptions,
  parseProviderOptionsJson,
  resolveOpenAiApiMode,
  sanitizeCustomBody,
  sanitizeCustomHeaders,
  sanitizeCustomQueryParams,
  serializeProviderOptions,
  type AiProviderOptions,
} from "./provider-options";

export type ProviderType =
  | "openai-compatible"
  | "openai"
  | "google"
  | "anthropic";

export interface ResolvedProviderConfig {
  id: string;
  providerKey?: string;
  name: string;
  providerType: ProviderType;
  baseUrl: string;
  apiKey: string;
  model: string;
  embeddingModel: string;
  temperature: number;
  maxTokens: number;
  options: AiProviderOptions;
  models?: ProviderModelEntry[];
  decryptError?: boolean;
  taskBinding?: import("./task-model-binding").TaskModelBinding;
}

export { normalizeProviderBaseUrl };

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

  const m = model.toLowerCase();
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

export function getEffectiveMaxTokens(
  cfg: ResolvedProviderConfig,
  requested: number
): number {
  if (!cfg.maxTokens || cfg.maxTokens <= 0) return requested;
  return Math.min(requested, cfg.maxTokens);
}

export function createLanguageModelFromConfig(cfg: ResolvedProviderConfig): import("ai").LanguageModel {
  return createSdkLanguageModel(cfg);
}

export function createSdkLanguageModel(cfg: ResolvedProviderConfig): LanguageModelV4 {
  const model = buildLanguageModel(cfg);
  return cfg.taskBinding?.language(model) ?? model;
}

function buildLanguageModel(cfg:ResolvedProviderConfig): LanguageModelV4 {
  if (cfg.decryptError) {
    throw new AiCredentialsError(
      `API key for provider "${cfg.name}" could not be decrypted. Please re-enter it in Settings.`
    );
  }

  const { providerType, apiKey, model, name, options } = cfg;
  const cleanBaseUrl = normalizeProviderBaseUrl(cfg.baseUrl);
  const sdkApiKey = cleanBaseUrl
    ? apiKey || "not-required"
    : process.env.PAGEWISE_PUBLIC === "1"
      ? apiKey
      : apiKey || undefined;
  const customHeaders = sanitizeCustomHeaders(options?.customHeaders);
  const requestFetch = createProviderRequestFetch(options, { providerType, timeoutMs: options?.timeoutMs });
  const headersOption =
    Object.keys(customHeaders).length > 0 ? customHeaders : undefined;
  const openAiApiMode = resolveOpenAiApiMode({
    providerType,
    options,
    baseUrl: cfg.baseUrl,
  });

  switch (providerType) {
    case "google": {
      const googleBaseUrl = resolveSdkBaseUrl("google", cleanBaseUrl);
      const google = createGoogleGenerativeAI({
        apiKey: sdkApiKey,
        baseURL: googleBaseUrl || undefined,
        headers: headersOption,
        fetch: requestFetch,
      });
      return google(model);
    }
    case "anthropic": {
      const anthropicBaseUrl = resolveSdkBaseUrl("anthropic", cleanBaseUrl);
      const anthropic = createAnthropic({
        apiKey: sdkApiKey,
        baseURL: anthropicBaseUrl || undefined,
        headers: headersOption,
        fetch: requestFetch,
      });
      return anthropic(model);
    }
    case "openai": {
      const usesCustomResponses =
        openAiApiMode === "responses" && !isOfficialOpenAiBaseUrl(cleanBaseUrl);
      const customUserAgent = usesCustomResponses
        ? getCaseInsensitiveHeader(customHeaders, "user-agent")
        : undefined;
      const openai = createOpenAI({
        apiKey: sdkApiKey,
        baseURL: cleanBaseUrl || undefined,
        headers: headersOption,
        fetch: usesCustomResponses
          ? createOpenAiResponsesCompatFetch(customUserAgent, requestFetch)
          : requestFetch,
      });
      return openAiApiMode === "responses"
        ? openai.responses(model)
        : openai.chat(model);
    }
    case "openai-compatible":
    default: {
      const compatBaseUrl = cleanBaseUrl || "https://api.openai.com/v1";
      if (openAiApiMode === "responses") {
        // Custom endpoints that implement the OpenAI Responses protocol use
        // the official OpenAI SDK so its /responses request and stream formats
        // stay aligned with native OpenAI. The provider key remains "openai"
        // for SDK-level provider options.
        const customUserAgent = getCaseInsensitiveHeader(
          customHeaders,
          "user-agent"
        );
        const openai = createOpenAI({
          apiKey: apiKey || "not-required",
          baseURL: compatBaseUrl,
          headers: headersOption,
          fetch: createOpenAiResponsesCompatFetch(
            customUserAgent,
            requestFetch
          ),
        });
        return openai.responses(model);
      }
      const compat = createOpenAICompatible({
        name: getOpenAICompatibleProviderKey(cfg.providerKey || name),
        supportsStructuredOutputs: supportsNativeStructuredOutput(providerType, cfg),
        baseURL: compatBaseUrl,
        apiKey: apiKey || "not-required",
        headers: headersOption,
        fetch: requestFetch,
      });
      return compat.chatModel(model);
    }
  }
}

export function createEmbeddingModelFromConfig(
  cfg: ResolvedProviderConfig
): EmbeddingModelV4 | null {
  const model = buildEmbeddingModel(cfg);
  return model && cfg.taskBinding ? cfg.taskBinding.embedding(model) : model;
}

function buildEmbeddingModel(cfg: ResolvedProviderConfig): EmbeddingModelV4 | null {
  if (!cfg.embeddingModel || cfg.decryptError) return null;
  const { providerType, apiKey, embeddingModel, name, options } = cfg;
  const cleanBaseUrl = normalizeProviderBaseUrl(cfg.baseUrl);
  const sdkApiKey = cleanBaseUrl
    ? apiKey || "not-required"
    : process.env.PAGEWISE_PUBLIC === "1"
      ? apiKey
      : apiKey || undefined;
  const customHeaders = sanitizeCustomHeaders(options?.customHeaders);
  const requestFetch = createProviderRequestFetch(options, { providerType, timeoutMs: options?.timeoutMs });
  const headersOption =
    Object.keys(customHeaders).length > 0 ? customHeaders : undefined;

  switch (providerType) {
    case "google": {
      const googleBaseUrl = resolveSdkBaseUrl("google", cleanBaseUrl);
      const google = createGoogleGenerativeAI({
        apiKey: sdkApiKey,
        baseURL: googleBaseUrl || undefined,
        headers: headersOption,
        fetch: requestFetch,
      });
      return google.embeddingModel(embeddingModel);
    }
    case "openai": {
      const openai = createOpenAI({
        apiKey: sdkApiKey,
        baseURL: cleanBaseUrl || undefined,
        headers: headersOption,
        fetch: requestFetch,
      });
      return openai.embeddingModel(embeddingModel);
    }
    case "openai-compatible": {
      const compatBaseUrl = cleanBaseUrl || "https://api.openai.com/v1";
      const compat = createOpenAICompatible({
        name: getOpenAICompatibleProviderKey(cfg.providerKey || name),
        baseURL: compatBaseUrl,
        apiKey: apiKey || "not-required",
        headers: headersOption,
        fetch: requestFetch,
      });
      return compat.embeddingModel(embeddingModel);
    }
    case "anthropic":
    default:
      return null;
  }
}

function rowToConfig(
  row: typeof schema.aiProviders.$inferSelect,
  role: ProviderModelRole = "chat"
): ResolvedProviderConfig {
  let apiKey = "";
  let decryptError = false;
  if (row.apiKeyEncrypted) {
    try {
      apiKey = decryptSecret(row.apiKeyEncrypted);
    } catch {
      decryptError = true;
    }
  }
  const providerType = row.providerType as ProviderType;
  const models = parseProviderModelsJson(row.modelsJson, {
    fallbackChatModel: row.model,
    fallbackEmbeddingModel: row.embeddingModel,
  });
  return {
    id: row.id,
    providerKey: row.providerKey || undefined,
    name: row.name,
    providerType,
    baseUrl: normalizeProviderBaseUrl(row.baseUrl),
    apiKey,
    model:
      role === "embedding"
        ? getProviderModelForRole(models, "chat", row.model)
        : getProviderModelForRole(models, role, row.model),
    embeddingModel: getProviderModelForRole(
      models,
      "embedding",
      row.embeddingModel || ""
    ),
    temperature: clampTemperature(providerType, row.temperature),
    maxTokens: row.maxTokens,
    options: parseProviderOptionsJson(row.optionsJson),
    models,
    decryptError,
  };
}

function findProviderRow(providerIdOrKey: string) {
  if (!providerIdOrKey) return null;
  const db = getDb();
  const byId = db
    .select()
    .from(schema.aiProviders)
    .where(eq(schema.aiProviders.id, providerIdOrKey))
    .get();
  if (byId) return byId;
  return (
    db
      .select()
      .from(schema.aiProviders)
      .where(eq(schema.aiProviders.providerKey, providerIdOrKey))
      .get() ?? null
  );
}

export function getProviderById(
  providerId: string, role: ProviderModelRole = "chat"
): ResolvedProviderConfig | null {
  if (!providerId) return null;
  const row = findProviderRow(providerId);
  return row ? rowToConfig(row, role) : null;
}

export function getActiveChatProvider(
  providerId?: string | null
): ResolvedProviderConfig | null {
  const db = getDb();

  if (providerId) {
    const specific = findProviderRow(providerId);
    if (specific) return rowToConfig(specific);
  }

  const def = db
    .select()
    .from(schema.aiProviders)
    .where(eq(schema.aiProviders.isDefaultChat, 1))
    .get();
  if (def) return rowToConfig(def);

  const first = db
    .select()
    .from(schema.aiProviders)
    .orderBy(desc(schema.aiProviders.updatedAt))
    .get();
  if (first) return rowToConfig(first);

  return null;
}

export function getActiveFastProvider(
  fallbackProviderId?: string | null
): ResolvedProviderConfig | null {
  const db = getDb();
  const fast = db
    .select()
    .from(schema.aiProviders)
    .where(eq(schema.aiProviders.isDefaultFast, 1))
    .get();
  if (fast) return rowToConfig(fast, "fast");
  return getActiveChatProvider(fallbackProviderId);
}

export function getActiveVisionProvider(
  providerId?: string | null
): ResolvedProviderConfig | null {
  const db = getDb();

  if (providerId) {
    const specific = findProviderRow(providerId);
    if (specific) return rowToConfig(specific, "vision");
  }

  const vision = db
    .select()
    .from(schema.aiProviders)
    .where(eq(schema.aiProviders.isDefaultVision, 1))
    .get();
  if (vision) return rowToConfig(vision, "vision");

  return getActiveChatProvider();
}

export function getActiveEmbeddingProvider(): ResolvedProviderConfig | null {
  const db = getDb();
  const def = db
    .select()
    .from(schema.aiProviders)
    .where(eq(schema.aiProviders.isDefaultEmbedding, 1))
    .get();
  if (!def || def.providerType === "anthropic") {
    return null;
  }
  const cfg = rowToConfig(def, "embedding");
  if (!cfg.embeddingModel || cfg.decryptError) return null;
  return cfg;
}
