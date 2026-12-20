import dns from "dns";
import net from "net";
import {
  getProviderById,
  normalizeProviderBaseUrl,
  normalizeProviderOptions,
  sanitizeCustomQueryParams,
  sanitizeCustomHeaders,
  type ProviderType,
} from "@/lib/ai/provider-factory";
import { requiresApiKeyReentry } from "@/lib/ai/provider-endpoint-security";
import {
  getCompatUserAgentForProtocol,
  isClientNotAllowedError,
} from "@/lib/ai/provider-request-fetch";
import { ApiError } from "@/shared/api/route-handler";
import type { DiscoverModelsInput } from "./schemas";

const MAX_DISCOVERY_RESPONSE_BYTES = 5 * 1024 * 1024; // 5 MB
const MAX_ERROR_BODY_BYTES = 16 * 1024; // 16 KB

export interface DiscoveredModel {
  id: string;
  label: string;
  kind: "chat" | "embedding";
  ownedBy?: string;
}

function isLinkLocalIpv4(ip: string): boolean {
  const parts = ip.split(".").map((p) => Number(p));
  if (
    parts.length !== 4 ||
    parts.some((n) => !Number.isInteger(n) || n < 0 || n > 255)
  ) {
    return false;
  }
  return parts[0] === 169 && parts[1] === 254;
}

function expandIpv6ToGroups(ip: string): number[] | null {
  const withoutZone = ip.split("%")[0].toLowerCase();
  const hasDoubleColon = withoutZone.includes("::");
  if (
    hasDoubleColon &&
    withoutZone.indexOf("::") !== withoutZone.lastIndexOf("::")
  ) {
    return null;
  }

  const expandHalf = (part: string): number[] | null => {
    if (!part) return [];
    const tokens = part.split(":");
    const out: number[] = [];
    for (let i = 0; i < tokens.length; i++) {
      const tok = tokens[i];
      if (tok.includes(".")) {
        if (i !== tokens.length - 1) return null;
        const octets = tok.split(".").map((n) => Number(n));
        if (
          octets.length !== 4 ||
          octets.some((n) => !Number.isInteger(n) || n < 0 || n > 255)
        ) {
          return null;
        }
        out.push((octets[0] << 8) | octets[1], (octets[2] << 8) | octets[3]);
      } else {
        if (!/^[0-9a-f]{1,4}$/.test(tok)) return null;
        out.push(parseInt(tok, 16));
      }
    }
    return out;
  };

  if (!hasDoubleColon) {
    const groups = expandHalf(withoutZone);
    return groups && groups.length === 8 ? groups : null;
  }

  const [leftStr, rightStr] = withoutZone.split("::");
  const left = expandHalf(leftStr);
  const right = expandHalf(rightStr);
  if (!left || !right) return null;
  const missing = 8 - (left.length + right.length);
  if (missing < 1) return null;
  return [...left, ...new Array<number>(missing).fill(0), ...right];
}

function isBlockedMetadataOrLinkLocalIp(address: string): boolean {
  const clean = address.replace(/^\[|\]$/g, "").split("%")[0].trim();
  const ver = net.isIP(clean);
  if (ver === 4) {
    return isLinkLocalIpv4(clean);
  }
  if (ver === 6) {
    const groups = expandIpv6ToGroups(clean);
    if (!groups) return true;
    const [g0, g1, g2, g3, g4, g5, g6, g7] = groups;

    // Link-local IPv6 (fe80::/10)
    if ((g0 & 0xffc0) === 0xfe80) return true;

    // IPv4-mapped (::ffff:0:0/96), IPv4-translated (::ffff:0:0:0/96),
    // legacy IPv4-compatible (::/96), and NAT64 (64:ff9b::/96) embedding 169.254.0.0/16
    const embedsIpv4 =
      (g0 === 0 && g1 === 0 && g2 === 0 && g3 === 0 && g4 === 0 && g5 === 0xffff) ||
      (g0 === 0 && g1 === 0 && g2 === 0 && g3 === 0 && g4 === 0xffff && g5 === 0) ||
      (g0 === 0 && g1 === 0 && g2 === 0 && g3 === 0 && g4 === 0 && g5 === 0) ||
      (g0 === 0x0064 && g1 === 0xff9b && g2 === 0 && g3 === 0 && g4 === 0 && g5 === 0);
    if (embedsIpv4) {
      const ipv4 = `${(g6 >> 8) & 0xff}.${g6 & 0xff}.${(g7 >> 8) & 0xff}.${g7 & 0xff}`;
      return isLinkLocalIpv4(ipv4);
    }
    return false;
  }
  return false;
}

/**
 * Blocks cloud metadata and link-local destinations (169.254.0.0/16, fe80::/10,
 * metadata.google.internal) while still allowing localhost, 127.0.0.1, ::1, and
 * private LAN IPs for self-hosted LLM servers (Ollama, LM Studio, vLLM).
 */
