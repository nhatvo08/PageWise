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
const DEFAULT_GEMINI_COMPAT_USER_AGENT = "gemini-cli/0.1.0";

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

interface RequestAttemptState {
  baseFetch: typeof fetch;
  init: RequestInit | undefined;
  protocol: CompatFetchProtocol;
  rawUrl: string;
  model: string | undefined;
  fallbackUserAgent: string;
  supportsV1Fallback: boolean;
  canBridgeStreamHere: boolean;
  currentInput: RequestInfo | URL;
  currentBody: BodyInit | null | undefined;
  activeUserAgent: string | undefined;
}

function executeProviderFetch(
  state: RequestAttemptState,
  targetBody: BodyInit | null | undefined,
  acceptSse = false
): Promise<Response> {
  if (!state.init && !state.activeUserAgent && !acceptSse) {
    return state.baseFetch(state.currentInput);
  }
  const headers = new Headers(state.init?.headers);
  if (state.activeUserAgent) {
    headers.set("user-agent", state.activeUserAgent);
    if (
      state.activeUserAgent.toLowerCase().startsWith("codex_cli_rs") &&
      !headers.has("originator")
    ) {
      headers.set("originator", "codex_cli_rs");
    }
  }
  if (acceptSse) headers.set("accept", "text/event-stream");
  return state.baseFetch(state.currentInput, {
    ...state.init,
    headers,
    ...(targetBody !== undefined ? { body: targetBody } : {}),
  });
}

async function bridgeStreamedProviderResponse(
  state: RequestAttemptState,
  streamBody: string
): Promise<Response> {
  const sseRes = await executeProviderFetch(state, streamBody, true);
  const ct = sseRes.headers.get("content-type")?.toLowerCase() ?? "";
  if (sseRes.ok && !ct.includes("application/json")) {
    return state.protocol === "anthropic"
      ? collectAnthropicSseAsJson(sseRes)
      : collectChatCompletionsSseAsJson(sseRes);
  }
  return normalizeEmbeddedJsonErrorResponse(sseRes);
}

async function retryClientNotAllowed(
  state: RequestAttemptState,
  response: Response
): Promise<Response> {
  if (
    (response.status !== 403 &&
      response.status !== 401 &&
      response.status !== 400) ||
    state.activeUserAgent === state.fallbackUserAgent
  ) {
    return response;
  }
  const errorText = await readClonedTextSafely(response);
  if (!isClientNotAllowedError(errorText)) return response;
  state.activeUserAgent = state.fallbackUserAgent;
  const retried = await executeProviderFetch(state, state.currentBody);
  if (retried.ok) {
    rememberEndpointCompatHints(state.rawUrl, state.protocol, {
      useCompatUserAgent: true,
    });
  }
  return retried;
}

async function retryMissingV1Prefix(
  state: RequestAttemptState,
  response: Response
): Promise<Response> {
  if (
    (response.status !== 404 && response.status !== 405) ||
    !state.supportsV1Fallback
  ) {
    return response;
  }
  const v1Url = buildMissingV1FallbackUrl(state.currentInput);
  if (!v1Url) return response;
  state.currentInput = replaceRequestUrl(state.currentInput, v1Url);
  let retried = await executeProviderFetch(state, state.currentBody);
  retried = await retryClientNotAllowed(state, retried);
  if (retried.ok) {
    rememberEndpointCompatHints(state.rawUrl, state.protocol, {
      useV1Prefix: true,
    });
  }
  return retried;
}

async function retryStreamRequiredResponse(
  state: RequestAttemptState,
  response: Response
): Promise<Response | null> {
  const canCheck =
    state.canBridgeStreamHere &&
    (response.status === 400 ||
      response.status === 403 ||
      response.status === 422) &&
    typeof state.currentBody === "string" &&
    isNonStreamingJsonBody(state.currentBody);
  if (!canCheck || typeof state.currentBody !== "string") return null;

  const errorText = await readClonedTextSafely(response);
  if (!isStreamRequiredError(errorText)) return null;
  const streamBody = withStreamTrue(state.currentBody);
  if (!streamBody) return null;
  const bridged = await bridgeStreamedProviderResponse(state, streamBody);
  if (bridged.ok) {
    rememberEndpointCompatHints(
      state.rawUrl,
      state.protocol,
      { requireStream: true },
      state.model
    );
  }
  return bridged;
}

async function retryStrippingUnsupportedParams(
  state: RequestAttemptState,
  initialResponse: Response
): Promise<Response> {
  if (
    (initialResponse.status !== 400 && initialResponse.status !== 422) ||
    typeof state.currentBody !== "string"
  ) {
    return initialResponse;
  }
  let response = initialResponse;
  const strippedAll: string[] = [];
  for (
    let attempt = 0;
    attempt < 3 && (response.status === 400 || response.status === 422);
    attempt++
  ) {
    const errorText = await readClonedTextSafely(response);
    const stripped = stripUnsupportedParamsFromBody(
      state.currentBody,
      errorText
    );
    if (!stripped) break;
    state.currentBody = stripped.body;
    strippedAll.push(...stripped.removed);
    response = await executeProviderFetch(state, state.currentBody);
  }
  if (response.ok && strippedAll.length > 0) {
    rememberEndpointCompatHints(
      state.rawUrl,
      state.protocol,
      { strippedParams: strippedAll },
      state.model
    );
  }
  return response;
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

    const incomingUa = new Headers(init?.headers).get("user-agent")?.trim();
    const activeUserAgent =
      incomingUa === fallbackUserAgent
        ? fallbackUserAgent
        : explicitUserAgent ||
          (cachedHints.useCompatUserAgent ? fallbackUserAgent : undefined);

    const state: RequestAttemptState = {
      baseFetch,
      init,
      protocol,
      rawUrl,
      model,
      fallbackUserAgent,
      supportsV1Fallback,
      canBridgeStreamHere:
        !isResponsesPath &&
        (protocol === "openai-compatible" ||
          protocol === "openai" ||
          protocol === "anthropic"),
      currentInput,
      currentBody,
      activeUserAgent,
    };

    if (
      state.canBridgeStreamHere &&
      cachedHints.requireStream &&
      typeof state.currentBody === "string" &&
      isNonStreamingJsonBody(state.currentBody)
    ) {
      const streamBody = withStreamTrue(state.currentBody);
      if (streamBody) return bridgeStreamedProviderResponse(state, streamBody);
    }

    let response = await executeProviderFetch(state, state.currentBody);
    response = await retryClientNotAllowed(state, response);
    response = await retryMissingV1Prefix(state, response);

    const bridged = await retryStreamRequiredResponse(state, response);
    if (bridged) return bridged;

    response = await retryStrippingUnsupportedParams(state, response);
    return normalizeEmbeddedJsonErrorResponse(response);
  }) as typeof fetch;
}
