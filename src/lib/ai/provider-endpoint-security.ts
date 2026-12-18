import { normalizeProviderBaseUrl, type ProviderType } from "./provider-factory";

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
