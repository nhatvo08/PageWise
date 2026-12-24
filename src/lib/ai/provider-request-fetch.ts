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

export type CompatFetchProtocol =
  | "openai-compatible"
  | "openai"
  | "google"
  | "anthropic";

export const DEFAULT_CODEX_COMPAT_USER_AGENT = "codex_cli_rs/0.178.0";
export const DEFAULT_CLAUDE_COMPAT_USER_AGENT =
  "claude-cli/1.0.88 (external, cli)";
export const DEFAULT_GEMINI_COMPAT_USER_AGENT = "gemini-cli/0.1.0";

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
  "reasoning",
  "seed",
  "stop",
] as const;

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

export function isClientNotAllowedError(responseText: string): boolean {
  const lower = responseText.toLowerCase();
  return (
    lower.includes("client_not_allowed") ||
    lower.includes("client is not allowed") ||
    lower.includes("unsupported client") ||
    /仅支持.*(编程|开发)客户端|只能.*(编程|开发)客户端/.test(responseText)
  );
}

function getRawUrl(input: RequestInfo | URL): string {
  return typeof input === "string"
    ? input
    : input instanceof URL
      ? input.toString()
      : input.url;
}

function replaceRequestUrl(input: RequestInfo | URL, nextUrl: string): RequestInfo | URL {
  if (input instanceof Request) {
    return new Request(nextUrl, input);
  }
  return nextUrl;
}

function applyQueryParams(
  input: RequestInfo | URL,
  params: Record<string, string>
): RequestInfo | URL {
  if (Object.keys(params).length === 0) return input;
  try {
    const url = new URL(getRawUrl(input));
    for (const [key, value] of Object.entries(params)) {
      url.searchParams.set(key, value);
    }
    return replaceRequestUrl(input, url.toString());
  } catch {
    return input;
  }
}

function buildMissingV1FallbackUrl(input: RequestInfo | URL): string | null {
  try {
    const url = new URL(getRawUrl(input));
    if (
      /^\/(chat\/completions|responses|embeddings)$/i.test(url.pathname)
    ) {
      url.pathname = `/v1${url.pathname}`;
      return url.toString();
    }
    return null;
  } catch {
    return null;
  }
}

function mergeJsonBody(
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

function findCaseInsensitiveHeader(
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
    lower.includes("unrecognized request argument") ||
    lower.includes("invalid parameter") ||
    lower.includes("does not support")
  );
}

function stripUnsupportedParamsFromBody(
  rawBody: string,
  errorText: string
): string | null {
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
  let removed = false;
  for (const param of STRIPPABLE_OPTIONAL_PARAMS) {
    if (param in body && lowerError.includes(param)) {
      delete body[param];
      removed = true;
    }
  }
  return removed ? JSON.stringify(body) : null;
}

async function readClonedTextSafely(response: Response): Promise<string> {
  try {
    return (await response.clone().text()).slice(0, 4096);
  } catch {
    return "";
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
 * - Retries once with a protocol-appropriate coding-client User-Agent on
 *   `403 client_not_allowed` gateway rejections.
 * - Retries once with `/v1/...` when a bare-origin OpenAI endpoint returns 404.
 * - Strips explicitly rejected optional sampling/token params on 400.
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
  const fallbackUserAgent = getCompatUserAgentForProtocol(
    context?.providerType
  );
  const supportsV1Fallback =
    context?.providerType === "openai" ||
    context?.providerType === "openai-compatible";

  return (async (input: RequestInfo | URL, init?: RequestInit) => {
    let currentInput = applyQueryParams(input, queryParams);
    let currentBody = init
      ? mergeJsonBody(init.body, bodyOverrides)
      : undefined;

    const execute = (
      targetInput: RequestInfo | URL,
      targetBody: BodyInit | null | undefined,
      overrideUserAgent?: string
    ) => {
      if (!init && !overrideUserAgent) {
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
        : explicitUserAgent;
    let response = await execute(currentInput, currentBody, activeUserAgent);

    if (response.status === 403 && activeUserAgent !== fallbackUserAgent) {
      const errorText = await readClonedTextSafely(response);
      if (isClientNotAllowedError(errorText)) {
        activeUserAgent = fallbackUserAgent;
        response = await execute(currentInput, currentBody, activeUserAgent);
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
            response = await execute(currentInput, currentBody, activeUserAgent);
          }
        }
      }
    }

    if (response.status === 400 && typeof currentBody === "string") {
      const errorText = await readClonedTextSafely(response);
      const strippedBody = stripUnsupportedParamsFromBody(
        currentBody,
        errorText
      );
      if (strippedBody) {
        currentBody = strippedBody;
        response = await execute(currentInput, currentBody, activeUserAgent);
      }
    }

    return response;
  }) as typeof fetch;
}
