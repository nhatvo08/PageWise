import { enCommon } from "@/lib/i18n/locales/en/common";
import { viCommon } from "@/lib/i18n/locales/vi/common";

export class InvalidAiOutputError extends Error {}
export class AiCredentialsError extends Error {}

const TRANSIENT_TIMEOUT_CODES = new Set([
  "ETIMEDOUT",
  "UND_ERR_CONNECT_TIMEOUT",
  "UND_ERR_HEADERS_TIMEOUT",
  "UND_ERR_BODY_TIMEOUT",
]);

const TRANSIENT_NETWORK_CODES = new Set([
  "ECONNRESET",
  "EPIPE",
  "ECONNREFUSED",
  "ECONNABORTED",
  "ENOTFOUND",
  "EAI_AGAIN",
  "ENETUNREACH",
  "EHOSTUNREACH",
  "UND_ERR_SOCKET",
  "UND_ERR_CLOSED",
  "ERR_HTTP_SOCKET_EOF",
  "ERR_STREAM_PREMATURE_CLOSE",
]);

function classifyNetworkCause(error: unknown): "timeout" | "network" | null {
  let current: unknown = error;
  let sawNetwork = false;
  for (let depth = 0; depth < 4 && current && typeof current === "object"; depth++) {
    const rec = current as {
      name?: string;
      code?: unknown;
      message?: unknown;
      cause?: unknown;
    };
    const code = typeof rec.code === "string" ? rec.code : "";
    if (TRANSIENT_TIMEOUT_CODES.has(code)) return "timeout";
    if (TRANSIENT_NETWORK_CODES.has(code)) sawNetwork = true;

    const msg = typeof rec.message === "string" ? rec.message.toLowerCase() : "";
    if (
      msg.includes("headers timeout") ||
      msg.includes("body timeout") ||
      msg.includes("connect timeout") ||
      msg.includes("socket timed out")
    ) {
      return "timeout";
    }
    if (
      msg === "fetch failed" ||
      msg.includes("fetch failed") ||
      msg.includes("socket hang up") ||
      msg.includes("other side closed") ||
      msg.includes("premature close") ||
      msg.includes("client network socket disconnected") ||
      msg.includes("econnreset") ||
      msg.includes("unexpected eof") ||
      (rec.name === "TypeError" && msg.includes("terminated"))
    ) {
      sawNetwork = true;
    }
    current = rec.cause;
  }
  return sawNetwork ? "network" : null;
}

// Keep the full AI SDK out of unrelated API routes. SDK errors have stable
// names even when different server bundles load separate copies of the SDK.
export function getAiFailure(error: unknown, locale: "vi" | "en" = "en") {
  const t = locale === "vi" ? viCommon : enCommon;
  const failure = (status: number, message: string, temporary = false) => ({
    status,
    message,
    temporary,
  });
  if (error instanceof InvalidAiOutputError) return failure(502, t.aiInvalidReply);
  if (error instanceof AiCredentialsError) return failure(502, t.aiCredentials);
  if (!error || typeof error !== "object") return null;

  const outer = error as { name?: string; lastError?: unknown };
  const retry = outer.name === "AI_RetryError";
  const cause = retry ? outer.lastError : error;
  const detail = cause as
    | { name?: string; statusCode?: number; isRetryable?: boolean; cause?: unknown }
    | undefined;
  switch (detail?.name) {
    case "AI_APICallError": {
      const status = detail.statusCode;
      if (status === 429) return failure(429, t.aiRateLimit, true);
      if (status === 408 || status === 504) return failure(504, t.aiTimeout, true);
      if (status === 401 || status === 403) return failure(502, t.aiCredentials);
      if (status && status >= 400 && status < 500) {
        return failure(502, t.aiModelConfig);
      }
      if (status && status < 400) return failure(502, t.aiInvalidReply);
      return failure(503, t.aiUnavailable, detail.isRetryable !== false);
    }
    case "AI_LoadAPIKeyError":
      return failure(502, t.aiCredentials);
    case "AI_NoSuchModelError":
    case "AI_LoadSettingError":
      return failure(502, t.aiModelConfig);
    case "AI_NoObjectGeneratedError":
    case "AI_NoOutputGeneratedError":
    case "AI_NoContentGeneratedError":
    case "AI_InvalidResponseDataError":
    case "AI_EmptyResponseBodyError":
    case "AI_JSONParseError":
    case "AI_TypeValidationError":
      return failure(502, t.aiInvalidReply);
    case "AI_StreamProviderError": {
      const status = detail.statusCode;
      if (status === 429) return failure(429, t.aiRateLimit, true);
      if (status === 408 || status === 504) return failure(504, t.aiTimeout, true);
      if (status === 401 || status === 403) return failure(502, t.aiCredentials);
      if (status && status >= 400 && status < 500) {
        return failure(502, t.aiModelConfig);
      }
      return failure(503, t.aiUnavailable, detail.isRetryable !== false);
    }
    case "TimeoutError":
      return failure(504, t.aiTimeout, true);
    case "AbortError":
      return failure(408, t.aiCancelled);
    default: {
      const networkKind = classifyNetworkCause(cause);
      if (networkKind === "timeout") return failure(504, t.aiTimeout, true);
      if (networkKind === "network") return failure(503, t.aiUnavailable, true);
      return retry ? failure(503, t.aiUnavailable, true) : null;
    }
  }
}
