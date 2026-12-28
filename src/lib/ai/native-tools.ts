import { createGoogleGenerativeAI } from "@ai-sdk/google";
import { createOpenAI } from "@ai-sdk/openai";
import { createAnthropic } from "@ai-sdk/anthropic";
import {
  extractReasoningMiddleware,
  tool,
  wrapLanguageModel,
  type LanguageModel,
  type ToolSet,
} from "ai";
import { z } from "zod";
import { resolveSdkBaseUrl } from "./provider-endpoint-security";
import {
  normalizeProviderBaseUrl,
  type ResolvedProviderConfig,
} from "./provider-factory";
import { sanitizeCustomHeaders } from "./provider-options";
import {
  resolveModelCapabilities,
  type ModelCapabilities,
} from "./model-capabilities";
import {
  createSafeCodeExecutionTool,
  createSafeWebSearchTool,
} from "./fallback-tools";
import {
  classifyDomain,
  extractHostname,
  fetchAndExtractPage,
  getWebSearchRuntimeConfig,
  shouldUsePageWiseWebSearch,
  type WebSearchRuntimeConfig,
} from "./web-search";

export interface NativeToolFlags {
  webSearch?: boolean;
  urlContext?: boolean;
  codeExecution?: boolean;
  /**
   * Set false to avoid provider-defined tools while keeping safe PageWise
   * fallback tools; used when the model cannot mix native and custom tools.
   */
  allowProviderDefined?: boolean;
}

export interface AssembledNativeTools {
  tools: ToolSet;
  hasProviderDefinedTools: boolean;
  warnings: string[];
}

/**
 * Wraps OpenAI-compatible reasoning models (DeepSeek R1, QwQ, Qwen3, etc.)
 * with extractReasoningMiddleware so <think>...</think> blocks stream as
 * native reasoning-delta events instead of raw text.
 */
export function wrapModelForChat(
  model: LanguageModel,
  caps: ModelCapabilities
): LanguageModel {
  if (!caps.usesTagReasoningExtraction) return model;
  if (typeof model === "string") return model;
  try {
    return wrapLanguageModel({
      model: model as Parameters<typeof wrapLanguageModel>[0]["model"],
      middleware: extractReasoningMiddleware({
        tagName: "think",
        startWithReasoning: false,
      }),
    });
  } catch {
    return model;
  }
}

/**
 * Safe server-side URL fetch fallback tool for providers that don't expose
 * native URL Context / Web Fetch (e.g. OpenAI, OpenRouter, DeepSeek, Ollama).
 * Uses PageWise's SSRF-protected pinned-DNS fetcher + Mozilla Readability.
 */
function createSafeUrlFetchTool(locale: "vi" | "en", enablePlaywrightFallback: boolean) {
  return tool({
    description:
      locale === "vi"
        ? "Truy cập an toàn và đọc nội dung chính của một trang web công khai (HTML, PDF, bài báo hoặc trang SPA) kèm ngày xuất bản và trích lọc theo trọng tâm."
        : "Safely fetch and extract the main readable content of a public web page (HTML, PDF, article, or SPA) with publish date and optional focus-query filtering.",
    inputSchema: z.object({
      url: z
        .string()
        .url()
        .describe("The full http:// or https:// URL to fetch and read."),
      focusQuery: z
        .string()
        .max(240)
        .optional()
        .describe("Optional topic/question to prioritize the most relevant passages on long pages."),
    }),
    execute: async ({ url, focusQuery }) => {
      const extracted = await fetchAndExtractPage(url, {
        locale,
        queries: focusQuery ? [focusQuery] : undefined,
        maxChars: 11_000,
        enablePlaywrightFallback,
        timeoutMs: 15_000,
      });
      const domain = extractHostname(extracted.finalUrl || url);
      const { category } = classifyDomain(domain, extracted.finalUrl || url);
      if (!extracted.ok) {
        return {
          ok: false,
          url: extracted.finalUrl || url,
          domain,
          error: extracted.error || "Failed to fetch URL",
        };
      }
      return {
        ok: true,
        url: extracted.finalUrl,
        domain,
        title: extracted.title,
        publishedDate: extracted.publishedDate,
        author: extracted.author,
        category,
        readStatus: extracted.readStatus,
        snippet: extracted.excerpt.slice(0, 320),
        content: extracted.excerpt || "(Empty page content)",
      };
    },
  });
}

