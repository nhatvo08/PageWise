import {
  DEFAULT_CODEX_COMPAT_USER_AGENT,
  isClientNotAllowedError,
} from "./provider-request-fetch";
import {
  extractModelFromBody,
  getEndpointCompatHints,
  rememberEndpointCompatHints,
} from "./endpoint-compat-cache";
import {
  collectResponsesSseAsJson,
  normalizeResponsesResponsePayload,
  normalizeResponsesSseResponse,
} from "./responses-sse-compat";
import { isRecord } from "./responses-payload-compat";
import {
  getCaseInsensitiveHeader,
  isOpaqueUpstreamBadRequest,
  rewriteOpenAiResponsesRequestBody,
  stripCodexIncompatibleParams,
  stripResponsesReasoningExtras,
} from "./responses-request-rewrite";
import {
  buildErrorJsonResponse,
  isStreamRequiredError,
} from "./sse-json-bridge";

export {
  collectResponsesSseAsJson,
  getCaseInsensitiveHeader,
  rewriteOpenAiResponsesRequestBody,
  stripCodexIncompatibleParams,
  stripResponsesReasoningExtras,
};

const RESPONSES_CACHE_PROTOCOL = "openai-responses";

function getRawUrl(input: RequestInfo | URL): string {
  return typeof input === "string"
    ? input
    : input instanceof URL
      ? input.toString()
      : input.url;
}

async function readResponseTextSafely(response: Response): Promise<string> {
  try {
    return (await response.clone().text()).slice(0, 4096);
  } catch {
    return "";
  }
}

function isNonStreamingJsonBody(rawBody: string): boolean {
  try {
    const parsed: unknown = JSON.parse(rawBody);
    return isRecord(parsed) && parsed.stream !== true;
  } catch {
    return false;
  }
}

function withStreamEnabled(rawBody: string): string | null {
  try {
    const parsed: unknown = JSON.parse(rawBody);
    if (!isRecord(parsed)) return null;
    return JSON.stringify({ ...parsed, stream: true });
  } catch {
    return null;
  }
}

