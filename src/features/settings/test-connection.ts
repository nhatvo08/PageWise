import { embed, generateText } from "ai";
import {
  createEmbeddingModelFromConfig,
  createLanguageModelFromConfig,
  getEffectiveTimeoutMs,
  getProviderById,
  isReasoningModel,
  normalizeProviderBaseUrl,
  normalizeProviderOptions,
  type ProviderType,
  type ResolvedProviderConfig,
} from "@/lib/ai/provider-factory";
import { requiresApiKeyReentry } from "@/lib/ai/provider-endpoint-security";
import { ApiError } from "@/shared/api/route-handler";
import type { TestProviderInput } from "./schemas";

export async function testProviderConnection(parsed: TestProviderInput): Promise<
  | {
      ok: true;
      latencyMs: number;
      reply: string;
      embeddingDim?: number;
    }
  | { ok: false; error: string }
> {
  let config: ResolvedProviderConfig | null = null;

  if (parsed.providerId) {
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

    config = {
      ...saved,
      name: parsed.name?.trim() || saved.name,
      providerType: nextType,
      baseUrl: nextBaseUrl,
      apiKey: parsed.clearApiKey
        ? ""
        : explicitApiKey
          ? explicitApiKey
          : saved.apiKey,
      decryptError:
        parsed.clearApiKey || Boolean(explicitApiKey)
          ? false
          : saved.decryptError,
      model: parsed.model?.trim() || saved.model,
      embeddingModel:
        parsed.embeddingModel !== undefined
          ? parsed.embeddingModel.trim()
          : saved.embeddingModel,
      options: parsed.options
        ? normalizeProviderOptions({ ...saved.options, ...parsed.options })
        : saved.options,
    };
  } else {
    if (!parsed.providerType || !parsed.model?.trim()) {
      throw new ApiError(400, "Provider type and model are required");
    }
    config = {
      id: "test",
      name: parsed.name?.trim() || "test",
      providerType: parsed.providerType as ProviderType,
      baseUrl: normalizeProviderBaseUrl(parsed.baseUrl || ""),
      apiKey: parsed.apiKey?.trim() || "",
      model: parsed.model.trim(),
      embeddingModel: parsed.embeddingModel?.trim() || "",
      temperature: 0.1,
      maxTokens: 128,
      options: normalizeProviderOptions(parsed.options),
    };
  }

  const start = Date.now();

  if (parsed.testEmbedding) {
    const embedModel = createEmbeddingModelFromConfig(config);
    if (!embedModel) {
      throw new ApiError(
        400,
        "No valid embedding model configured for this provider"
      );
    }
    try {
      const { embedding } = await embed({
        model: embedModel,
        value: "PageWise embedding connectivity check",
        abortSignal: AbortSignal.timeout(getEffectiveTimeoutMs(config, 20_000)),
      });
      return {
        ok: true,
        latencyMs: Date.now() - start,
        embeddingDim: embedding.length,
        reply: `Embedding OK (${embedding.length}d)`,
      };
    } catch (err) {
      const message =
        err instanceof Error ? err.message : "Embedding connectivity check failed";
      return { ok: false, error: message };
    }
  }

  try {
    const model = createLanguageModelFromConfig(config);
    const reasoning = isReasoningModel(config.model, config);
    const result = await generateText({
      model,
      prompt: "Reply with exactly: OK",
      maxOutputTokens: reasoning ? 256 : 32,
      ...(reasoning ? {} : { temperature: 0 }),
      abortSignal: AbortSignal.timeout(getEffectiveTimeoutMs(config, 25_000)),
    });

    return {
      ok: true,
      latencyMs: Date.now() - start,
      reply: result.text.trim().slice(0, 100) || "OK",
    };
  } catch (err) {
    const message =
      err instanceof Error ? err.message : "Failed to connect to AI provider";
    return { ok: false, error: message };
  }
}