interface ProviderToolContext {
  tools: ToolSet;
  cfg: ResolvedProviderConfig;
  caps: ModelCapabilities;
  flags: NativeToolFlags;
  locale: "vi" | "en";
  allowProviderDefined: boolean;
  webSearchConfig: WebSearchRuntimeConfig;
  cleanBaseUrl: string | undefined;
  headersOption: Record<string, string> | undefined;
}

function addGoogleProviderTools(ctx: ProviderToolContext): boolean {
  const { tools, cfg, caps, flags, locale, allowProviderDefined } = ctx;
  const googleBaseUrl = ctx.cleanBaseUrl
    ? resolveSdkBaseUrl("google", ctx.cleanBaseUrl)
    : undefined;
  const google = createGoogleGenerativeAI({
    apiKey: cfg.apiKey || undefined,
    baseURL: googleBaseUrl || undefined,
    headers: ctx.headersOption,
  });
  let hasProviderDefined = false;

  if (flags.webSearch) {
    const usePageWise = shouldUsePageWiseWebSearch(
      ctx.webSearchConfig,
      caps.supportsNativeWebSearch,
      allowProviderDefined
    );
    if (!usePageWise) {
      tools.google_search = google.tools.googleSearch({});
      hasProviderDefined = true;
    } else {
      tools.web_search = createSafeWebSearchTool(locale);
    }
  }
  if (flags.urlContext) {
    if (caps.supportsNativeUrlContext && allowProviderDefined) {
      tools.url_context = google.tools.urlContext({});
      hasProviderDefined = true;
    } else {
      tools.fetch_web_url = createSafeUrlFetchTool(
        locale,
        ctx.webSearchConfig.enablePlaywrightFallback
      );
    }
  }
  if (flags.codeExecution) {
    if (caps.supportsNativeCodeExecution && allowProviderDefined) {
      tools.code_execution = google.tools.codeExecution({});
      hasProviderDefined = true;
    } else {
      tools.code_execution = createSafeCodeExecutionTool(locale);
    }
  }
  return hasProviderDefined;
}

function addOpenAiProviderTools(ctx: ProviderToolContext): boolean {
  const { tools, cfg, caps, flags, locale, allowProviderDefined } = ctx;
  const openai = createOpenAI({
    apiKey: cfg.apiKey || undefined,
    baseURL: ctx.cleanBaseUrl || undefined,
    headers: ctx.headersOption,
  });
  let hasProviderDefined = false;

  if (flags.webSearch) {
    const usePageWise = shouldUsePageWiseWebSearch(
      ctx.webSearchConfig,
      caps.supportsNativeWebSearch,
      allowProviderDefined
    );
    if (!usePageWise) {
      tools.web_search = openai.tools.webSearch({});
      hasProviderDefined = true;
    } else {
      tools.web_search = createSafeWebSearchTool(locale);
    }
  }
  if (flags.codeExecution) {
    if (caps.supportsNativeCodeExecution && allowProviderDefined) {
      tools.code_interpreter = openai.tools.codeInterpreter({});
      hasProviderDefined = true;
    } else {
      tools.code_execution = createSafeCodeExecutionTool(locale);
    }
  }
  if (flags.urlContext) {
    tools.fetch_web_url = createSafeUrlFetchTool(
      locale,
      ctx.webSearchConfig.enablePlaywrightFallback
    );
  }
  return hasProviderDefined;
}

