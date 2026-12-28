import { searchResultCache } from "./cache";
import { getWebSearchRuntimeConfig } from "./config";
import { extractRelevantPassages, fetchAndExtractPage } from "./extractor";
import {
  looksLikeAcademicQuery,
  looksLikeBiomedicalQuery,
  searchArxiv,
  searchOpenAlex,
  searchPubMed,
  searchSemanticScholar,
} from "./providers-academic";
import {
  getConfiguredExternalProviders,
  runExternalSearchProvider,
} from "./providers-api";
import {
  searchBingRss,
  searchDuckDuckGo,
  searchGoogleNewsRss,
  searchWikipedia,
} from "./providers-free";
import { scoreAndRankCandidates } from "./quality";
import type {
  EnrichedWebSearchResult,
  ScoredWebCandidate,
  WebReadStatus,
  WebSearchCandidate,
  WebSearchDepth,
  WebSearchProviderId,
  WebSearchRequest,
  WebSearchResponse,
  WebSearchRuntimeConfig,
  WebSearchTimeRange,
  WebSearchTopic,
} from "./types";

const DEPTH_LIMITS: Record<
  WebSearchDepth,
  { defaultResults: number; autoReadPages: number; charsPerPage: number }
> = {
  fast: { defaultResults: 6, autoReadPages: 2, charsPerPage: 2_000 },
  balanced: { defaultResults: 8, autoReadPages: 4, charsPerPage: 3_000 },
  deep: { defaultResults: 10, autoReadPages: 6, charsPerPage: 3_800 },
};

function buildCacheKey(req: WebSearchRequest, cfg: WebSearchRuntimeConfig): string {
  return JSON.stringify({
    q: req.queries.map((q) => q.trim().toLowerCase()),
    topic: req.topic ?? "general",
    timeRange: req.timeRange ?? "any",
    depth: req.depth ?? cfg.defaultDepth,
    max: req.maxResults ?? 0,
    inc: req.includeDomains ?? [],
    exc: req.excludeDomains ?? [],
    pref: cfg.preferredDomains,
    blk: cfg.blockedDomains,
    locale: req.locale,
    force: req.forceProvider ?? "",
    skip: Boolean(req.skipPageRead),
  });
}

async function runQueryOnFreeEngines(args: {
  query: string;
  topic: WebSearchTopic;
  timeRange: WebSearchTimeRange;
  locale: "vi" | "en";
  enableAcademic: boolean;
  signal?: AbortSignal;
  providersUsed: Set<WebSearchProviderId>;
  failedProviders: Set<string>;
}): Promise<Array<WebSearchCandidate & { matchedQuery: string }>> {
  const { query, topic, timeRange, locale, enableAcademic, signal } = args;
  const tasks: Array<{ name: WebSearchProviderId; run: () => Promise<WebSearchCandidate[]> }> = [
    {
      name: "duckduckgo",
      run: () => searchDuckDuckGo(query, { limit: 10, locale, timeRange, signal }),
    },
    {
      name: "bing",
      run: () => searchBingRss(query, { limit: 10, locale, timeRange, signal }),
    },
  ];

  if (topic === "news" || timeRange === "day" || timeRange === "week") {
    tasks.push({
      name: "google_news",
      run: () => searchGoogleNewsRss(query, { limit: 8, locale, timeRange, signal }),
    });
  }

  if (topic !== "news") {
    tasks.push({
      name: "wikipedia",
      run: () => searchWikipedia(query, { limit: 4, locale, signal }),
    });
  }

  if (enableAcademic && (topic === "academic" || looksLikeAcademicQuery(query))) {
    tasks.push(
      { name: "arxiv", run: () => searchArxiv(query, 5, signal) },
      { name: "openalex", run: () => searchOpenAlex(query, 5, signal) },
      { name: "semantic_scholar", run: () => searchSemanticScholar(query, 4, signal) }
    );
    if (looksLikeBiomedicalQuery(query)) {
      tasks.push({ name: "pubmed", run: () => searchPubMed(query, 5, signal) });
    }
  }

  const settled = await Promise.all(
    tasks.map(async (t) => {
      try {
        const hits = await t.run();
        if (hits.length > 0) args.providersUsed.add(t.name);
        return hits.map((h) => ({ ...h, matchedQuery: query }));
      } catch (err) {
        args.failedProviders.add(
          `${t.name}: ${err instanceof Error ? err.message : "failed"}`
        );
        return [];
      }
    })
  );

  return settled.flat();
}

