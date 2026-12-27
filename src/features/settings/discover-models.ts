import {
  getProviderById, normalizeProviderBaseUrl, normalizeProviderOptions,
  sanitizeCustomQueryParams, sanitizeCustomHeaders, type ProviderType,
} from "@/lib/ai/provider-factory";
import {
  requiresApiKeyReentry,
  resolveSdkBaseUrl,
} from "@/lib/ai/provider-endpoint-security";
import { getCompatUserAgentForProtocol } from "@/lib/ai/provider-request-fetch";
import { ApiError } from "@/shared/api/route-handler";
import type { DiscoverModelsInput } from "./schemas";
import { buildRequestHeaders, buildEndpointUrl, fetchJsonWithTimeout } from "./discovery-http";

export interface DiscoveredModel {
  id: string;
  label: string;
  kind: "chat" | "embedding";
  ownedBy?: string;
}

interface DiscoveryContext {
  providerType: ProviderType;
  baseUrl: string;
  apiKey: string;
  customHeaders: Record<string, string>;
  customQueryParams: Record<string, string>;
}

interface OpenAiModelsPayload {
  data?: Array<{ id?: string; name?: string; owned_by?: string }>;
  models?: Array<{ name?: string; model?: string }>;
}

const DISCOVERY_TIMEOUT_MS = 12_000;

function classifyModelKind(id: string, supportedMethods?: string[]): "chat" | "embedding" {
  if (supportedMethods?.length) {
    const hasEmbed = supportedMethods.some((m) => m.toLowerCase().includes("embed"));
    const hasGen = supportedMethods.some((m) => m.toLowerCase().includes("generatecontent"));
    if (hasEmbed && !hasGen) return "embedding";
  }
  const lower = id.toLowerCase();
  const embedKeywords = [
    "embed",
    "bge-",
    "e5-",
    "nomic-embed",
    "mxbai-embed",
    "snowflake-arctic-embed",
  ];
  return embedKeywords.some((kw) => lower.includes(kw)) ? "embedding" : "chat";
}

function deduplicateAndSortModels(models: DiscoveredModel[]): DiscoveredModel[] {
  const seen = new Map<string, DiscoveredModel>();
  for (const m of models) {
    const id = m.id.trim();
    if (!id) continue;
    if (!seen.has(id)) {
      seen.set(id, { ...m, id });
    }
  }
  return Array.from(seen.values()).sort((a, b) => a.id.localeCompare(b.id));
}

