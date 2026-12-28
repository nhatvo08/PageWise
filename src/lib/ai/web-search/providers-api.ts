import { fetchExternalFollowingSafeRedirects } from "@/lib/security/safe-fetch";
import type {
  ExternalSearchApiProvider,
  WebSearchCandidate,
  WebSearchDepth,
  WebSearchRuntimeConfig,
  WebSearchTimeRange,
  WebSearchTopic,
} from "./types";

export interface ExternalProviderQueryOpts {
  query: string;
  limit: number;
  topic: WebSearchTopic;
  timeRange: WebSearchTimeRange;
  depth: WebSearchDepth;
  locale: "vi" | "en";
  includeDomains?: string[];
  excludeDomains?: string[];
  signal?: AbortSignal;
}

function mergeSignal(parent: AbortSignal | undefined, timeoutMs: number): AbortSignal {
  const timeout = AbortSignal.timeout(timeoutMs);
  return parent ? AbortSignal.any([parent, timeout]) : timeout;
}

function startDateFromTimeRange(timeRange: WebSearchTimeRange): string | undefined {
  const now = Date.now();
  const dayMs = 24 * 60 * 60 * 1000;
  if (timeRange === "day") return new Date(now - dayMs).toISOString();
  if (timeRange === "week") return new Date(now - 7 * dayMs).toISOString();
  if (timeRange === "month") return new Date(now - 31 * dayMs).toISOString();
  if (timeRange === "year") return new Date(now - 365 * dayMs).toISOString();
  return undefined;
}

export async function searchTavily(
  apiKey: string,
  opts: ExternalProviderQueryOpts
): Promise<WebSearchCandidate[]> {
  const payload: Record<string, unknown> = {
    query: opts.query,
    search_depth: opts.depth === "deep" ? "advanced" : "basic",
    topic: opts.topic === "news" ? "news" : "general",
    max_results: Math.min(12, Math.max(4, opts.limit)),
    include_raw_content: opts.depth !== "fast",
    include_answer: false,
  };
  if (opts.timeRange !== "any") {
    payload.time_range = opts.timeRange;
  }
  if (opts.includeDomains && opts.includeDomains.length > 0) {
    payload.include_domains = opts.includeDomains;
  }
  if (opts.excludeDomains && opts.excludeDomains.length > 0) {
    payload.exclude_domains = opts.excludeDomains;
  }

  const { response } = await fetchExternalFollowingSafeRedirects(
    "https://api.tavily.com/search",
    {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        Authorization: `Bearer ${apiKey}`,
        "User-Agent": "PageWise-Search/2.0",
      },
      body: JSON.stringify(payload),
      signal: mergeSignal(opts.signal, 12_000),
      maxResponseBytes: 4 * 1024 * 1024,
    }
  );
  if (!response.ok) {
    throw new Error(`Tavily HTTP ${response.status}`);
  }
  const data = (await response.json()) as {
    results?: Array<{
      title?: string;
      url?: string;
      content?: string;
      raw_content?: string;
      score?: number;
      published_date?: string;
    }>;
  };
  return (data.results ?? [])
    .filter((r) => typeof r.url === "string" && /^https?:\/\//i.test(r.url))
    .map((r) => ({
      title: String(r.title || r.url).trim().slice(0, 240),
      url: r.url!,
      snippet: String(r.content || "").trim().slice(0, 600),
      rawContent:
        typeof r.raw_content === "string" && r.raw_content.trim().length > 200
          ? r.raw_content.trim().slice(0, 12_000)
          : undefined,
      providerScore:
        typeof r.score === "number" ? Math.max(0, Math.min(1, r.score)) : undefined,
      publishedDate: r.published_date?.slice(0, 10) || undefined,
      engine: "tavily" as const,
    }));
}

