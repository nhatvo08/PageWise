import { buildErrorJsonResponse } from "./sse-json-bridge";

const STRIPPABLE_OPTIONAL_PARAMS = [
  "max_output_tokens",
  "max_completion_tokens",
  "max_tokens",
  "temperature",
  "top_p",
  "top_k",
  "frequency_penalty",
  "presence_penalty",
  "reasoning_effort",
  "reasoning_summary",
  "reasoning",
  "thinking",
  "thinking_config",
  "include",
  "service_tier",
  "truncation",
  "parallel_tool_calls",
  "max_tool_calls",
  "stream_options",
  "store",
  "seed",
  "stop",
  "logit_bias",
  "user",
  "metadata",
  "task_type",
  "taskType",
  "verbosity",
] as const;

export function isRejectedCompatUserAgentError(responseText: string): boolean {
  const lower = responseText.toLowerCase();
  if (
    lower.includes("invalid_api_key") ||
    lower.includes("invalid api key") ||
    lower.includes("insufficient_quota") ||
    lower.includes("rate_limit")
  ) {
    return false;
  }
  return (
    lower.includes("originator") ||
    lower.includes("codex_cli") ||
    lower.includes("blocked user-agent") ||
    lower.includes("disallowed user-agent") ||
    lower.includes("forbidden header")
  );
}

export function isClientNotAllowedError(responseText: string): boolean {
  const lower = responseText.toLowerCase();
  if (
    lower.includes("invalid_api_key") ||
    lower.includes("invalid api key") ||
    lower.includes("insufficient_quota") ||
    lower.includes("content_policy") ||
    lower.includes("safety_check")
  ) {
    return false;
  }
  return (
    lower.includes("client_not_allowed") ||
    lower.includes("client is not allowed") ||
    lower.includes("unsupported client") ||
    lower.includes("forbidden client") ||
    lower.includes("invalid client") ||
    lower.includes("client check failed") ||
    lower.includes("only programming clients") ||
    lower.includes("coding client") ||
    lower.includes("invalid user-agent") ||
    /仅支持.*(编程|开发)客户端|只能.*(编程|开发)客户端|不允许.*客户端|请使用.*(codex|claude|gemini)/i.test(
      responseText
    )
  );
}

export function getRawRequestUrl(input: RequestInfo | URL): string {
  return typeof input === "string"
    ? input
    : input instanceof URL
      ? input.toString()
      : input.url;
}

export function replaceRequestUrl(
  input: RequestInfo | URL,
  nextUrl: string
): RequestInfo | URL {
  if (input instanceof Request) {
    return new Request(nextUrl, input);
  }
  return nextUrl;
}

export function applyQueryParams(
  input: RequestInfo | URL,
  params: Record<string, string>
): RequestInfo | URL {
  if (Object.keys(params).length === 0) return input;
  try {
    const url = new URL(getRawRequestUrl(input));
    for (const [key, value] of Object.entries(params)) {
      url.searchParams.set(key, value);
    }
    return replaceRequestUrl(input, url.toString());
  } catch {
    return input;
  }
}

export function buildMissingV1FallbackUrl(
  input: RequestInfo | URL
): string | null {
  try {
    const url = new URL(getRawRequestUrl(input));
    if (/^\/(chat\/completions|responses|embeddings)$/i.test(url.pathname)) {
      url.pathname = `/v1${url.pathname}`;
      return url.toString();
    }
    return null;
  } catch {
    return null;
  }
}

export function isResponsesEndpointUrl(input: RequestInfo | URL): boolean {
  try {
    return /\/responses\/?$/i.test(new URL(getRawRequestUrl(input)).pathname);
  } catch {
    return false;
  }
}

export function mergeJsonBody(
  body: BodyInit | null | undefined,
  overrides: Record<string, unknown>
): BodyInit | null | undefined {
  if (typeof body !== "string" || Object.keys(overrides).length === 0) {
    return body;
  }
  try {
    const parsed: unknown = JSON.parse(body);
    if (!parsed || typeof parsed !== "object" || Array.isArray(parsed)) {
      return body;
    }
    return JSON.stringify({
      ...(parsed as Record<string, unknown>),
      ...overrides,
    });
  } catch {
    return body;
  }
}