async function runQueryWithFailover(args: {
  query: string;
  cfg: WebSearchRuntimeConfig;
  topic: WebSearchTopic;
  timeRange: WebSearchTimeRange;
  depth: WebSearchDepth;
  locale: "vi" | "en";
  includeDomains?: string[];
  excludeDomains?: string[];
  forceProvider?: WebSearchRequest["forceProvider"];
  signal?: AbortSignal;
  providersUsed: Set<WebSearchProviderId>;
  failedProviders: Set<string>;
}): Promise<Array<WebSearchCandidate & { matchedQuery: string }>> {
  const {
    query, cfg, topic, timeRange, depth, locale,
    includeDomains, excludeDomains, forceProvider, signal,
  } = args;

  if (forceProvider === "free") {
    return runQueryOnFreeEngines({
      query,
      topic,
      timeRange,
      locale,
      enableAcademic: cfg.enableAcademicChannels,
      signal,
      providersUsed: args.providersUsed,
      failedProviders: args.failedProviders,
    });
  }

  const externalOrder = forceProvider
    ? [forceProvider]
    : getConfiguredExternalProviders(cfg);

  const collected: Array<WebSearchCandidate & { matchedQuery: string }> = [];
  let externalSucceeded = false;

  for (const provider of externalOrder) {
    try {
      const hits = await runExternalSearchProvider(provider, cfg, {
        query,
        limit: depth === "deep" ? 10 : 8,
        topic,
        timeRange,
        depth,
        locale,
        includeDomains,
        excludeDomains,
        signal,
      });
      if (hits.length > 0) {
        args.providersUsed.add(provider);
        collected.push(...hits.map((h) => ({ ...h, matchedQuery: query })));
        externalSucceeded = true;
        // For fast/balanced, stop after first healthy external API; for deep, allow 2nd engine consensus if configured.
        if (forceProvider || depth !== "deep" || collected.length >= 12) break;
      }
    } catch (err) {
      args.failedProviders.add(
        `${provider}: ${err instanceof Error ? err.message : "failed"}`
      );
      if (forceProvider) throw err;
    }
  }

  // Supplement with academic verticals if requested/detected even when an external API succeeded
  if (
    externalSucceeded &&
    !forceProvider &&
    cfg.enableAcademicChannels &&
    (topic === "academic" || looksLikeAcademicQuery(query))
  ) {
    const academicCalls: Array<[WebSearchProviderId, () => Promise<WebSearchCandidate[]>]> = [
      ["arxiv", () => searchArxiv(query, 4, signal)],
      ["openalex", () => searchOpenAlex(query, 4, signal)],
    ];
    if (looksLikeBiomedicalQuery(query)) {
      academicCalls.push(["pubmed", () => searchPubMed(query, 4, signal)]);
    }
    const academicBatches = await Promise.all(
      academicCalls.map(async ([name, fn]) => {
        try {
          const hits = await fn();
          if (hits.length > 0) args.providersUsed.add(name);
          return hits.map((h) => ({ ...h, matchedQuery: query }));
        } catch {
          return [];
        }
      })
    );
    collected.push(...academicBatches.flat());
  }

  // Automatic fallback to free multi-engine tier if no external provider returned hits
  if (!externalSucceeded && !forceProvider) {
    const freeHits = await runQueryOnFreeEngines({
      query,
      topic,
      timeRange,
      locale,
      enableAcademic: cfg.enableAcademicChannels,
      signal,
      providersUsed: args.providersUsed,
      failedProviders: args.failedProviders,
    });
    collected.push(...freeHits);
  }

  return collected;
}