function resolveDiscoveryContext(parsed: DiscoverModelsInput): DiscoveryContext {
  if (!parsed.providerId) {
    if (!parsed.providerType) {
      throw new ApiError(400, "Provider type is required");
    }
    const normalizedOpts = normalizeProviderOptions(parsed.options);
    return {
      providerType: parsed.providerType,
      baseUrl: normalizeProviderBaseUrl(parsed.baseUrl || ""),
      apiKey: parsed.apiKey?.trim() || "",
      customHeaders: sanitizeCustomHeaders(normalizedOpts.customHeaders),
      customQueryParams: sanitizeCustomQueryParams(normalizedOpts.customQueryParams),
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
    providerType: nextType,
    baseUrl: nextBaseUrl,
    apiKey: parsed.clearApiKey ? "" : explicitApiKey || saved.apiKey,
    customHeaders: sanitizeCustomHeaders(
      parsed.options?.customHeaders ?? saved.options.customHeaders
    ),
    customQueryParams: sanitizeCustomQueryParams(
      parsed.options?.customQueryParams ?? saved.options.customQueryParams
    ),
  };
}

async function discoverGoogleModels(
  ctx: DiscoveryContext
): Promise<{ models: DiscoveredModel[]; source: string }> {
  const root =
    resolveSdkBaseUrl("google", ctx.baseUrl) ||
    "https://generativelanguage.googleapis.com/v1beta";
  const headers = buildRequestHeaders(
    ctx.customHeaders,
    ctx.apiKey ? { "x-goog-api-key": ctx.apiKey } : {}
  );
  const endpointUrl = buildEndpointUrl(root, "/models", {
    pageSize: "200",
    ...ctx.customQueryParams,
  });
  const ua = getCompatUserAgentForProtocol("google");
  let data: {
    models?: Array<{
      name?: string;
      displayName?: string;
      supportedGenerationMethods?: string[];
    }>;
  };
  try {
    data = (await fetchJsonWithTimeout(
      endpointUrl,
      headers,
      DISCOVERY_TIMEOUT_MS,
      ua
    )) as typeof data;
  } catch (err) {
    if (
      Boolean(ctx.baseUrl) &&
      Boolean(ctx.apiKey) &&
      err instanceof Error &&
      /^HTTP (401|403)\b/.test(err.message)
    ) {
      const queryKeyUrl = buildEndpointUrl(root, "/models", {
        pageSize: "200",
        key: ctx.apiKey,
        ...ctx.customQueryParams,
      });
      data = (await fetchJsonWithTimeout(
        queryKeyUrl,
        buildRequestHeaders(ctx.customHeaders, {}),
        DISCOVERY_TIMEOUT_MS,
        ua
      )) as typeof data;
    } else {
      throw err;
    }
  }
  const models = (data.models ?? [])
    .filter((item) => Boolean(item.name))
    .map((item) => {
      const cleanId = String(item.name).replace(/^models\//, "");
      return {
        id: cleanId,
        label: item.displayName?.trim() || cleanId,
        kind: classifyModelKind(cleanId, item.supportedGenerationMethods),
        ownedBy: "google",
      } satisfies DiscoveredModel;
    });
  return { models: deduplicateAndSortModels(models), source: "google" };
}

async function discoverAnthropicModels(
  ctx: DiscoveryContext
): Promise<{ models: DiscoveredModel[]; source: string }> {
  const root = ctx.baseUrl || "https://api.anthropic.com";
  let parsedRoot: URL;
  try {
    parsedRoot = new URL(root);
  } catch {
    throw new ApiError(400, "Invalid provider base URL");
  }
  const cleanPath = parsedRoot.pathname.replace(/\/+$/, "");
  const appendPath = cleanPath.endsWith("/v1") ? "/models" : "/v1/models";
  const endpointUrl = buildEndpointUrl(root, appendPath, {
    limit: "100",
    ...ctx.customQueryParams,
  });
  const ua = getCompatUserAgentForProtocol("anthropic");
  const headers = buildRequestHeaders(ctx.customHeaders, {
    "anthropic-version": "2023-06-01",
    ...(ctx.apiKey ? { "x-api-key": ctx.apiKey } : {}),
  });
  let data: { data?: Array<{ id?: string; display_name?: string }> };
  try {
    data = (await fetchJsonWithTimeout(endpointUrl, headers, DISCOVERY_TIMEOUT_MS, ua)) as {
      data?: Array<{ id?: string; display_name?: string }>;
    };
  } catch (err) {
    if (
      Boolean(ctx.baseUrl) &&
      Boolean(ctx.apiKey) &&
      err instanceof Error &&
      /^HTTP (401|403)\b/.test(err.message)
    ) {
      const bearerHeaders = buildRequestHeaders(ctx.customHeaders, {
        "anthropic-version": "2023-06-01",
        Authorization: `Bearer ${ctx.apiKey}`,
      });
      data = (await fetchJsonWithTimeout(
        endpointUrl,
        bearerHeaders,
        DISCOVERY_TIMEOUT_MS,
        ua
      )) as {
        data?: Array<{ id?: string; display_name?: string }>;
      };
    } else {
      throw err;
    }
  }
  const models = (data.data ?? [])
    .filter((item) => Boolean(item.id))
    .map((item) => ({
      id: String(item.id),
      label: item.display_name?.trim() || String(item.id),
      kind: "chat" as const,
      ownedBy: "anthropic",
    }));
  return { models: deduplicateAndSortModels(models), source: "anthropic" };
}

function parseOpenAiModelsPayload(data: OpenAiModelsPayload): {
  models: DiscoveredModel[];
  source: string;
} {
  const rawList = Array.isArray(data.data)
    ? data.data.map((item) => ({
        id: String(item.id ?? item.name ?? ""),
        label: String(item.name ?? item.id ?? ""),
        ownedBy: item.owned_by,
      }))
    : Array.isArray(data.models)
      ? data.models.map((item) => ({
          id: String(item.model ?? item.name ?? ""),
          label: String(item.name ?? item.model ?? ""),
          ownedBy: "local",
        }))
      : [];

  const models = rawList
    .filter((item) => Boolean(item.id))
    .map((item) => ({
      id: item.id,
      label: item.label || item.id,
      kind: classifyModelKind(item.id),
      ownedBy: item.ownedBy,
    }));
  return { models: deduplicateAndSortModels(models), source: "openai" };
}

function tryParseUrl(raw: string): URL | null {
  try {
    return new URL(raw);
  } catch {
    return null;
  }
}

async function discoverOllamaFallback(
  ctx: DiscoveryContext,
  parsedRoot: URL
): Promise<{ models: DiscoveredModel[]; source: string }> {
  parsedRoot.pathname = `${parsedRoot.pathname
    .replace(/\/+$/, "")
    .replace(/\/v1$/i, "")}/api/tags`;
  for (const [key, value] of Object.entries(ctx.customQueryParams)) {
    parsedRoot.searchParams.set(key, value);
  }
  const data = (await fetchJsonWithTimeout(
    parsedRoot.toString(),
    buildRequestHeaders(ctx.customHeaders, {}),
    DISCOVERY_TIMEOUT_MS
  )) as { models?: Array<{ name?: string; model?: string }> };
  const models = (data.models ?? [])
    .filter((item) => Boolean(item.name || item.model))
    .map((item) => {
      const id = String(item.name || item.model);
      return {
        id,
        label: id,
        kind: classifyModelKind(id),
        ownedBy: "ollama",
      } satisfies DiscoveredModel;
    });
  return { models: deduplicateAndSortModels(models), source: "ollama" };
}

async function discoverOpenAiCompatibleModels(
  ctx: DiscoveryContext
): Promise<{ models: DiscoveredModel[]; source: string }> {
  const root = ctx.baseUrl || "https://api.openai.com/v1";
  const headers = buildRequestHeaders(
    ctx.customHeaders,
    ctx.apiKey ? { Authorization: `Bearer ${ctx.apiKey}` } : {}
  );
  const endpointUrl = buildEndpointUrl(root, "/models", ctx.customQueryParams);
  const compatUa = getCompatUserAgentForProtocol(ctx.providerType);

  try {
    const data = (await fetchJsonWithTimeout(
      endpointUrl,
      headers,
      DISCOVERY_TIMEOUT_MS,
      compatUa
    )) as OpenAiModelsPayload;
    return parseOpenAiModelsPayload(data);
  } catch (primaryErr) {
    if (primaryErr instanceof ApiError) throw primaryErr;
    const parsedRoot = tryParseUrl(root);

    const cleanPath = parsedRoot?.pathname.replace(/\/+$/, "") ?? "";
    if (
      parsedRoot &&
      primaryErr instanceof Error &&
      /^HTTP (404|405)\b/.test(primaryErr.message) &&
      !/\/v1$/i.test(cleanPath)
    ) {
      try {
        const v1EndpointUrl = buildEndpointUrl(root, "/v1/models", ctx.customQueryParams);
        const data = (await fetchJsonWithTimeout(
          v1EndpointUrl,
          headers,
          DISCOVERY_TIMEOUT_MS,
          compatUa
        )) as OpenAiModelsPayload;
        return parseOpenAiModelsPayload(data);
      } catch {
        // Fall through to Ollama fallback or primary error
      }
    }

    if (parsedRoot && (parsedRoot.port === "11434" || root.includes("11434"))) {
      return discoverOllamaFallback(ctx, parsedRoot);
    }
    throw primaryErr;
  }
}

export async function discoverProviderModels(
  parsed: DiscoverModelsInput
): Promise<{ models: DiscoveredModel[]; source: string }> {
  const ctx = resolveDiscoveryContext(parsed);
  if (ctx.providerType === "google") {
    return discoverGoogleModels(ctx);
  }
  if (ctx.providerType === "anthropic") {
    return discoverAnthropicModels(ctx);
  }
  return discoverOpenAiCompatibleModels(ctx);
}