function addAnthropicProviderTools(ctx: ProviderToolContext): boolean {
  const { tools, cfg, caps, flags, locale, allowProviderDefined } = ctx;
  const anthropicBaseUrl = ctx.cleanBaseUrl
    ? resolveSdkBaseUrl("anthropic", ctx.cleanBaseUrl)
    : undefined;
  const anthropic = createAnthropic({
    apiKey: cfg.apiKey || undefined,
    baseURL: anthropicBaseUrl || undefined,
    headers: ctx.headersOption,
  });
  let hasProviderDefined = false;

  if (flags.webSearch) {
    const usePageWise = shouldUsePageWiseWebSearch(
      ctx.webSearchConfig,
      caps.supportsNativeWebSearch,
      allowProviderDefined
    );
    if (!usePageWise) {
      tools.web_search = anthropic.tools.webSearch_20250305({});
      hasProviderDefined = true;
    } else {
      tools.web_search = createSafeWebSearchTool(locale);
    }
  }
  if (flags.urlContext) {
    if (caps.supportsNativeUrlContext && allowProviderDefined) {
      tools.web_fetch = anthropic.tools.webFetch_20250910({});
      hasProviderDefined = true;
    } else {
      tools.fetch_web_url = createSafeUrlFetchTool(
        locale,
        ctx.webSearchConfig.enablePlaywrightFallback
      );
    }
  }
  if (flags.codeExecution) {
    if (caps.supportsNativeCodeExecution && allowProviderDefined) {
      tools.code_execution = anthropic.tools.codeExecution_20250522({});
      hasProviderDefined = true;
    } else {
      tools.code_execution = createSafeCodeExecutionTool(locale);
    }
  }
  return hasProviderDefined;
}

function addFallbackProviderTools(
  tools: ToolSet,
  flags: NativeToolFlags,
  locale: "vi" | "en",
  webSearchConfig: WebSearchRuntimeConfig
): void {
  // OpenAI-compatible (OpenRouter, DeepSeek, Groq, xAI, Ollama, LM Studio, etc.)
  // Use PageWise enhanced Web Search, URL Fetch, and Code Execution.
  if (flags.webSearch) {
    tools.web_search = createSafeWebSearchTool(locale);
  }
  if (flags.urlContext) {
    tools.fetch_web_url = createSafeUrlFetchTool(
      locale,
      webSearchConfig.enablePlaywrightFallback
    );
  }
  if (flags.codeExecution) {
    tools.code_execution = createSafeCodeExecutionTool(locale);
  }
}

/**
 * Builds provider-native tools (Web Search, URL Context, Code Execution)
 * for Google Gemini, OpenAI Responses API, and Anthropic Claude, plus
 * safe server-side URL fetch fallback when requested on other providers.
 */
export function buildNativeProviderTools(
  cfg: ResolvedProviderConfig,
  flags: NativeToolFlags,
  locale: "vi" | "en"
): AssembledNativeTools {
  const caps = resolveModelCapabilities({
    providerType: cfg.providerType,
    model: cfg.model,
    baseUrl: cfg.baseUrl,
    options: cfg.options,
  });

  const tools: ToolSet = {};
  const warnings: string[] = [];
  const allowProviderDefined = flags.allowProviderDefined !== false;
  const cleanBaseUrl = normalizeProviderBaseUrl(cfg.baseUrl);
  const customHeaders = sanitizeCustomHeaders(cfg.options?.customHeaders);
  const headersOption =
    Object.keys(customHeaders).length > 0 ? customHeaders : undefined;

  const webSearchConfig = getWebSearchRuntimeConfig();
  const ctx: ProviderToolContext = {
    tools,
    cfg,
    caps,
    flags,
    locale,
    allowProviderDefined,
    webSearchConfig,
    cleanBaseUrl,
    headersOption,
  };

  let hasProviderDefinedTools = false;
  if (cfg.providerType === "google") {
    hasProviderDefinedTools = addGoogleProviderTools(ctx);
  } else if (cfg.providerType === "openai") {
    hasProviderDefinedTools = addOpenAiProviderTools(ctx);
  } else if (cfg.providerType === "anthropic") {
    hasProviderDefinedTools = addAnthropicProviderTools(ctx);
  } else {
    addFallbackProviderTools(tools, flags, locale, webSearchConfig);
  }

  return { tools, hasProviderDefinedTools, warnings };
}
