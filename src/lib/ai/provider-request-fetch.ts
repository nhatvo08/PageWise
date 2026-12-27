import {
  sanitizeCustomBody,
  sanitizeCustomHeaders,
  sanitizeCustomQueryParams,
  type AiProviderOptions,
} from "./provider-options";
import {
  createLongTimeoutFetch,
  needsLongTimeoutFetch,
} from "./long-timeout-fetch";
import {
  extractModelFromBody,
  getEndpointCompatHints,
  rememberEndpointCompatHints,
} from "./endpoint-compat-cache";
import {
  collectAnthropicSseAsJson,
  collectChatCompletionsSseAsJson,
  isStreamRequiredError,
} from "./sse-json-bridge";
import {
  applyQueryParams,
  buildMissingV1FallbackUrl,
  findCaseInsensitiveHeader,
  getRawRequestUrl,
  isClientNotAllowedError,
  isNonStreamingJsonBody,
  isResponsesEndpointUrl,
  mergeJsonBody,
  normalizeEmbeddedJsonErrorResponse,
  readClonedTextSafely,
  replaceRequestUrl,
  stripNamedParamsFromBody,
  stripUnsupportedParamsFromBody,
  withStreamTrue,
} from "./provider-fetch-helpers";

export { isClientNotAllowedError };

export type CompatFetchProtocol =
  | "openai-compatible"
  | "openai"
  | "google"
  | "anthropic";

export const DEFAULT_CODEX_COMPAT_USER_AGENT = "codex_cli_rs/0.178.0";
export const DEFAULT_CLAUDE_COMPAT_USER_AGENT =
  "claude-cli/1.0.88 (external, cli)";
export const DEFAULT_GEMINI_COMPAT_USER_AGENT = "gemini-cli/0.1.0";

export function getCompatUserAgentForProtocol(
  providerType?: CompatFetchProtocol
): string {
  switch (providerType) {
    case "anthropic":
      return DEFAULT_CLAUDE_COMPAT_USER_AGENT;
    case "google":
      return DEFAULT_GEMINI_COMPAT_USER_AGENT;
    case "openai":
    case "openai-compatible":
    default:
      return DEFAULT_CODEX_COMPAT_USER_AGENT;
  }
}

export interface ProviderRequestFetchContext {
  providerType?: CompatFetchProtocol;
  timeoutMs?: number | null;
}

/**
 * Builds a universal fetch wrapper for AI provider SDKs:
 * - Applies per-provider custom query params & raw JSON body overrides.
 * - Preserves an explicit custom User-Agent without AI SDK suffixes.
 * - Learns and caches per-endpoint compatibility quirks (coding-client UA,
 *   missing `/v1`, unsupported optional params, stream-only relays) so
 *   subsequent requests succeed on the first round-trip.
 * - Bridges stream-only Chat Completions & Anthropic Messages relays for
 *   non-streaming calls.
 * - Bypasses Node's 300s default fetch headersTimeout/bodyTimeout when
 *   `timeoutMs === 0` (unlimited) or `timeoutMs > 300_000`.
 */