async function assertSafeDiscoveryUrl(rawUrl: string): Promise<URL> {
  let parsed: URL;
  try {
    parsed = new URL(rawUrl);
  } catch {
    throw new ApiError(400, "Invalid provider base URL");
  }

  if (parsed.protocol !== "http:" && parsed.protocol !== "https:") {
    throw new ApiError(400, "Provider base URL must use HTTP or HTTPS");
  }

  const host = parsed.hostname
    .toLowerCase()
    .replace(/^\[|\]$/g, "")
    .replace(/\.+$/, "");

  if (
    !host ||
    host === "metadata.google.internal" ||
    host.endsWith(".metadata.google.internal") ||
    host === "metadata.goog"
  ) {
    throw new ApiError(
      400,
      "Cloud metadata and link-local endpoints are not allowed"
    );
  }

  const cleanHostIp = host.split("%")[0];
  if (net.isIP(cleanHostIp)) {
    if (isBlockedMetadataOrLinkLocalIp(cleanHostIp)) {
      throw new ApiError(
        400,
        "Cloud metadata and link-local endpoints are not allowed"
      );
    }
    return parsed;
  }

  if (host !== "localhost" && !host.endsWith(".localhost")) {
    try {
      const records = await dns.promises.lookup(host, { all: true });
      for (const rec of records) {
        if (isBlockedMetadataOrLinkLocalIp(rec.address)) {
          throw new ApiError(
            400,
            "Provider host resolves to a blocked link-local or metadata address"
          );
        }
      }
    } catch (err) {
      if (err instanceof ApiError) throw err;
      // Ignore transient/offline DNS lookup errors here so fetch handles them
      // (and mocked fetch in unit tests continues to work offline).
    }
  }

  return parsed;
}

function buildEndpointUrl(
  baseUrl: string,
  appendPath: string,
  defaultQueryParams?: Record<string, string>
): string {
  let url: URL;
  try {
    url = new URL(baseUrl);
  } catch {
    throw new ApiError(400, "Invalid provider base URL");
  }

  const cleanBasePath = url.pathname.replace(/\/+$/, "");
  const cleanAppend = appendPath.startsWith("/") ? appendPath : `/${appendPath}`;
  url.pathname = `${cleanBasePath}${cleanAppend}`;

  if (defaultQueryParams) {
    for (const [k, v] of Object.entries(defaultQueryParams)) {
      if (!url.searchParams.has(k)) {
        url.searchParams.set(k, v);
      }
    }
  }

  return url.toString();
}

function buildRequestHeaders(
  customHeaders: Record<string, string>,
  overrides: Record<string, string>
): Headers {
  const headers = new Headers();
  for (const [k, v] of Object.entries(customHeaders)) {
    headers.set(k, v);
  }
  for (const [k, v] of Object.entries(overrides)) {
    headers.set(k, v);
  }
  return headers;
}

async function readTextWithLimit(
  res: Response,
  maxBytes: number,
  throwOnExceed: boolean
): Promise<string> {
  const contentLength = Number(res.headers.get("content-length") || "0");
  if (Number.isFinite(contentLength) && contentLength > maxBytes && throwOnExceed) {
    throw new Error(
      `Model discovery response exceeded maximum size of ${Math.round(maxBytes / (1024 * 1024))}MB`
    );
  }

  const reader = res.body?.getReader();
  if (!reader) {
    const text = await res.text();
    if (Buffer.byteLength(text, "utf8") > maxBytes) {
      if (throwOnExceed) {
        throw new Error(
          `Model discovery response exceeded maximum size of ${Math.round(maxBytes / (1024 * 1024))}MB`
        );
      }
      return text.slice(0, maxBytes);
    }
    return text;
  }

  const chunks: Uint8Array[] = [];
  let total = 0;
  while (true) {
    const { done, value } = await reader.read();
    if (done) break;
    total += value.byteLength;
    if (total > maxBytes) {
      await reader.cancel().catch(() => {});
      if (throwOnExceed) {
        throw new Error(
          `Model discovery response exceeded maximum size of ${Math.round(maxBytes / (1024 * 1024))}MB`
        );
      }
      const allowed = value.byteLength - (total - maxBytes);
      if (allowed > 0) chunks.push(value.subarray(0, allowed));
      break;
    }
    chunks.push(value);
  }

  return Buffer.concat(chunks).toString("utf8");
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

async function fetchJsonWithTimeout(
  url: string,
  headers: Headers,
  timeoutMs: number,
  fallbackUserAgent?: string
): Promise<unknown> {
  await assertSafeDiscoveryUrl(url);
  const execute = (reqHeaders: Headers) =>
    fetch(url, {
      method: "GET",
      headers: reqHeaders,
      redirect: "error",
      signal: AbortSignal.timeout(timeoutMs),
    });

  let res = await execute(headers);
  if (
    res.status === 403 &&
    fallbackUserAgent &&
    headers.get("user-agent")?.trim() !== fallbackUserAgent
  ) {
    const bodyText = await readTextWithLimit(
      res.clone(),
      MAX_ERROR_BODY_BYTES,
      false
    ).catch(() => "");
    if (isClientNotAllowedError(bodyText)) {
      const retryHeaders = new Headers(headers);
      retryHeaders.set("user-agent", fallbackUserAgent);
      if (
        fallbackUserAgent.toLowerCase().startsWith("codex_cli_rs") &&
        !retryHeaders.has("originator")
      ) {
        retryHeaders.set("originator", "codex_cli_rs");
      }
      res = await execute(retryHeaders);
    }
  }
  if (!res.ok) {
    const bodyText = await readTextWithLimit(
      res,
      MAX_ERROR_BODY_BYTES,
      false
    ).catch(() => "");
    const snippet = bodyText.trim().slice(0, 220);
    throw new Error(
      `HTTP ${res.status}${snippet ? `: ${snippet}` : ` (${res.statusText})`}`
    );
  }
  const rawText = await readTextWithLimit(res, MAX_DISCOVERY_RESPONSE_BYTES, true);
  return JSON.parse(rawText);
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
    const root = baseUrl || "https://generativelanguage.googleapis.com/v1beta";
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
    const data = (await fetchJsonWithTimeout(
      endpointUrl,
      headers,
      timeoutMs,
      getCompatUserAgentForProtocol("anthropic")
    )) as {
      data?: Array<{ id?: string; display_name?: string }>;
    };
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