export async function searchBrave(
  apiKey: string,
  opts: ExternalProviderQueryOpts
): Promise<WebSearchCandidate[]> {
  const params = new URLSearchParams({
    q: opts.query,
    count: String(Math.min(15, Math.max(5, opts.limit))),
    extra_snippets: "true",
    text_decorations: "false",
  });
  if (opts.locale === "vi") {
    params.set("search_lang", "vi");
    params.set("country", "VN");
  }
  const freshnessMap: Record<WebSearchTimeRange, string> = {
    any: "",
    day: "pd",
    week: "pw",
    month: "pm",
    year: "py",
  };
  if (freshnessMap[opts.timeRange]) {
    params.set("freshness", freshnessMap[opts.timeRange]);
  }

  const endpoint =
    opts.topic === "news"
      ? `https://api.search.brave.com/res/v1/news/search?${params.toString()}`
      : `https://api.search.brave.com/res/v1/web/search?${params.toString()}`;

  const { response } = await fetchExternalFollowingSafeRedirects(endpoint, {
    headers: {
      Accept: "application/json",
      "X-Subscription-Token": apiKey,
      "User-Agent": "PageWise-Search/2.0",
    },
    signal: mergeSignal(opts.signal, 10_000),
    maxResponseBytes: 3 * 1024 * 1024,
  });
  if (!response.ok) {
    throw new Error(`Brave Search HTTP ${response.status}`);
  }
  const data = (await response.json()) as {
    web?: {
      results?: Array<{
        title?: string;
        url?: string;
        description?: string;
        extra_snippets?: string[];
        page_age?: string;
      }>;
    };
    results?: Array<{
      title?: string;
      url?: string;
      description?: string;
      page_age?: string;
    }>;
  };

  const rows = data.web?.results ?? data.results ?? [];
  return rows
    .filter((r) => typeof r.url === "string" && /^https?:\/\//i.test(r.url))
    .map((r) => {
      const extras =
        "extra_snippets" in r && Array.isArray(r.extra_snippets)
          ? r.extra_snippets.join(" ")
          : "";
      const snippet = [r.description || "", extras].filter(Boolean).join(" ").trim();
      const publishedDate =
        typeof r.page_age === "string" && r.page_age.length >= 10
          ? r.page_age.slice(0, 10)
          : undefined;
      return {
        title: String(r.title || r.url).trim().slice(0, 240),
        url: r.url!,
        snippet: snippet.slice(0, 600),
        publishedDate,
        engine: "brave" as const,
      };
    });
}

export async function searchSerper(
  apiKey: string,
  opts: ExternalProviderQueryOpts
): Promise<WebSearchCandidate[]> {
  const endpoint =
    opts.topic === "news"
      ? "https://google.serper.dev/news"
      : "https://google.serper.dev/search";

  const payload: Record<string, unknown> = {
    q: opts.query,
    num: Math.min(12, Math.max(5, opts.limit)),
    gl: opts.locale === "vi" ? "vn" : "us",
    hl: opts.locale === "vi" ? "vi" : "en",
  };
  const tbsMap: Record<WebSearchTimeRange, string> = {
    any: "",
    day: "qdr:d",
    week: "qdr:w",
    month: "qdr:m",
    year: "qdr:y",
  };
  if (tbsMap[opts.timeRange]) payload.tbs = tbsMap[opts.timeRange];

  const { response } = await fetchExternalFollowingSafeRedirects(endpoint, {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
      "X-API-KEY": apiKey,
      "User-Agent": "PageWise-Search/2.0",
    },
    body: JSON.stringify(payload),
    signal: mergeSignal(opts.signal, 10_000),
    maxResponseBytes: 3 * 1024 * 1024,
  });
  if (!response.ok) {
    throw new Error(`Serper HTTP ${response.status}`);
  }
  const data = (await response.json()) as {
    organic?: Array<{
      title?: string;
      link?: string;
      snippet?: string;
      date?: string;
    }>;
    news?: Array<{
      title?: string;
      link?: string;
      snippet?: string;
      date?: string;
    }>;
  };
  const items = data.organic ?? data.news ?? [];
  return items
    .filter((r) => typeof r.link === "string" && /^https?:\/\//i.test(r.link))
    .map((r) => {
      const ts = r.date ? Date.parse(r.date) : NaN;
      return {
        title: String(r.title || r.link).trim().slice(0, 240),
        url: r.link!,
        snippet: String(r.snippet || "").trim().slice(0, 600),
        publishedDate: Number.isFinite(ts)
          ? new Date(ts).toISOString().slice(0, 10)
          : undefined,
        engine: "serper" as const,
      };
    });
}

export async function searchExa(
  apiKey: string,
  opts: ExternalProviderQueryOpts
): Promise<WebSearchCandidate[]> {
  const payload: Record<string, unknown> = {
    query: opts.query,
    numResults: Math.min(10, Math.max(4, opts.limit)),
    type: "auto",
    contents: {
      text: { maxCharacters: opts.depth === "fast" ? 1200 : 4000 },
      highlights: { numSentences: 3 },
    },
  };
  const startDate = startDateFromTimeRange(opts.timeRange);
  if (startDate) payload.startPublishedDate = startDate;
  if (opts.topic === "academic") payload.category = "research paper";
  else if (opts.topic === "news") payload.category = "news";
  if (opts.includeDomains && opts.includeDomains.length > 0) {
    payload.includeDomains = opts.includeDomains;
  }
  if (opts.excludeDomains && opts.excludeDomains.length > 0) {
    payload.excludeDomains = opts.excludeDomains;
  }

  const { response } = await fetchExternalFollowingSafeRedirects(
    "https://api.exa.ai/search",
    {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        "x-api-key": apiKey,
        "User-Agent": "PageWise-Search/2.0",
      },
      body: JSON.stringify(payload),
      signal: mergeSignal(opts.signal, 12_000),
      maxResponseBytes: 4 * 1024 * 1024,
    }
  );
  if (!response.ok) {
    throw new Error(`Exa HTTP ${response.status}`);
  }
  const data = (await response.json()) as {
    results?: Array<{
      title?: string;
      url?: string;
      text?: string;
      highlights?: string[];
      publishedDate?: string;
      author?: string;
      score?: number;
    }>;
  };
  return (data.results ?? [])
    .filter((r) => typeof r.url === "string" && /^https?:\/\//i.test(r.url))
    .map((r) => {
      const highlightText = Array.isArray(r.highlights) ? r.highlights.join(" ") : "";
      const snippet = (highlightText || r.text || "").trim().slice(0, 600);
      return {
        title: String(r.title || r.url).trim().slice(0, 240),
        url: r.url!,
        snippet,
        rawContent:
          typeof r.text === "string" && r.text.trim().length > 200
            ? r.text.trim().slice(0, 12_000)
            : undefined,
        publishedDate: r.publishedDate?.slice(0, 10) || undefined,
        author: r.author || undefined,
        providerScore:
          typeof r.score === "number" ? Math.max(0, Math.min(1, r.score)) : undefined,
        engine: "exa" as const,
      };
    });
}

export async function searchSearxng(
  instanceUrl: string,
  opts: ExternalProviderQueryOpts
): Promise<WebSearchCandidate[]> {
  const base = instanceUrl.trim().replace(/\/+$/, "");
  const params = new URLSearchParams({
    format: "json",
    q: opts.query,
    language: opts.locale === "vi" ? "vi-VN" : "en-US",
  });
  if (opts.timeRange !== "any") params.set("time_range", opts.timeRange);
  if (opts.topic === "news") params.set("categories", "news");
  else if (opts.topic === "academic") params.set("categories", "science");
  else if (opts.topic === "docs") params.set("categories", "it");

  const endpoint = `${base}/search?${params.toString()}`;
  const { response } = await fetchExternalFollowingSafeRedirects(endpoint, {
    loopback: true,
    headers: {
      Accept: "application/json",
      "User-Agent": "PageWise-Search/2.0",
    },
    signal: mergeSignal(opts.signal, 10_000),
    maxResponseBytes: 3 * 1024 * 1024,
  });
  if (!response.ok) {
    throw new Error(`SearXNG HTTP ${response.status}`);
  }
  const data = (await response.json()) as {
    results?: Array<{
      title?: string;
      url?: string;
      content?: string;
      publishedDate?: string;
      score?: number;
    }>;
  };
  return (data.results ?? [])
    .filter((r) => typeof r.url === "string" && /^https?:\/\//i.test(r.url))
    .slice(0, opts.limit)
    .map((r) => ({
      title: String(r.title || r.url).trim().slice(0, 240),
      url: r.url!,
      snippet: String(r.content || "").trim().slice(0, 600),
      publishedDate: r.publishedDate?.slice(0, 10) || undefined,
      providerScore:
        typeof r.score === "number" ? Math.max(0, Math.min(1, r.score / 5)) : undefined,
      engine: "searxng" as const,
    }));
}

export function getConfiguredExternalProviders(
  cfg: WebSearchRuntimeConfig
): ExternalSearchApiProvider[] {
  return cfg.providerOrder.filter((provider) => {
    switch (provider) {
      case "tavily": return Boolean(cfg.secrets.tavilyApiKey);
      case "brave": return Boolean(cfg.secrets.braveApiKey);
      case "serper": return Boolean(cfg.secrets.serperApiKey);
      case "exa": return Boolean(cfg.secrets.exaApiKey);
      case "searxng": return Boolean(cfg.searxngUrl);
      default: return false;
    }
  });
}

export async function runExternalSearchProvider(
  provider: ExternalSearchApiProvider,
  cfg: WebSearchRuntimeConfig,
  opts: ExternalProviderQueryOpts
): Promise<WebSearchCandidate[]> {
  switch (provider) {
    case "tavily":
      if (!cfg.secrets.tavilyApiKey) throw new Error("Tavily API key not configured");
      return searchTavily(cfg.secrets.tavilyApiKey, opts);
    case "brave":
      if (!cfg.secrets.braveApiKey) throw new Error("Brave Search API key not configured");
      return searchBrave(cfg.secrets.braveApiKey, opts);
    case "serper":
      if (!cfg.secrets.serperApiKey) throw new Error("Serper API key not configured");
      return searchSerper(cfg.secrets.serperApiKey, opts);
    case "exa":
      if (!cfg.secrets.exaApiKey) throw new Error("Exa API key not configured");
      return searchExa(cfg.secrets.exaApiKey, opts);
    case "searxng":
      if (!cfg.searxngUrl) throw new Error("SearXNG URL not configured");
      return searchSearxng(cfg.searxngUrl, opts);
  }
}
