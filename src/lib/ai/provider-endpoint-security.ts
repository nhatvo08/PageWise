import type { ProviderType } from "./provider-factory";

export function normalizeProviderBaseUrl(url: string): string {
  const trimmed = url.trim().replace(/\/+$/, "");
  if (!trimmed) return "";
  return trimmed
    .replace(/\/chat\/completions$/i, "")
    .replace(/\/responses$/i, "")
    .replace(/\/embeddings$/i, "")
    .replace(/\/messages$/i, "")
    .replace(/\/models$/i, "")
    .replace(/\/+$/, "");
}

/**
 * Resolves the effective SDK baseURL for a provider.
 * Bare origins (e.g. `https://relay.example.com`) omit the version path that
 * official Anthropic (`/v1`) and Google (`/v1beta`) SDKs expect when a custom
 * `baseURL` is supplied.
 */
export function resolveSdkBaseUrl(
  providerType: ProviderType,
  normalizedBaseUrl: string
): string {
  if (!normalizedBaseUrl) return "";
  if (providerType !== "anthropic" && providerType !== "google") {
    return normalizedBaseUrl;
  }
  try {
    const parsed = new URL(normalizedBaseUrl);
    if (parsed.pathname === "" || parsed.pathname === "/") {
      parsed.pathname = providerType === "anthropic" ? "/v1" : "/v1beta";
      return parsed.toString().replace(/\/+$/, "");
    }
  } catch {
    return normalizedBaseUrl;
  }
  return normalizedBaseUrl;
}

export function isOfficialOpenAiBaseUrl(normalizedBaseUrl: string): boolean {
  if (!normalizedBaseUrl) return true;
  try {
    const parsed = new URL(normalizedBaseUrl);
    return parsed.hostname.toLowerCase() === "api.openai.com";
  } catch {
    return false;
  }
}

const OFFICIAL_PROVIDER_HOSTS: Record<
  Exclude<ProviderType, "openai-compatible">,
  string
> = {
  openai: "api.openai.com",
  anthropic: "api.anthropic.com",
  google: "generativelanguage.googleapis.com",
};

/**
 * True when the provider targets the vendor's official API host (or leaves
 * `baseUrl` blank to use the SDK default). Custom third-party relays return
 * false so PageWise avoids official-only server tool schemas that relays reject.
 */
export function isOfficialProviderBaseUrl(
  providerType: ProviderType,
  rawBaseUrl?: string | null
): boolean {
  if (providerType === "openai-compatible") return false;
  const normalized = normalizeProviderBaseUrl(rawBaseUrl || "");
  if (!normalized) return true;
  try {
    const host = new URL(normalized).hostname.toLowerCase();
    return host === OFFICIAL_PROVIDER_HOSTS[providerType];
  } catch {
    return false;
  }
}

/**
 * True when a provider's request destination (protocol + base URL) differs from
 * the one that its stored API key was entered for. A stored key must never be
 * sent to a different endpoint, even for a "test connection" call.
 */
export function isProviderEndpointChanged(params: {
  savedProviderType: ProviderType;
  savedBaseUrl: string;
  nextProviderType: ProviderType;
  nextBaseUrl: string | undefined;
}): boolean {
  if (params.nextProviderType !== params.savedProviderType) return true;
  if (params.nextBaseUrl === undefined) return false;

  const saved = normalizeProviderBaseUrl(params.savedBaseUrl || "");
  const next = normalizeProviderBaseUrl(params.nextBaseUrl);
  if (saved === next) return false;
  try {
    // URL normalizes the host and scheme while preserving path and query case.
    return new URL(next).href !== new URL(saved).href;
  } catch {
    return true;
  }
}

/**
 * Reusing a stored API key is allowed only when the destination endpoint is
 * unchanged, or when the caller explicitly supplies a new key / clears the old
 * one. Returns true when the request must be rejected because it would send the
 * stored key to a new destination.
 */
export function requiresApiKeyReentry(params: {
  savedProviderType: ProviderType;
  savedBaseUrl: string;
  nextProviderType: ProviderType;
  nextBaseUrl: string | undefined;
  hasStoredKey: boolean;
  hasNewKey: boolean;
  clearApiKey?: boolean;
}): boolean {
  if (!params.hasStoredKey) return false;
  if (params.hasNewKey || params.clearApiKey) return false;
  return isProviderEndpointChanged({
    savedProviderType: params.savedProviderType,
    savedBaseUrl: params.savedBaseUrl,
    nextProviderType: params.nextProviderType,
    nextBaseUrl: params.nextBaseUrl,
  });
}
