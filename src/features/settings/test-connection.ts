import { embed, generateText } from "ai";
import { combineAbortSignals } from "@/lib/ai/abort";
import {
  createEmbeddingModelFromConfig,
  createLanguageModelFromConfig,
  getEffectiveTimeoutMs,
  getProviderById,
  isReasoningModel,
  normalizeProviderBaseUrl,
  type ProviderType,
  type ResolvedProviderConfig,
} from "@/lib/ai/provider-factory";
import { requiresApiKeyReentry } from "@/lib/ai/provider-endpoint-security";
import { clearEndpointCompatHints } from "@/lib/ai/endpoint-compat-cache";
import { getAiFailure, type AiFailureSource } from "@/lib/ai/provider-error";
import { resetProviderHealth } from "@/lib/ai/provider-health";
import {
  hasCachedResponsesModeFallback,
  isChatCompletionsDisabledError,
} from "@/lib/ai/openai-auto-responses";
import { optionsForEndpoint } from "@/lib/ai/provider-options";
import { ApiError } from "@/shared/api/route-handler";
import type { TestProviderInput } from "./schemas";

type TestConnectionResult =
  | {
      ok: true;
      latencyMs: number;
      reply: string;
      embeddingDim?: number;
      detectedApiMode?: "responses";
    }
  | { ok: false; error: string; source?: AiFailureSource };

function extractResponseBodyDetail(cause: Error): string {
  if (
    !("responseBody" in cause) ||
    typeof cause.responseBody !== "string" ||
    !cause.responseBody.trim()
  ) {
    return "";
  }
  const raw = cause.responseBody.trim();
  try {
    const parsed: unknown = JSON.parse(raw);
    if (parsed && typeof parsed === "object" && !Array.isArray(parsed)) {
      const rec = parsed as Record<string, unknown>;
      const nested =
        rec.error && typeof rec.error === "object" && !Array.isArray(rec.error)
          ? (rec.error as Record<string, unknown>)
          : rec;
      const code = typeof nested.code === "string" ? nested.code.trim() : "";
      const msg =
        typeof nested.message === "string"
          ? nested.message.trim()
          : typeof rec.message === "string"
            ? rec.message.trim()
            : "";
      const combined = [code, msg].filter(Boolean).join(": ");
      if (combined) return combined.slice(0, 260);
    }
  } catch {
    // Fall through to raw snippet
  }
  return raw.slice(0, 260);
}

function connectionError(err: unknown): string {
  const cause = err instanceof Error && "lastError" in err ? err.lastError : err;
  if (!(cause instanceof Error)) return "Failed to connect to AI provider";
  const bodyDetail = extractResponseBodyDetail(cause);
  if ("statusCode" in cause && typeof cause.statusCode === "number") {
    const baseMsg = cause.message?.trim() || "";
    const detail =
      bodyDetail && !baseMsg.toLowerCase().includes(bodyDetail.toLowerCase())
        ? baseMsg && !/^(bad request|forbidden|unauthorized|not found|internal server error)$/i.test(baseMsg)
          ? `${baseMsg} (${bodyDetail})`
          : bodyDetail
        : baseMsg || bodyDetail || "Request failed";
    return `HTTP ${cause.statusCode} · ${detail}`;
  }
  return bodyDetail ? `${cause.message} (${bodyDetail})` : cause.message;
}

function connectionErrorSource(err: unknown): AiFailureSource {
  return getAiFailure(err)?.source ?? "provider";
}

async function runWithSingleTransientRetry<T>(
  fn: () => Promise<T>,
  signal?: AbortSignal
): Promise<T> {
  try {
    return await fn();
  } catch (err) {
    if (signal?.aborted || !getAiFailure(err)?.temporary) throw err;
    await new Promise((resolve) => setTimeout(resolve, 200));
    if (signal?.aborted) throw err;
    return fn();
  }
}

async function runTextConnectivityCheck(
  config: ResolvedProviderConfig
): Promise<string> {
  const model = createLanguageModelFromConfig(config);
  const reasoning = isReasoningModel(config.model, config);
  const timeoutMs = getEffectiveTimeoutMs(config, 25_000);
  const abortSignal = combineAbortSignals(undefined, timeoutMs);
  const result = await runWithSingleTransientRetry(
    () =>
      generateText({
        model,
        maxRetries: 0,
        system: "You are a connectivity test assistant.",
        prompt: "Reply with exactly: OK",
        maxOutputTokens: reasoning ? 256 : 32,
        ...(reasoning ? {} : { temperature: 0 }),
        ...(abortSignal ? { abortSignal } : {}),
      }),
    abortSignal
  );
  return result.text.trim().slice(0, 100) || "OK";
}