async function autoReadTopCandidates(args: {
  ranked: ScoredWebCandidate[];
  queries: string[];
  autoReadCount: number;
  charsPerPage: number;
  locale: "vi" | "en";
  enablePlaywrightFallback: boolean;
  signal?: AbortSignal;
}): Promise<{ enriched: EnrichedWebSearchResult[]; pagesRead: number }> {
  const {
    ranked, queries, autoReadCount, charsPerPage, locale,
    enablePlaywrightFallback, signal,
  } = args;

  let pagesRead = 0;
  const readTargets = ranked.slice(0, autoReadCount);
  const restTargets = ranked.slice(autoReadCount);

  const readResults = await Promise.all(
    readTargets.map(async (cand, idx): Promise<EnrichedWebSearchResult> => {
      // If an API provider (Tavily / Exa / arXiv / OpenAlex) already gave substantial content, use it directly
      if (cand.rawContent && cand.rawContent.length >= 400) {
        pagesRead++;
        const excerpt = extractRelevantPassages(
          cand.rawContent,
          queries,
          charsPerPage
        );
        return {
          index: idx + 1,
          title: cand.title,
          url: cand.canonicalUrl,
          domain: cand.domain,
          snippet: cand.snippet || excerpt.slice(0, 320),
          content: excerpt,
          publishedDate: cand.publishedDate,
          author: cand.author,
          category: cand.category,
          readStatus: "full",
          qualityScore: cand.qualityScore,
          engines: cand.engines,
          citationCount: cand.citationCount,
        };
      }

      const extracted = await fetchAndExtractPage(cand.canonicalUrl, {
        locale,
        queries,
        maxChars: charsPerPage,
        enablePlaywrightFallback,
        timeoutMs: 9_000,
        signal,
      });

      const readOk = extracted.ok && extracted.excerpt.length >= 80;
      if (readOk) pagesRead++;
      const readStatus: WebReadStatus = readOk ? extracted.readStatus : "snippet";

      return {
        index: idx + 1,
        title:
          cand.title.length >= 8 ? cand.title : extracted.title || cand.domain,
        url: cand.canonicalUrl,
        domain: cand.domain,
        snippet: cand.snippet || extracted.excerpt.slice(0, 320),
        content: readOk ? extracted.excerpt : undefined,
        publishedDate: cand.publishedDate || extracted.publishedDate,
        author: cand.author || extracted.author,
        category: cand.category,
        readStatus,
        qualityScore: cand.qualityScore,
        engines: cand.engines,
        citationCount: cand.citationCount,
      };
    })
  );

  const snippetResults: EnrichedWebSearchResult[] = restTargets.map(
    (cand, offset) => ({
      index: readTargets.length + offset + 1,
      title: cand.title,
      url: cand.canonicalUrl,
      domain: cand.domain,
      snippet: cand.snippet,
      publishedDate: cand.publishedDate,
      author: cand.author,
      category: cand.category,
      readStatus: "snippet",
      qualityScore: cand.qualityScore,
      engines: cand.engines,
      citationCount: cand.citationCount,
    })
  );

  return {
    enriched: [...readResults, ...snippetResults],
    pagesRead,
  };
}

