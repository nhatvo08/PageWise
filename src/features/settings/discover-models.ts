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

 // 16 KB

export interface DiscoveredModel {
  id: string;
  label: string;
  kind: "chat" | "embedding";
  ownedBy?: string;
}

function classifyModelKind(id: string, supportedMethods?: string[]): "chat" | "embedding" {
  if (supportedMethods?.length) {
    const hasEmbed = supportedMethods.some((m) =>
      m.toLowerCase().includes("embed")
    );
    const hasGen = supportedMethods.some((m) =>
      m.toLowerCase().includes("generatecontent")
    );
    if (hasEmbed && !hasGen) return "embedding";
  }
  const lower = id.toLowerCase();
  if (
    lower.includes("embed") ||
    lower.includes("bge-") ||
    lower.includes("e5-") ||
    lower.includes("nomic-embed") ||
    lower.includes("mxbai-embed") ||
    lower.includes("snowflake-arctic-embed")
  ) {
    return "embedding";
  }
  return "chat";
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

export async function discoverProviderModels(
  parsed: DiscoverModelsInput
): Promise<{ models: DiscoveredModel[]; source: string }> {
  let providerType: ProviderType;
  let baseUrl = "";
  let apiKey = "";
  let customHeaders: Record<string, string> = {};
  let customQueryParams: Record<string, string> = {};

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

    providerType = nextType;
    baseUrl = nextBaseUrl;
    apiKey = parsed.clearApiKey
      ? ""
      : explicitApiKey
        ? explicitApiKey
        : saved.apiKey;
    customHeaders = sanitizeCustomHeaders(
      parsed.options?.customHeaders ?? saved.options.customHeaders
    );
    customQueryParams = sanitizeCustomQueryParams(
      parsed.options?.customQueryParams ??
        saved.options.customQueryParams
    );
  } else {
    if (!parsed.providerType) {
      throw new ApiError(400, "Provider type is required");
    }
    providerType = parsed.providerType;
    baseUrl = normalizeProviderBaseUrl(parsed.baseUrl || "");
    apiKey = parsed.apiKey?.trim() || "";
    customHeaders = sanitizeCustomHeaders(
      normalizeProviderOptions(parsed.options).customHeaders
    );
    customQueryParams = sanitizeCustomQueryParams(
      normalizeProviderOptions(parsed.options).customQueryParams
    );
  }

  const timeoutMs = 12_000;

  if (providerType === "google") {
    const root =
      resolveSdkBaseUrl("google", baseUrl) ||
      "https://generativelanguage.googleapis.com/v1beta";
    const headers = buildRequestHeaders(
      customHeaders,
      apiKey ? { "x-goog-api-key": apiKey } : {}
    );
    const endpointUrl = buildEndpointUrl(root, "/models", {
      pageSize: "200",
      ...customQueryParams,
    });
    const data = (await fetchJsonWithTimeout(
      endpointUrl,
      headers,
      timeoutMs,
      getCompatUserAgentForProtocol("google")
    )) as {
      models?: Array<{
        name?: string;
        displayName?: string;
        supportedGenerationMethods?: string[];
      }>;
    };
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

  if (providerType === "anthropic") {
    const root = baseUrl || "https://api.anthropic.com";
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
      ...customQueryParams,
    });
    const headers = buildRequestHeaders(customHeaders, {
      "anthropic-version": "2023-06-01",
      ...(apiKey ? { "x-api-key": apiKey } : {}),
    });
    let data: { data?: Array<{ id?: string; display_name?: string }> };
    try {
      data = (await fetchJsonWithTimeout(
        endpointUrl,
        headers,
        timeoutMs,
        getCompatUserAgentForProtocol("anthropic")
      )) as {
        data?: Array<{ id?: string; display_name?: string }>;
      };
    } catch (err) {
      if (
        Boolean(baseUrl) &&
        Boolean(apiKey) &&
        err instanceof Error &&
        err.message.startsWith("HTTP 401")
      ) {
        const bearerHeaders = buildRequestHeaders(customHeaders, {
          "anthropic-version": "2023-06-01",
          Authorization: `Bearer ${apiKey}`,
        });
        data = (await fetchJsonWithTimeout(
          endpointUrl,
          bearerHeaders,
          timeoutMs,
          getCompatUserAgentForProtocol("anthropic")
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

  // OpenAI & OpenAI-compatible (including OpenRouter, DeepSeek, Groq, xAI, Azure, Ollama, LM Studio)
  const root = baseUrl || "https://api.openai.com/v1";
  const headers = buildRequestHeaders(
    customHeaders,
    apiKey ? { Authorization: `Bearer ${apiKey}` } : {}
  );
  const endpointUrl = buildEndpointUrl(root, "/models", customQueryParams);

  const compatUa = getCompatUserAgentForProtocol(providerType);
  const parseOpenAiModelsPayload = (data: {
    data?: Array<{ id?: string; name?: string; owned_by?: string }>;
    models?: Array<{ name?: string; model?: string }>;
  }) => {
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
  };

  try {
    const data = (await fetchJsonWithTimeout(
      endpointUrl,
      headers,
      timeoutMs,
      compatUa
    )) as {
      data?: Array<{ id?: string; name?: string; owned_by?: string }>;
      models?: Array<{ name?: string; model?: string }>;
    };
    return parseOpenAiModelsPayload(data);
  } catch (primaryErr) {
    if (primaryErr instanceof ApiError) throw primaryErr;
    let parsedRoot: URL | null = null;
    try {
      parsedRoot = new URL(root);
    } catch {
      parsedRoot = null;
    }

    // Fallback when a bare origin without /v1 returns 404 on /models
    if (
      parsedRoot &&
      primaryErr instanceof Error &&
      primaryErr.message.startsWith("HTTP 404") &&
      (parsedRoot.pathname === "" || parsedRoot.pathname === "/")
    ) {
      try {
        const v1EndpointUrl = buildEndpointUrl(
          root,
          "/v1/models",
          customQueryParams
        );
        const data = (await fetchJsonWithTimeout(
          v1EndpointUrl,
          headers,
          timeoutMs,
          compatUa
        )) as {
          data?: Array<{ id?: string; name?: string; owned_by?: string }>;
          models?: Array<{ name?: string; model?: string }>;
        };
        return parseOpenAiModelsPayload(data);
      } catch {
        // Fall through to Ollama fallback or primary error
      }
    }

    // Fallback for local Ollama servers when /v1/models is unavailable
    if (parsedRoot && (parsedRoot.port === "11434" || root.includes("11434"))) {
      parsedRoot.pathname = `${parsedRoot.pathname
        .replace(/\/+$/, "")
        .replace(/\/v1$/i, "")}/api/tags`;
      for (const [key, value] of Object.entries(customQueryParams)) {
        parsedRoot.searchParams.set(key, value);
      }
      const data = (await fetchJsonWithTimeout(
        parsedRoot.toString(),
        buildRequestHeaders(customHeaders, {}),
        timeoutMs
      )) as {
        models?: Array<{ name?: string; model?: string }>;
      };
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
    throw primaryErr;
  }
}