function resolveTestConfig(parsed: TestProviderInput): ResolvedProviderConfig {
  if (!parsed.providerId) {
    if (!parsed.providerType || !parsed.model?.trim()) {
      throw new ApiError(400, "Provider type and model are required");
    }
    return {
      id: "test",
      name: parsed.name?.trim() || "test",
      providerType: parsed.providerType as ProviderType,
      baseUrl: normalizeProviderBaseUrl(parsed.baseUrl || ""),
      apiKey: parsed.apiKey?.trim() || "",
      model: parsed.model.trim(),
      embeddingModel: parsed.embeddingModel?.trim() || "",
      temperature: 0.1,
      maxTokens: 128,
      options: optionsForEndpoint({ ...parsed, providerType: parsed.providerType }),
    };
  }

  const saved = getProviderById(parsed.providerId);
  if (!saved) {
    throw new ApiError(404, "Provider not found");
  }
  const nextType = (parsed.providerType ?? saved.providerType) as ProviderType;
  const nextBaseUrl =
    parsed.baseUrl !== undefined
      ? normalizeProviderBaseUrl(parsed.baseUrl)
      : saved.baseUrl;
  const explicitApiKey =
    parsed.apiKey && parsed.apiKey.trim().length > 0 ? parsed.apiKey.trim() : "";

  if (
    requiresApiKeyReentry({
      savedProviderType: saved.providerType,
      savedBaseUrl: saved.baseUrl,
      nextProviderType: nextType,
      nextBaseUrl,
      hasStoredKey: Boolean(saved.apiKey),
      hasNewKey: Boolean(explicitApiKey),
      clearApiKey: parsed.clearApiKey,
    })
  ) {
    throw new ApiError(
      400,
      "Changing the provider type or base URL requires re-entering the API key. The stored key is never sent to a different endpoint."
    );
  }

  return {
    ...saved,
    name: parsed.name?.trim() || saved.name,
    providerType: nextType,
    baseUrl: nextBaseUrl,
    apiKey: parsed.clearApiKey ? "" : explicitApiKey || saved.apiKey,
    decryptError:
      parsed.clearApiKey || Boolean(explicitApiKey) ? false : saved.decryptError,
    model: parsed.model?.trim() || saved.model,
    embeddingModel:
      parsed.embeddingModel !== undefined
        ? parsed.embeddingModel.trim()
        : saved.embeddingModel,
    options: optionsForEndpoint({
      providerType: nextType,
      baseUrl: parsed.baseUrl,
      options: { ...saved.options, ...parsed.options },
    }),
  };
}

async function runEmbeddingConnectivityCheck(
  config: ResolvedProviderConfig,
  start: number
): Promise<TestConnectionResult> {
  const embedModel = createEmbeddingModelFromConfig(config);
  if (!embedModel) {
    throw new ApiError(
      400,
      "No valid embedding model configured for this provider"
    );
  }
  try {
    const embedTimeoutMs = getEffectiveTimeoutMs(config, 20_000);
    const embedSignal = combineAbortSignals(undefined, embedTimeoutMs);
    const { embedding } = await runWithSingleTransientRetry(
      () =>
        embed({
          model: embedModel,
          maxRetries: 0,
          value: "PageWise embedding connectivity check",
          ...(embedSignal ? { abortSignal: embedSignal } : {}),
        }),
      embedSignal
    );
    return {
      ok: true,
      latencyMs: Date.now() - start,
      embeddingDim: embedding.length,
      reply: `Embedding OK (${embedding.length}d)`,
    };
  } catch (err) {
    return {
      ok: false,
      error: connectionError(err),
      source: connectionErrorSource(err),
    };
  }
}

async function runChatConnectivityCheckWithFallback(
  config: ResolvedProviderConfig,
  start: number
): Promise<TestConnectionResult> {
  try {
    const reply = await runTextConnectivityCheck(config);
    const detectedResponses =
      config.options.openaiApiMode === "auto" &&
      Boolean(config.baseUrl) &&
      (config.providerType === "openai-compatible" ||
        config.providerType === "openai") &&
      hasCachedResponsesModeFallback(config.baseUrl);
    return {
      ok: true,
      latencyMs: Date.now() - start,
      reply,
      ...(detectedResponses ? { detectedApiMode: "responses" as const } : {}),
    };
  } catch (err) {
    const primaryError = connectionError(err);
    const isOpenAiFamily =
      config.providerType === "openai-compatible" ||
      (config.providerType === "openai" && Boolean(config.baseUrl));
    if (isOpenAiFamily && isChatCompletionsDisabledError(primaryError)) {
      if (config.options.openaiApiMode === "auto") {
        try {
          const reply = await runTextConnectivityCheck({
            ...config,
            options: { ...config.options, openaiApiMode: "responses" },
          });
          return {
            ok: true,
            latencyMs: Date.now() - start,
            reply,
            detectedApiMode: "responses",
          };
        } catch (fallbackErr) {
          return {
            ok: false,
            error: connectionError(fallbackErr),
            source: connectionErrorSource(fallbackErr),
          };
        }
      }
      return {
        ok: false,
        error: `${primaryError} (Tip: switch API protocol to OpenAI Responses)`,
        source: "config",
      };
    }
    return {
      ok: false,
      error: primaryError,
      source: connectionErrorSource(err),
    };
  }
}

export async function testProviderConnection(
  parsed: TestProviderInput
): Promise<TestConnectionResult> {
  const config = resolveTestConfig(parsed);
  if (config.baseUrl) clearEndpointCompatHints(config.baseUrl);
  if (config.id && config.id !== "test") resetProviderHealth(config.id);
  const start = Date.now();
  if (parsed.testEmbedding) {
    return runEmbeddingConnectivityCheck(config, start);
  }
  return runChatConnectivityCheckWithFallback(config, start);
}