export function stripNamedParamsFromBody(
  rawBody: string,
  paramsToStrip: readonly string[]
): string | null {
  if (paramsToStrip.length === 0) return null;
  let parsed: unknown;
  try {
    parsed = JSON.parse(rawBody);
  } catch {
    return null;
  }
  if (!parsed || typeof parsed !== "object" || Array.isArray(parsed)) {
    return null;
  }
  const body = { ...(parsed as Record<string, unknown>) };
  let removed = false;
  for (const param of paramsToStrip) {
    if (param in body) {
      delete body[param];
      removed = true;
    }
  }
  return removed ? JSON.stringify(body) : null;
}

export function findCaseInsensitiveHeader(
  headers: Record<string, string>,
  name: string
): string | undefined {
  const target = name.toLowerCase();
  for (const [key, value] of Object.entries(headers)) {
    if (key.toLowerCase() === target) return value;
  }
  return undefined;
}

function isUnsupportedParamMessage(responseText: string): boolean {
  const lower = responseText.toLowerCase();
  return (
    lower.includes("unsupported parameter") ||
    lower.includes("not supported") ||
    lower.includes("unknown parameter") ||
    lower.includes("unknown field") ||
    lower.includes("unrecognized request argument") ||
    lower.includes("unrecognized_key") ||
    lower.includes("invalid parameter") ||
    lower.includes("does not support") ||
    lower.includes("extra inputs are not permitted") ||
    lower.includes("unexpected keyword argument")
  );
}

export function stripUnsupportedParamsFromBody(
  rawBody: string,
  errorText: string
): { body: string; removed: string[] } | null {
  if (!isUnsupportedParamMessage(errorText)) return null;
  let parsed: unknown;
  try {
    parsed = JSON.parse(rawBody);
  } catch {
    return null;
  }
  if (!parsed || typeof parsed !== "object" || Array.isArray(parsed)) {
    return null;
  }
  const body = { ...(parsed as Record<string, unknown>) };
  const lowerError = errorText.toLowerCase();
  const removed: string[] = [];
  for (const param of STRIPPABLE_OPTIONAL_PARAMS) {
    if (param in body && lowerError.includes(param.toLowerCase())) {
      delete body[param];
      removed.push(param);
    }
  }
  return removed.length > 0 ? { body: JSON.stringify(body), removed } : null;
}

export function isNonStreamingJsonBody(rawBody: string): boolean {
  try {
    const parsed: unknown = JSON.parse(rawBody);
    return (
      Boolean(parsed) &&
      typeof parsed === "object" &&
      !Array.isArray(parsed) &&
      (parsed as Record<string, unknown>).stream !== true
    );
  } catch {
    return false;
  }
}

export function withStreamTrue(rawBody: string): string | null {
  try {
    const parsed: unknown = JSON.parse(rawBody);
    if (!parsed || typeof parsed !== "object" || Array.isArray(parsed)) {
      return null;
    }
    return JSON.stringify({
      ...(parsed as Record<string, unknown>),
      stream: true,
    });
  } catch {
    return null;
  }
}

export async function readClonedTextSafely(
  response: Response
): Promise<string> {
  try {
    return (await response.clone().text()).slice(0, 4096);
  } catch {
    return "";
  }
}

export async function normalizeEmbeddedJsonErrorResponse(
  response: Response
): Promise<Response> {
  if (!response.ok) return response;
  const contentType = response.headers.get("content-type")?.toLowerCase() ?? "";
  if (!contentType.includes("application/json")) return response;
  const raw = await readClonedTextSafely(response);
  if (!raw.includes('"error"')) return response;
  try {
    const parsed: unknown = JSON.parse(raw);
    if (
      parsed &&
      typeof parsed === "object" &&
      !Array.isArray(parsed) &&
      "error" in parsed
    ) {
      const rec = parsed as Record<string, unknown>;
      const hasPayload =
        "choices" in rec ||
        "output" in rec ||
        "content" in rec ||
        "candidates" in rec ||
        "data" in rec;
      if (
        !hasPayload &&
        rec.error &&
        typeof rec.error === "object" &&
        !Array.isArray(rec.error)
      ) {
        return buildErrorJsonResponse(rec.error as Record<string, unknown>);
      }
    }
  } catch {
    // response may be > 4KB valid JSON; leave untouched
  }
  return response;
}
