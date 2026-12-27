import type { LanguageModelV4 } from "@ai-sdk/provider";
import {
  getEndpointCompatHints,
  rememberEndpointCompatHints,
} from "./endpoint-compat-cache";

export const AUTO_PROTOCOL_CACHE_KEY = "openai-auto-protocol";

export function isChatCompletionsDisabledError(errorText: string): boolean {
  const lower = errorText.toLowerCase();
  return (
    lower.includes("chat_completions_disabled") ||
    lower.includes("chat completions is disabled") ||
    lower.includes("chat/completions is disabled") ||
    (lower.includes("/responses") &&
      (lower.includes("not supported") ||
        lower.includes("disabled") ||
        lower.includes("use ")))
  );
}

function extractErrorDetailForProtocolCheck(error: unknown): string {
  if (!error || typeof error !== "object") return "";
  const rec = error as {
    message?: unknown;
    responseBody?: unknown;
    lastError?: unknown;
  };
  const parts: string[] = [];
  if (typeof rec.message === "string") parts.push(rec.message);
  if (typeof rec.responseBody === "string") parts.push(rec.responseBody);
  if (rec.lastError && rec.lastError !== error) {
    parts.push(extractErrorDetailForProtocolCheck(rec.lastError));
  }
  return parts.join(" ");
}

export function hasCachedResponsesModeFallback(baseUrl: string): boolean {
  if (!baseUrl) return false;
  return Boolean(
    getEndpointCompatHints(baseUrl, AUTO_PROTOCOL_CACHE_KEY).requireResponsesMode
  );
}

/**
 * Wraps a `/chat/completions` LanguageModelV4 when `openaiApiMode === "auto"` on
 * a custom gateway so that if the gateway rejects `/chat/completions` with
 * `chat_completions_disabled`, PageWise transparently switches to `/responses`
 * and caches that protocol choice for future calls.
 */
export function wrapAutoResponsesFallbackModel(
  chatModel: LanguageModelV4,
  createResponsesModel: () => LanguageModelV4,
  baseUrl: string
): LanguageModelV4 {
  let cachedResponsesModel: LanguageModelV4 | null = null;
  const getResponsesModel = () => {
    cachedResponsesModel ??= createResponsesModel();
    return cachedResponsesModel;
  };

  return {
    specificationVersion: "v4",
    provider: chatModel.provider,
    modelId: chatModel.modelId,
    supportedUrls: chatModel.supportedUrls,
    async doGenerate(options) {
      if (hasCachedResponsesModeFallback(baseUrl)) {
        return getResponsesModel().doGenerate(options);
      }
      try {
        return await chatModel.doGenerate(options);
      } catch (err) {
        if (
          isChatCompletionsDisabledError(extractErrorDetailForProtocolCheck(err))
        ) {
          rememberEndpointCompatHints(baseUrl, AUTO_PROTOCOL_CACHE_KEY, {
            requireResponsesMode: true,
          });
          return getResponsesModel().doGenerate(options);
        }
        throw err;
      }
    },
    async doStream(options) {
      if (hasCachedResponsesModeFallback(baseUrl)) {
        return getResponsesModel().doStream(options);
      }
      try {
        return await chatModel.doStream(options);
      } catch (err) {
        if (
          isChatCompletionsDisabledError(extractErrorDetailForProtocolCheck(err))
        ) {
          rememberEndpointCompatHints(baseUrl, AUTO_PROTOCOL_CACHE_KEY, {
            requireResponsesMode: true,
          });
          return getResponsesModel().doStream(options);
        }
        throw err;
      }
    },
  };
}
