import { enCommon } from "@/lib/i18n/locales/en/common";
import { viCommon } from "@/lib/i18n/locales/vi/common";

export class InvalidAiOutputError extends Error {}
export class AiCredentialsError extends Error {}

export type AiFailureSource = "provider" | "project" | "network" | "config";

export type AiFailureCategory =
  | "decrypt_error"
  | "auth"
  | "rate_limit"
  | "timeout"
  | "network"
  | "context_length"
  | "model_config"
  | "invalid_reply"
  | "upstream_5xx"
  | "aborted";

export interface AiFailureInfo {
  status: number;
  message: string;
  temporary: boolean;
  source: AiFailureSource;
  category: AiFailureCategory;
  fallbackEligible: boolean;
  upstreamStatus?: number;
  upstreamCode?: string;
}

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
  "ERR_SSL_UNEXPECTED_EOF_WHILE_READING",
]);

const TLS_CERT_CODES = new Set([
  "ERR_TLS_CERT_ALTNAME_INVALID",
  "UNABLE_TO_VERIFY_LEAF_SIGNATURE",
  "CERT_HAS_EXPIRED",
  "DEPTH_ZERO_SELF_SIGNED_CERT",
  "SELF_SIGNED_CERT_IN_CHAIN",
]);

const SAFE_ERROR_CODE_RE = /^[A-Za-z0-9_.:-]{1,64}$/;

function sanitizeErrorCode(raw: unknown): string | undefined {
  if (typeof raw !== "string") return undefined;
  const trimmed = raw.trim();
  return SAFE_ERROR_CODE_RE.test(trimmed) ? trimmed : undefined;
}

