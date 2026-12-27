import { DEFAULT_CODEX_COMPAT_USER_AGENT } from "./provider-request-fetch";
import {
  extractModelFromBody,
  getEndpointCompatHints,
  rememberEndpointCompatHints,
} from "./endpoint-compat-cache";
import { collectResponsesSseAsJson } from "./responses-sse-compat";
import {
  getCaseInsensitiveHeader,
  rewriteOpenAiResponsesRequestBody,
  stripCodexIncompatibleParams,
  stripResponsesReasoningExtras,
} from "./responses-request-rewrite";
import {
  fetchResponsesWithOptions,
  finalizeResponsesResult,
  getRawUrl,
  handleResponsesErrorFallback,
  isNonStreamingJsonBody,
  prepareResponsesBody,
  RESPONSES_CACHE_PROTOCOL,
  retryWithProgressiveStripping,
  withStreamEnabled,
  type ResponsesRetryContext,
} from "./openai-responses-compatHelpers";

export {
  collectResponsesSseAsJson,
  getCaseInsensitiveHeader,
  rewriteOpenAiResponsesRequestBody,
  stripCodexIncompatibleParams,
  stripResponsesReasoningExtras,
};

/**
 * Creates a fetch implementation for custom OpenAI Responses endpoints.
 *
 * - Writes the coding-client User-Agent cleanly (avoiding AI SDK suffixes).
 * - Applies Responses protocol normalization (`store: false`, `instructions`).
 * - Remembers learned relay requirements (`stream: true`, stripped Codex/reasoning
 *   params) per endpoint/model so subsequent requests succeed on the first try.
 * - Normalizes both non-streaming JSON and streaming SSE chunks so minor relay
 *   omissions never crash `@ai-sdk/openai`'s strict Zod validators.
 */
export function createOpenAiResponsesCompatFetch(
  userAgent?: string,
  baseFetch: typeof fetch = (input, init) => globalThis.fetch(input, init)
): typeof fetch {
  const resolvedUserAgent =
    userAgent?.trim() || DEFAULT_CODEX_COMPAT_USER_AGENT;

  return async (input, init) => {
    const rawUrl = getRawUrl(input);
    const model = extractModelFromBody(
      typeof init?.body === "string"
        ? rewriteOpenAiResponsesRequestBody(init.body)
        : init?.body
    );
    const cachedHints = getEndpointCompatHints(
      rawUrl,
      RESPONSES_CACHE_PROTOCOL,
      model
    );
    const body = prepareResponsesBody(init?.body, cachedHints);
    const callerRequestedNonStreaming =
      typeof body === "string" && isNonStreamingJsonBody(body);
    const explicitUa = userAgent?.trim();
    const activeUserAgent = explicitUa
      ? explicitUa
      : cachedHints.avoidCompatUserAgent
        ? undefined
        : resolvedUserAgent;

    const ctx: ResponsesRetryContext = {
      baseFetch,
      input,
      init,
      rawUrl,
      model,
      callerRequestedNonStreaming,
      explicitUserAgent: Boolean(explicitUa),
    };

    if (
      callerRequestedNonStreaming &&
      cachedHints.requireStream &&
      typeof body === "string"
    ) {
      const streamBody = withStreamEnabled(body);
      if (streamBody) {
        const { response: sseRes, strippedCodex, strippedExtras } =
          await retryWithProgressiveStripping(
            ctx,
            activeUserAgent,
            streamBody,
            true
          );
        if (sseRes.ok && (strippedCodex || strippedExtras)) {
          rememberEndpointCompatHints(
            rawUrl,
            RESPONSES_CACHE_PROTOCOL,
            {
              ...(strippedCodex ? { stripCodexOptionalParams: true } : {}),
              ...(strippedExtras ? { stripResponsesReasoningExtras: true } : {}),
            },
            model
          );
        }
        return finalizeResponsesResult(
          sseRes,
          true,
          callerRequestedNonStreaming
        );
      }
    }

    const response = await fetchResponsesWithOptions(
      baseFetch,
      input,
      init,
      activeUserAgent,
      body,
      !callerRequestedNonStreaming
    );

    if (typeof body !== "string") {
      return finalizeResponsesResult(
        response,
        false,
        callerRequestedNonStreaming
      );
    }

    return handleResponsesErrorFallback(ctx, response, activeUserAgent, body);
  };
}