export async function runEnhancedWebSearch(
  request: WebSearchRequest,
  configOverride?: WebSearchRuntimeConfig
): Promise<WebSearchResponse> {
  const startedAt = Date.now();
  const cfg = configOverride ?? getWebSearchRuntimeConfig();
  const cleanQueries = Array.from(
    new Set(request.queries.map((q) => q.trim()).filter(Boolean))
  ).slice(0, 4);

  if (cleanQueries.length === 0) {
    return {
      ok: false,
      query: "",
      queries: [],
      results: [],
      stats: {
        queriesExecuted: [],
        totalCandidates: 0,
        filteredCount: 0,
        pagesRead: 0,
        providersUsed: [],
        failedProviders: [],
        durationMs: 0,
        fromCache: false,
        depth: request.depth ?? cfg.defaultDepth,
        topic: request.topic ?? "general",
      },
      summary: request.locale === "vi" ? "Truy vấn tìm kiếm rỗng" : "Empty search query",
      error: "Search query must not be empty",
    };
  }

  const depth = request.depth ?? cfg.defaultDepth;
  const topic = request.topic ?? "general";
  const timeRange = request.timeRange ?? "any";
  const limits = DEPTH_LIMITS[depth];
  const maxResults = Math.max(
    1,
    Math.min(12, Math.round(request.maxResults ?? limits.defaultResults))
  );

  const cacheKey = buildCacheKey(
    { ...request, queries: cleanQueries, depth, topic, timeRange, maxResults },
    cfg
  );
  if (!request.forceProvider) {
    const cached = searchResultCache.get(cacheKey);
    if (cached) {
      return {
        ...cached,
        stats: { ...cached.stats, fromCache: true, durationMs: Date.now() - startedAt },
      };
    }
  }

  const providersUsed = new Set<WebSearchProviderId>();
  const failedProviders = new Set<string>();

  const queryBatches = await Promise.all(
    cleanQueries.map((query) =>
      runQueryWithFailover({
        query,
        cfg,
        topic,
        timeRange,
        depth,
        locale: request.locale,
        includeDomains: request.includeDomains,
        excludeDomains: request.excludeDomains,
        forceProvider: request.forceProvider,
        signal: request.signal,
        providersUsed,
        failedProviders,
      })
    )
  );

  const rawCandidates = queryBatches.flat();
  const { ranked, filteredCount } = scoreAndRankCandidates(rawCandidates, {
    queries: cleanQueries,
    timeRange,
    preferredDomains: cfg.preferredDomains,
    blockedDomains: cfg.blockedDomains,
    includeDomains: request.includeDomains,
    excludeDomains: request.excludeDomains,
    maxResults,
  });

  const autoReadCount = request.skipPageRead
    ? 0
    : Math.min(ranked.length, limits.autoReadPages);

  const { enriched, pagesRead } = await autoReadTopCandidates({
    ranked,
    queries: cleanQueries,
    autoReadCount,
    charsPerPage: limits.charsPerPage,
    locale: request.locale,
    enablePlaywrightFallback: cfg.enablePlaywrightFallback,
    signal: request.signal,
  });

  const durationMs = Date.now() - startedAt;
  const summary =
    request.locale === "vi"
      ? `Tìm ${cleanQueries.length} truy vấn · Đọc sâu ${pagesRead}/${enriched.length} nguồn uy tín (${rawCandidates.length} ứng viên)`
      : `Searched ${cleanQueries.length} query(ies) · Read ${pagesRead}/${enriched.length} top sources (${rawCandidates.length} candidates)`;

  const response: WebSearchResponse = {
    ok: enriched.length > 0,
    query: cleanQueries[0],
    queries: cleanQueries,
    results: enriched,
    stats: {
      queriesExecuted: cleanQueries,
      totalCandidates: rawCandidates.length,
      filteredCount,
      pagesRead,
      providersUsed: Array.from(providersUsed),
      failedProviders: Array.from(failedProviders),
      durationMs,
      fromCache: false,
      depth,
      topic,
    },
    summary,
    ...(enriched.length === 0
      ? {
          error:
            request.locale === "vi"
              ? "Không tìm thấy nguồn web phù hợp. Hãy thử diễn đạt lại từ khóa hoặc mở rộng phạm vi tìm kiếm."
              : "No matching web sources found. Try broadening or rephrasing your query.",
        }
      : {}),
  };

  if (response.ok && !request.forceProvider) {
    searchResultCache.set(cacheKey, response);
  }

  return response;
}
