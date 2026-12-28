import { z } from "zod";
import {
  clearWebSearchCacheForTests,
  getWebSearchClientSettings,
  getWebSearchRuntimeConfig,
  runEnhancedWebSearch,
  saveWebSearchSettings,
  type WebSearchClientSettings,
} from "@/lib/ai/web-search";
import { ApiError } from "@/shared/api/route-handler";

export const webSearchTestSchema = z.object({
  provider: z
    .enum(["auto", "free", "tavily", "brave", "serper", "exa", "searxng"])
    .default("auto"),
  query: z.string().trim().min(1).max(200).default("TypeScript release notes"),
  locale: z.enum(["vi", "en"]).default("vi"),
});

export function readWebSearchSettings(): WebSearchClientSettings {
  return getWebSearchClientSettings();
}

export function updateWebSearchSettings(rawInput: unknown): WebSearchClientSettings {
  try {
    const updated = saveWebSearchSettings(rawInput);
    clearWebSearchCacheForTests();
    return updated;
  } catch (err) {
    if (err instanceof z.ZodError) throw err;
    throw new ApiError(
      400,
      err instanceof Error ? err.message : "Invalid web search settings"
    );
  }
}

export async function testWebSearchProvider(
  rawInput: unknown,
  signal?: AbortSignal
) {
  const parsed = webSearchTestSchema.parse(rawInput ?? {});
  const cfg = getWebSearchRuntimeConfig();
  const forceProvider = parsed.provider === "auto" ? undefined : parsed.provider;

  try {
    const res = await runEnhancedWebSearch(
      {
        queries: [parsed.query],
        depth: "fast",
        maxResults: 4,
        locale: parsed.locale,
        forceProvider,
        skipPageRead: true,
        signal,
      },
      cfg
    );
    return {
      ok: res.ok,
      provider: parsed.provider,
      durationMs: res.stats.durationMs,
      providersUsed: res.stats.providersUsed,
      failedProviders: res.stats.failedProviders,
      resultCount: res.results.length,
      sample: res.results.slice(0, 3).map((r) => ({
        title: r.title,
        domain: r.domain,
        url: r.url,
        category: r.category,
        qualityScore: r.qualityScore,
      })),
      error: res.error,
    };
  } catch (err) {
    return {
      ok: false,
      provider: parsed.provider,
      durationMs: 0,
      providersUsed: [],
      failedProviders: [err instanceof Error ? err.message : "Test failed"],
      resultCount: 0,
      sample: [],
      error: err instanceof Error ? err.message : "Web search test failed",
    };
  }
}