async function normalizeNonStreamingResponsesJson(
  response: Response
): Promise<Response> {
  if (!response.ok) return response;
  const contentType = response.headers.get("content-type")?.toLowerCase() ?? "";
  if (!contentType.includes("application/json")) return response;
  const raw = await response.text();
  try {
    const parsed: unknown = JSON.parse(raw);
    if (isRecord(parsed)) {
      if (isRecord(parsed.error) && !Array.isArray(parsed.output)) {
        return buildErrorJsonResponse(parsed.error);
      }
      if (Array.isArray(parsed.output) || "status" in parsed || "id" in parsed) {
        return new Response(
          JSON.stringify(normalizeResponsesResponsePayload(parsed)),
          { status: 200, headers: { "content-type": "application/json" } }
        );
      }
    }
  } catch {
    // leave raw payload untouched
  }
  return new Response(raw, {
    status: response.status,
    statusText: response.statusText,
    headers: response.headers,
  });
}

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
    let body: BodyInit | null | undefined =
      typeof init?.body === "string"
        ? rewriteOpenAiResponsesRequestBody(init.body)
        : init?.body;
    const model = extractModelFromBody(body);
    const cachedHints = getEndpointCompatHints(
      rawUrl,
      RESPONSES_CACHE_PROTOCOL,
      model
    );
    const callerRequestedNonStreaming =
      typeof body === "string" && isNonStreamingJsonBody(body);

    if (typeof body === "string") {
      if (cachedHints.stripCodexOptionalParams) {
        body = stripCodexIncompatibleParams(body) ?? body;
      }
      if (cachedHints.stripResponsesReasoningExtras) {
        body = stripResponsesReasoningExtras(body) ?? body;
      }
    }

    const fetchWithOptions = (
      userAgentValue: string,
      requestBody: BodyInit | null | undefined,
      acceptSse = false
    ) => {
      const headers = new Headers(init?.headers);
      headers.set("user-agent", userAgentValue);
      if (
        userAgentValue.toLowerCase().startsWith("codex_cli_rs") &&
        !headers.has("originator")
      ) {
        headers.set("originator", "codex_cli_rs");
      }
      if (acceptSse) headers.set("accept", "text/event-stream");
      return baseFetch(input, { ...init, headers, body: requestBody });
    };

    const finalizeResponse = async (
      res: Response,
      collectForNonStreaming: boolean
    ): Promise<Response> => {
      if (!res.ok) return res;
      if (collectForNonStreaming) {
        const ct = res.headers.get("content-type")?.toLowerCase() ?? "";
        return ct.includes("application/json")
          ? normalizeNonStreamingResponsesJson(res)
          : collectResponsesSseAsJson(res);
      }
      return callerRequestedNonStreaming
        ? normalizeNonStreamingResponsesJson(res)
        : normalizeResponsesSseResponse(res);
    };

    const retryWithProgressiveStripping = async (
      ua: string,
      candidateBody: string,
      asStream: boolean,
      initialRes?: Response
    ) => {
      let currentBody = candidateBody;
      let strippedCodex = false;
      let strippedExtras = false;
      let res =
        initialRes ?? (await fetchWithOptions(ua, currentBody, asStream));

      if (res.status === 400 || res.status === 422) {
        const errText = await readResponseTextSafely(res);
        if (isOpaqueUpstreamBadRequest(errText)) {
          const stripped = stripCodexIncompatibleParams(currentBody);
          if (stripped) {
            currentBody = stripped;
            strippedCodex = true;
            res = await fetchWithOptions(ua, currentBody, asStream);
          }
        }
      }

      if (res.status === 400 || res.status === 422) {
        const errText = await readResponseTextSafely(res);
        if (isOpaqueUpstreamBadRequest(errText)) {
          const strippedMore = stripResponsesReasoningExtras(currentBody);
          if (strippedMore) {
            currentBody = strippedMore;
            strippedExtras = true;
            res = await fetchWithOptions(ua, currentBody, asStream);
          }
        }
      }
      return { response: res, strippedCodex, strippedExtras };
    };

    let activeUserAgent =
      cachedHints.useCompatUserAgent && !userAgent?.trim()
        ? DEFAULT_CODEX_COMPAT_USER_AGENT
        : resolvedUserAgent;

    if (
      callerRequestedNonStreaming &&
      cachedHints.requireStream &&
      typeof body === "string"
    ) {
      const streamBody = withStreamEnabled(body);
      if (streamBody) {
        const { response: sseRes, strippedCodex, strippedExtras } =
          await retryWithProgressiveStripping(activeUserAgent, streamBody, true);
        if (sseRes.ok && (strippedCodex || strippedExtras)) {
          rememberEndpointCompatHints(
            rawUrl,
            RESPONSES_CACHE_PROTOCOL,
            {
              ...(strippedCodex ? { stripCodexOptionalParams: true } : {}),
              ...(strippedExtras
                ? { stripResponsesReasoningExtras: true }
                : {}),
            },
            model
          );
        }
        return finalizeResponse(sseRes, true);
      }
    }

    let response = await fetchWithOptions(
      activeUserAgent,
      body,
      !callerRequestedNonStreaming
    );

    if (
      response.status === 403 &&
      activeUserAgent !== DEFAULT_CODEX_COMPAT_USER_AGENT &&
      typeof body === "string"
    ) {
      const responseText = await readResponseTextSafely(response);
      if (isClientNotAllowedError(responseText)) {
        activeUserAgent = DEFAULT_CODEX_COMPAT_USER_AGENT;
        response = await fetchWithOptions(
          activeUserAgent,
          body,
          !callerRequestedNonStreaming
        );
        if (response.ok) {
          rememberEndpointCompatHints(rawUrl, RESPONSES_CACHE_PROTOCOL, {
            useCompatUserAgent: true,
          });
        }
      }
    }

    if (
      (response.status === 400 ||
        response.status === 403 ||
        response.status === 422) &&
      typeof body === "string"
    ) {
      const errorText = await readResponseTextSafely(response);

      if (callerRequestedNonStreaming && isStreamRequiredError(errorText)) {
        const streamBody = withStreamEnabled(body);
        if (streamBody) {
          const { response: sseRes, strippedCodex, strippedExtras } =
            await retryWithProgressiveStripping(
              activeUserAgent,
              streamBody,
              true
            );
          if (sseRes.ok) {
            rememberEndpointCompatHints(
              rawUrl,
              RESPONSES_CACHE_PROTOCOL,
              {
                requireStream: true,
                ...(strippedCodex ? { stripCodexOptionalParams: true } : {}),
                ...(strippedExtras
                  ? { stripResponsesReasoningExtras: true }
                  : {}),
              },
              model
            );
          }
          return finalizeResponse(sseRes, true);
        }
      }

      if (
        (response.status === 400 || response.status === 422) &&
        isOpaqueUpstreamBadRequest(errorText)
      ) {
        if (callerRequestedNonStreaming) {
          const streamBody = withStreamEnabled(body);
          if (streamBody) {
            const strippedOnce = stripCodexIncompatibleParams(streamBody);
            const firstCandidate = strippedOnce ?? streamBody;
            let finalRes = await fetchWithOptions(
              activeUserAgent,
              firstCandidate,
              true
            );
            let strippedExtras = false;
            if (finalRes.status === 400 || finalRes.status === 422) {
              const err2 = await readResponseTextSafely(finalRes);
              if (isOpaqueUpstreamBadRequest(err2)) {
                const strippedMore =
                  stripResponsesReasoningExtras(firstCandidate);
                if (strippedMore) {
                  strippedExtras = true;
                  finalRes = await fetchWithOptions(
                    activeUserAgent,
                    strippedMore,
                    true
                  );
                }
              }
            }
            if (finalRes.ok) {
              rememberEndpointCompatHints(
                rawUrl,
                RESPONSES_CACHE_PROTOCOL,
                {
                  requireStream: true,
                  ...(strippedOnce ? { stripCodexOptionalParams: true } : {}),
                  ...(strippedExtras
                    ? { stripResponsesReasoningExtras: true }
                    : {}),
                },
                model
              );
            }
            return finalizeResponse(finalRes, true);
          }
        } else {
          const { response: retriedRes, strippedCodex, strippedExtras } =
            await retryWithProgressiveStripping(
              activeUserAgent,
              body,
              true,
              response
            );
          if (retriedRes.ok && (strippedCodex || strippedExtras)) {
            rememberEndpointCompatHints(
              rawUrl,
              RESPONSES_CACHE_PROTOCOL,
              {
                ...(strippedCodex ? { stripCodexOptionalParams: true } : {}),
                ...(strippedExtras
                  ? { stripResponsesReasoningExtras: true }
                  : {}),
              },
              model
            );
          }
          return finalizeResponse(retriedRes, false);
        }
      }
    }

    return finalizeResponse(response, false);
  };
}
