import {
  DEFAULT_CODEX_COMPAT_USER_AGENT,
  isClientNotAllowedError,
} from "./provider-request-fetch";
import { isRejectedCompatUserAgentError } from "./provider-fetch-helpers";
import {
  rememberEndpointCompatHints,
  type EndpointCompatHints,
} from "./endpoint-compat-cache";
import {
  collectResponsesSseAsJson,
  normalizeResponsesResponsePayload,
  normalizeResponsesSseResponse,
} from "./responses-sse-compat";
import { isRecord } from "./responses-payload-compat";
import {
  isOpaqueUpstreamBadRequest,
  rewriteOpenAiResponsesRequestBody,
  stripCodexIncompatibleParams,
  stripResponsesReasoningExtras,
} from "./responses-request-rewrite";
import {
  buildErrorJsonResponse,
  isStreamRequiredError,
} from "./sse-json-bridge";

export const RESPONSES_CACHE_PROTOCOL = "openai-responses";

export function getRawUrl(input: RequestInfo | URL): string {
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

export function isNonStreamingJsonBody(rawBody: string): boolean {
  try {
    const parsed: unknown = JSON.parse(rawBody);
    return isRecord(parsed) && parsed.stream !== true;
  } catch {
    return false;
  }
}

export function withStreamEnabled(rawBody: string): string | null {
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

export function prepareResponsesBody(
  rawInitBody: BodyInit | null | undefined,
  cachedHints: EndpointCompatHints
): BodyInit | null | undefined {
  let body: BodyInit | null | undefined =
    typeof rawInitBody === "string"
      ? rewriteOpenAiResponsesRequestBody(rawInitBody)
      : rawInitBody;
  if (typeof body === "string") {
    if (cachedHints.stripCodexOptionalParams) {
      body = stripCodexIncompatibleParams(body) ?? body;
    }
    if (cachedHints.stripResponsesReasoningExtras) {
      body = stripResponsesReasoningExtras(body) ?? body;
    }
  }
  return body;
}

export function fetchResponsesWithOptions(
  baseFetch: typeof fetch,
  input: RequestInfo | URL,
  init: RequestInit | undefined,
  userAgentValue: string | undefined,
  requestBody: BodyInit | null | undefined,
  acceptSse = false
): Promise<Response> {
  const headers = new Headers(init?.headers);
  if (userAgentValue) {
    headers.set("user-agent", userAgentValue);
    if (
      userAgentValue.toLowerCase().startsWith("codex_cli_rs") &&
      !headers.has("originator")
    ) {
      headers.set("originator", "codex_cli_rs");
    }
  } else {
    headers.delete("originator");
  }
  if (acceptSse) headers.set("accept", "text/event-stream");
  return baseFetch(input, { ...init, headers, body: requestBody });
}

export async function finalizeResponsesResult(
  res: Response,
  collectForNonStreaming: boolean,
  callerRequestedNonStreaming: boolean
): Promise<Response> {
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
}

export interface ResponsesRetryContext {
  baseFetch: typeof fetch;
  input: RequestInfo | URL;
  init: RequestInit | undefined;
  rawUrl: string;
  model: string | undefined;
  callerRequestedNonStreaming: boolean;
  explicitUserAgent?: boolean;
}

export async function retryWithProgressiveStripping(
  ctx: ResponsesRetryContext,
  ua: string | undefined,
  candidateBody: string,
  asStream: boolean,
  initialRes?: Response
) {
  let currentBody = candidateBody;
  let strippedCodex = false;
  let strippedExtras = false;
  let res =
    initialRes ??
    (await fetchResponsesWithOptions(
      ctx.baseFetch,
      ctx.input,
      ctx.init,
      ua,
      currentBody,
      asStream
    ));

  if (res.status === 400 || res.status === 422) {
    const errText = await readResponseTextSafely(res);
    if (isOpaqueUpstreamBadRequest(errText)) {
      const stripped = stripCodexIncompatibleParams(currentBody);
      if (stripped) {
        currentBody = stripped;
        strippedCodex = true;
        res = await fetchResponsesWithOptions(
          ctx.baseFetch,
          ctx.input,
          ctx.init,
          ua,
          currentBody,
          asStream
        );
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
        res = await fetchResponsesWithOptions(
          ctx.baseFetch,
          ctx.input,
          ctx.init,
          ua,
          currentBody,
          asStream
        );
      }
    }
  }
  return { response: res, strippedCodex, strippedExtras };
}

async function handleNonStreamingOpaqueBadRequest(
  ctx: ResponsesRetryContext,
  activeUserAgent: string | undefined,
  streamBody: string
): Promise<Response> {
  const strippedOnce = stripCodexIncompatibleParams(streamBody);
  const firstCandidate = strippedOnce ?? streamBody;
  let finalRes = await fetchResponsesWithOptions(
    ctx.baseFetch,
    ctx.input,
    ctx.init,
    activeUserAgent,
    firstCandidate,
    true
  );
  let strippedExtras = false;
  if (finalRes.status === 400 || finalRes.status === 422) {
    const err2 = await readResponseTextSafely(finalRes);
    if (isOpaqueUpstreamBadRequest(err2)) {
      const strippedMore = stripResponsesReasoningExtras(firstCandidate);
      if (strippedMore) {
        strippedExtras = true;
        finalRes = await fetchResponsesWithOptions(
          ctx.baseFetch,
          ctx.input,
          ctx.init,
          activeUserAgent,
          strippedMore,
          true
        );
      }
    }
  }
  if (finalRes.ok) {
    rememberEndpointCompatHints(
      ctx.rawUrl,
      RESPONSES_CACHE_PROTOCOL,
      {
        requireStream: true,
        ...(strippedOnce ? { stripCodexOptionalParams: true } : {}),
        ...(strippedExtras ? { stripResponsesReasoningExtras: true } : {}),
      },
      ctx.model
    );
  }
  return finalizeResponsesResult(
    finalRes,
    true,
    ctx.callerRequestedNonStreaming
  );
}

export async function handleResponsesErrorFallback(
  ctx: ResponsesRetryContext,
  initialResponse: Response,
  activeUserAgent: string | undefined,
  body: string
): Promise<Response> {
  let response = initialResponse;
  let ua = activeUserAgent;

  if (
    (response.status === 400 || response.status === 403) &&
    ua === DEFAULT_CODEX_COMPAT_USER_AGENT &&
    !ctx.explicitUserAgent
  ) {
    const responseText = await readResponseTextSafely(response);
    if (isRejectedCompatUserAgentError(responseText)) {
      const retried = await fetchResponsesWithOptions(
        ctx.baseFetch,
        ctx.input,
        ctx.init,
        undefined,
        body,
        !ctx.callerRequestedNonStreaming
      );
      if (retried.ok) {
        ua = undefined;
        response = retried;
        rememberEndpointCompatHints(ctx.rawUrl, RESPONSES_CACHE_PROTOCOL, {
          avoidCompatUserAgent: true,
        });
      }
    }
  }

  if (response.status === 403 && ua !== DEFAULT_CODEX_COMPAT_USER_AGENT) {
    const responseText = await readResponseTextSafely(response);
    if (isClientNotAllowedError(responseText)) {
      ua = DEFAULT_CODEX_COMPAT_USER_AGENT;
      response = await fetchResponsesWithOptions(
        ctx.baseFetch,
        ctx.input,
        ctx.init,
        ua,
        body,
        !ctx.callerRequestedNonStreaming
      );
      if (response.ok) {
        rememberEndpointCompatHints(ctx.rawUrl, RESPONSES_CACHE_PROTOCOL, {
          useCompatUserAgent: true,
        });
      }
    }
  }

  if (
    response.status === 400 ||
    response.status === 403 ||
    response.status === 422
  ) {
    const errorText = await readResponseTextSafely(response);
    if (ctx.callerRequestedNonStreaming && isStreamRequiredError(errorText)) {
      const streamBody = withStreamEnabled(body);
      if (streamBody) {
        const { response: sseRes, strippedCodex, strippedExtras } =
          await retryWithProgressiveStripping(ctx, ua, streamBody, true);
        if (sseRes.ok) {
          rememberEndpointCompatHints(
            ctx.rawUrl,
            RESPONSES_CACHE_PROTOCOL,
            {
              requireStream: true,
              ...(strippedCodex ? { stripCodexOptionalParams: true } : {}),
              ...(strippedExtras ? { stripResponsesReasoningExtras: true } : {}),
            },
            ctx.model
          );
        }
        return finalizeResponsesResult(
          sseRes,
          true,
          ctx.callerRequestedNonStreaming
        );
      }
    }

    if (
      (response.status === 400 || response.status === 422) &&
      isOpaqueUpstreamBadRequest(errorText)
    ) {
      if (ctx.callerRequestedNonStreaming) {
        const streamBody = withStreamEnabled(body);
        if (streamBody) {
          return handleNonStreamingOpaqueBadRequest(ctx, ua, streamBody);
        }
      } else {
        const { response: retriedRes, strippedCodex, strippedExtras } =
          await retryWithProgressiveStripping(ctx, ua, body, true, response);
        if (retriedRes.ok && (strippedCodex || strippedExtras)) {
          rememberEndpointCompatHints(
            ctx.rawUrl,
            RESPONSES_CACHE_PROTOCOL,
            {
              ...(strippedCodex ? { stripCodexOptionalParams: true } : {}),
              ...(strippedExtras ? { stripResponsesReasoningExtras: true } : {}),
            },
            ctx.model
          );
        }
        return finalizeResponsesResult(
          retriedRes,
          false,
          ctx.callerRequestedNonStreaming
        );
      }
    }
  }

  return finalizeResponsesResult(
    response,
    false,
    ctx.callerRequestedNonStreaming
  );
}