export function createProviderRequestFetch(
  options?: Pick<
    AiProviderOptions,
    "customBody" | "customQueryParams" | "customHeaders" | "timeoutMs"
  >,
  context?: ProviderRequestFetchContext
): typeof fetch {
  const bodyOverrides = sanitizeCustomBody(options?.customBody);
  const queryParams = sanitizeCustomQueryParams(options?.customQueryParams);
  const customHeaders = sanitizeCustomHeaders(options?.customHeaders);
  const effectiveTimeoutMs =
    context?.timeoutMs !== undefined ? context.timeoutMs : options?.timeoutMs;
  const baseFetch: typeof fetch = needsLongTimeoutFetch(effectiveTimeoutMs)
    ? createLongTimeoutFetch(effectiveTimeoutMs ?? 0)
    : (input, init) => globalThis.fetch(input, init);
  const explicitUserAgent = findCaseInsensitiveHeader(
    customHeaders,
    "user-agent"
  )?.trim();
  const protocol = context?.providerType ?? "openai-compatible";
  const fallbackUserAgent = getCompatUserAgentForProtocol(protocol);
  const supportsV1Fallback =
    protocol === "openai" || protocol === "openai-compatible";

  return (async (input: RequestInfo | URL, init?: RequestInit) => {
    let currentInput = applyQueryParams(input, queryParams);
    let currentBody = init
      ? mergeJsonBody(init.body, bodyOverrides)
      : undefined;
    const rawUrl = getRawRequestUrl(currentInput);
    const model = extractModelFromBody(currentBody);
    const isResponsesPath = isResponsesEndpointUrl(currentInput);
    const cachedHints = getEndpointCompatHints(rawUrl, protocol, model);

    if (cachedHints.useV1Prefix && supportsV1Fallback) {
      const v1Url = buildMissingV1FallbackUrl(currentInput);
      if (v1Url) currentInput = replaceRequestUrl(currentInput, v1Url);
    }
    if (
      typeof currentBody === "string" &&
      cachedHints.strippedParams &&
      cachedHints.strippedParams.length > 0
    ) {
      const preStripped = stripNamedParamsFromBody(
        currentBody,
        cachedHints.strippedParams
      );
      if (preStripped) currentBody = preStripped;
    }

    const execute = (
      targetInput: RequestInfo | URL,
      targetBody: BodyInit | null | undefined,
      overrideUserAgent?: string,
      acceptSse = false
    ) => {
      if (!init && !overrideUserAgent && !acceptSse) {
        return baseFetch(targetInput);
      }
      const headers = new Headers(init?.headers);
      if (overrideUserAgent) {
        headers.set("user-agent", overrideUserAgent);
        if (
          overrideUserAgent.toLowerCase().startsWith("codex_cli_rs") &&
          !headers.has("originator")
        ) {
          headers.set("originator", "codex_cli_rs");
        }
      }
      if (acceptSse) headers.set("accept", "text/event-stream");
      return baseFetch(targetInput, {
        ...init,
        headers,
        ...(targetBody !== undefined ? { body: targetBody } : {}),
      });
    };

    const incomingUa = new Headers(init?.headers).get("user-agent")?.trim();
    let activeUserAgent =
      incomingUa === fallbackUserAgent
        ? fallbackUserAgent
        : explicitUserAgent ||
          (cachedHints.useCompatUserAgent ? fallbackUserAgent : undefined);

    const canBridgeStreamHere =
      !isResponsesPath &&
      (protocol === "openai-compatible" ||
        protocol === "openai" ||
        protocol === "anthropic");

    const bridgeStreamedResponse = async (
      streamBody: string
    ): Promise<Response> => {
      const sseRes = await execute(
        currentInput,
        streamBody,
        activeUserAgent,
        true
      );
      const ct = sseRes.headers.get("content-type")?.toLowerCase() ?? "";
      if (sseRes.ok && !ct.includes("application/json")) {
        return protocol === "anthropic"
          ? collectAnthropicSseAsJson(sseRes)
          : collectChatCompletionsSseAsJson(sseRes);
      }
      return normalizeEmbeddedJsonErrorResponse(sseRes);
    };

    if (
      canBridgeStreamHere &&
      cachedHints.requireStream &&
      typeof currentBody === "string" &&
      isNonStreamingJsonBody(currentBody)
    ) {
      const streamBody = withStreamTrue(currentBody);
      if (streamBody) return bridgeStreamedResponse(streamBody);
    }

    let response = await execute(currentInput, currentBody, activeUserAgent);

    if (response.status === 403 && activeUserAgent !== fallbackUserAgent) {
      const errorText = await readClonedTextSafely(response);
      if (isClientNotAllowedError(errorText)) {
        activeUserAgent = fallbackUserAgent;
        response = await execute(currentInput, currentBody, activeUserAgent);
        if (response.ok) {
          rememberEndpointCompatHints(rawUrl, protocol, {
            useCompatUserAgent: true,
          });
        }
      }
    }

    if (response.status === 404 && supportsV1Fallback) {
      const v1Url = buildMissingV1FallbackUrl(currentInput);
      if (v1Url) {
        currentInput = replaceRequestUrl(currentInput, v1Url);
        response = await execute(currentInput, currentBody, activeUserAgent);
        if (response.status === 403 && activeUserAgent !== fallbackUserAgent) {
          const errorText = await readClonedTextSafely(response);
          if (isClientNotAllowedError(errorText)) {
            activeUserAgent = fallbackUserAgent;
            response = await execute(
              currentInput,
              currentBody,
              activeUserAgent
            );
            if (response.ok) {
              rememberEndpointCompatHints(rawUrl, protocol, {
                useCompatUserAgent: true,
              });
            }
          }
        }
        if (response.ok) {
          rememberEndpointCompatHints(rawUrl, protocol, { useV1Prefix: true });
        }
      }
    }

    if (
      canBridgeStreamHere &&
      (response.status === 400 ||
        response.status === 403 ||
        response.status === 422) &&
      typeof currentBody === "string" &&
      isNonStreamingJsonBody(currentBody)
    ) {
      const errorText = await readClonedTextSafely(response);
      if (isStreamRequiredError(errorText)) {
        const streamBody = withStreamTrue(currentBody);
        if (streamBody) {
          const bridged = await bridgeStreamedResponse(streamBody);
          if (bridged.ok) {
            rememberEndpointCompatHints(rawUrl, protocol, {
              requireStream: true,
            });
          }
          return bridged;
        }
      }
    }

    if (response.status === 400 && typeof currentBody === "string") {
      const strippedAll: string[] = [];
      for (let attempt = 0; attempt < 3 && response.status === 400; attempt++) {
        const errorText = await readClonedTextSafely(response);
        const stripped = stripUnsupportedParamsFromBody(currentBody, errorText);
        if (!stripped) break;
        currentBody = stripped.body;
        strippedAll.push(...stripped.removed);
        response = await execute(currentInput, currentBody, activeUserAgent);
      }
      if (response.ok && strippedAll.length > 0) {
        rememberEndpointCompatHints(
          rawUrl,
          protocol,
          { strippedParams: strippedAll },
          model
        );
      }
    }

    return normalizeEmbeddedJsonErrorResponse(response);
  }) as typeof fetch;
}
