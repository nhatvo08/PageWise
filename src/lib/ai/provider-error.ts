import { enCommon } from "@/lib/i18n/locales/en/common";
import { viCommon } from "@/lib/i18n/locales/vi/common";

export class InvalidAiOutputError extends Error {}
export class AiCredentialsError extends Error {}

// Keep the full AI SDK out of unrelated API routes. SDK errors have stable
// names even when different server bundles load separate copies of the SDK.
export function getAiFailure(error: unknown, locale: "vi" | "en" = "en") {
  const t = locale === "vi" ? viCommon : enCommon;
  const failure = (status: number, message: string, temporary = false) =>
    ({ status, message, temporary });
  if (error instanceof InvalidAiOutputError) return failure(502, t.aiInvalidReply);
  if (error instanceof AiCredentialsError) return failure(502, t.aiCredentials);
  if (!error || typeof error !== "object") return null;

  const outer = error as { name?: string; lastError?: unknown };
  const retry = outer.name === "AI_RetryError";
  const cause = retry ? outer.lastError : error;
  const detail = cause as { name?: string; statusCode?: number; isRetryable?: boolean } | undefined;
  switch (detail?.name) {
    case "AI_APICallError": {
      const status = detail.statusCode;
      if (status === 429) return failure(429, t.aiRateLimit, true);
      if (status === 408 || status === 504) return failure(504, t.aiTimeout, true);
      if (status === 401 || status === 403) return failure(502, t.aiCredentials);
      if (status && status >= 400 && status < 500) return failure(502, t.aiModelConfig);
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
    case "AI_StreamProviderError":
      return failure(502, t.aiUnavailable);
    case "TimeoutError":
      return failure(504, t.aiTimeout, true);
    case "AbortError":
      return failure(408, t.aiCancelled);
    default:
      return retry ? failure(503, t.aiUnavailable) : null;
  }
}