function classifyNetworkCause(
  error: unknown
): { kind: "timeout" | "network" | "tls"; code?: string } | null {
  let current: unknown = error;
  let sawNetwork = false;
  let networkCode: string | undefined;
  for (let depth = 0; depth < 4 && current && typeof current === "object"; depth++) {
    const rec = current as {
      name?: string;
      code?: unknown;
      message?: unknown;
      cause?: unknown;
    };
    const code = typeof rec.code === "string" ? rec.code : "";
    if (TRANSIENT_TIMEOUT_CODES.has(code)) return { kind: "timeout", code };
    if (TLS_CERT_CODES.has(code)) return { kind: "tls", code };
    if (TRANSIENT_NETWORK_CODES.has(code)) {
      sawNetwork = true;
      networkCode ??= code;
    }

    const msg = typeof rec.message === "string" ? rec.message.toLowerCase() : "";
    if (
      msg.includes("headers timeout") ||
      msg.includes("body timeout") ||
      msg.includes("connect timeout") ||
      msg.includes("socket timed out")
    ) {
      return { kind: "timeout", code: sanitizeErrorCode(code) };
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
  return sawNetwork ? { kind: "network", code: networkCode } : null;
}

function extractApiErrorSignals(detail: {
  message?: unknown;
  responseBody?: unknown;
  data?: unknown;
}): { code?: string; isContextLength: boolean } {
  const parts: string[] = [];
  if (typeof detail.message === "string") parts.push(detail.message);
  let code: string | undefined;

  const inspectRecord = (obj: unknown) => {
    if (!obj || typeof obj !== "object" || Array.isArray(obj)) return;
    const rec = obj as Record<string, unknown>;
    const nested =
      rec.error && typeof rec.error === "object" && !Array.isArray(rec.error)
        ? (rec.error as Record<string, unknown>)
        : rec;
    code ??= sanitizeErrorCode(nested.code) ?? sanitizeErrorCode(nested.type);
    if (typeof nested.message === "string") parts.push(nested.message);
  };

  inspectRecord(detail.data);
  if (typeof detail.responseBody === "string" && detail.responseBody.trim()) {
    const raw = detail.responseBody.trim();
    parts.push(raw.slice(0, 600));
    try {
      inspectRecord(JSON.parse(raw));
    } catch {
      // non-JSON error body
    }
  }

  const combined = parts.join(" ").toLowerCase();
  const isContextLength =
    combined.includes("context_length_exceeded") ||
    combined.includes("maximum context length") ||
    combined.includes("context window") ||
    combined.includes("prompt is too long") ||
    combined.includes("input is too long") ||
    combined.includes("too many tokens") ||
    combined.includes("exceeds the maximum number of tokens");

  return { code, isContextLength };
}

function makeFailure(
  status: number,
  message: string,
  meta: {
    temporary?: boolean;
    source: AiFailureSource;
    category: AiFailureCategory;
    fallbackEligible?: boolean;
    upstreamStatus?: number;
    upstreamCode?: string;
  }
): AiFailureInfo {
  return {
    status,
    message,
    temporary: meta.temporary ?? false,
    source: meta.source,
    category: meta.category,
    fallbackEligible: meta.fallbackEligible ?? meta.temporary ?? false,
    ...(meta.upstreamStatus !== undefined
      ? { upstreamStatus: meta.upstreamStatus }
      : {}),
    ...(meta.upstreamCode ? { upstreamCode: meta.upstreamCode } : {}),
  };
}

function classifyApiCallDetail(
  detail: {
    statusCode?: number;
    isRetryable?: boolean;
    message?: unknown;
    responseBody?: unknown;
    data?: unknown;
  },
  t: typeof enCommon | typeof viCommon
): AiFailureInfo {
  const status = detail.statusCode;
  const signals = extractApiErrorSignals(detail);
  if (status === 429) {
    return makeFailure(429, t.aiRateLimit, {
      temporary: true,
      source: "provider",
      category: "rate_limit",
      fallbackEligible: true,
      upstreamStatus: status,
      upstreamCode: signals.code ?? "rate_limit",
    });
  }
  if (status === 408 || status === 504) {
    return makeFailure(504, t.aiTimeout, {
      temporary: true,
      source: "provider",
      category: "timeout",
      fallbackEligible: true,
      upstreamStatus: status,
      upstreamCode: signals.code,
    });
  }
  if (status === 401 || status === 403) {
    return makeFailure(502, t.aiCredentials, {
      temporary: false,
      source: "provider",
      category: "auth",
      fallbackEligible: false,
      upstreamStatus: status,
      upstreamCode: signals.code,
    });
  }
  if (status === 413 || (status && status >= 400 && status < 500 && signals.isContextLength)) {
    return makeFailure(413, t.aiContextTooLong, {
      temporary: false,
      source: "config",
      category: "context_length",
      fallbackEligible: false,
      upstreamStatus: status,
      upstreamCode: signals.code ?? "context_length_exceeded",
    });
  }
  if (status && status >= 400 && status < 500) {
    return makeFailure(502, t.aiModelConfig, {
      temporary: false,
      source: "config",
      category: "model_config",
      fallbackEligible: false,
      upstreamStatus: status,
      upstreamCode: signals.code,
    });
  }
  if (status && status < 400) {
    return makeFailure(502, t.aiInvalidReply, {
      temporary: false,
      source: "provider",
      category: "invalid_reply",
      fallbackEligible: false,
      upstreamStatus: status,
      upstreamCode: signals.code,
    });
  }
  return makeFailure(503, t.aiUnavailable, {
    temporary: detail.isRetryable !== false,
    source: "provider",
    category: "upstream_5xx",
    fallbackEligible: true,
    upstreamStatus: status,
    upstreamCode: signals.code,
  });
}

// Keep the full AI SDK out of unrelated API routes. SDK errors have stable
// names even when different server bundles load separate copies of the SDK.
export function getAiFailure(
  error: unknown,
  locale: "vi" | "en" = "en"
): AiFailureInfo | null {
  const t = locale === "vi" ? viCommon : enCommon;
  if (error instanceof InvalidAiOutputError) {
    return makeFailure(502, t.aiInvalidReply, {
      source: "provider",
      category: "invalid_reply",
      fallbackEligible: false,
      upstreamCode: "invalid_ai_output",
    });
  }
  if (error instanceof AiCredentialsError) {
    return makeFailure(502, t.aiKeyDecryptError, {
      source: "project",
      category: "decrypt_error",
      fallbackEligible: false,
      upstreamCode: "DECRYPT_FAILED",
    });
  }
  if (!error || typeof error !== "object") return null;

  const outer = error as { name?: string; lastError?: unknown };
  const retry = outer.name === "AI_RetryError";
  const cause = retry ? outer.lastError : error;
  const detail = cause as
    | {
        name?: string;
        statusCode?: number;
        isRetryable?: boolean;
        cause?: unknown;
        message?: unknown;
        responseBody?: unknown;
        data?: unknown;
      }
    | undefined;
  switch (detail?.name) {
    case "AI_APICallError":
    case "AI_StreamProviderError":
      return classifyApiCallDetail(detail, t);
    case "AI_LoadAPIKeyError":
      return makeFailure(502, t.aiCredentials, {
        source: "config",
        category: "auth",
        fallbackEligible: false,
        upstreamCode: "missing_api_key",
      });
    case "AI_NoSuchModelError":
    case "AI_LoadSettingError":
      return makeFailure(502, t.aiModelConfig, {
        source: "config",
        category: "model_config",
        fallbackEligible: false,
        upstreamCode: detail.name,
      });
    case "AI_NoObjectGeneratedError":
    case "AI_NoOutputGeneratedError":
    case "AI_NoContentGeneratedError":
    case "AI_InvalidResponseDataError":
    case "AI_EmptyResponseBodyError":
    case "AI_JSONParseError":
    case "AI_TypeValidationError":
      return makeFailure(502, t.aiInvalidReply, {
        source: "provider",
        category: "invalid_reply",
        fallbackEligible: false,
        upstreamCode: detail.name,
      });
    case "TimeoutError":
      return makeFailure(504, t.aiTimeout, {
        temporary: true,
        source: "network",
        category: "timeout",
        fallbackEligible: true,
        upstreamCode: "TIMEOUT",
      });
    case "AbortError":
      return makeFailure(408, t.aiCancelled, {
        temporary: false,
        source: "project",
        category: "aborted",
        fallbackEligible: false,
      });
    default: {
      const network = classifyNetworkCause(cause);
      if (network?.kind === "timeout") {
        return makeFailure(504, t.aiTimeout, {
          temporary: true,
          source: "network",
          category: "timeout",
          fallbackEligible: true,
          upstreamCode: network.code,
        });
      }
      if (network?.kind === "tls") {
        return makeFailure(502, t.aiModelConfig, {
          temporary: false,
          source: "network",
          category: "network",
          fallbackEligible: true,
          upstreamCode: network.code,
        });
      }
      if (network?.kind === "network") {
        return makeFailure(503, t.aiUnavailable, {
          temporary: true,
          source: "network",
          category: "network",
          fallbackEligible: true,
          upstreamCode: network.code,
        });
      }
      return retry
        ? makeFailure(503, t.aiUnavailable, {
            temporary: true,
            source: "provider",
            category: "upstream_5xx",
            fallbackEligible: true,
          })
        : null;
    }
  }
}

/**
 * Formats a concise, secret-free diagnostic error line for `ai_request_logs`
 * that identifies the failure source, upstream HTTP status, and sanitized code.
 */
export function formatAiDiagnosticError(
  error: unknown,
  locale: "vi" | "en" = "en"
): string {
  const failure = getAiFailure(error, locale);
  if (!failure) return "AI request failed";
  const tags = [
    failure.source,
    failure.upstreamStatus ? `HTTP ${failure.upstreamStatus}` : "",
    failure.upstreamCode ?? failure.category,
  ].filter(Boolean);
  return `[${tags.join(" · ")}] ${failure.message}`;
}
