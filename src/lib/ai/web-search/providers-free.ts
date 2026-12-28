import { parseHTML } from "linkedom";
import { XMLParser } from "fast-xml-parser";
import { fetchExternalFollowingSafeRedirects } from "@/lib/security/safe-fetch";
import type { WebSearchCandidate, WebSearchTimeRange } from "./types";

const xmlParser = new XMLParser({
  processEntities: false,
  parseTagValue: false,
  ignoreAttributes: false,
});

const BROWSER_UA =
  "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36";

function mergeSignal(parent: AbortSignal | undefined, timeoutMs: number): AbortSignal {
  const timeout = AbortSignal.timeout(timeoutMs);
  return parent ? AbortSignal.any([parent, timeout]) : timeout;
}

function stripHtmlTags(raw: string): string {
  return raw
    .replace(/&lt;/g, "<")
    .replace(/&gt;/g, ">")
    .replace(/&quot;/g, '"')
    .replace(/&#39;/g, "'")
    .replace(/&amp;/g, "&")
    .replace(/<[^>]+>/g, " ")
    .replace(/\s+/g, " ")
    .trim();
}

export function decodeDuckDuckGoHref(rawHref: string): string | null {
  const trimmed = rawHref.trim();
  if (!trimmed) return null;
  try {
    const normalized = trimmed.startsWith("//")
      ? `https:${trimmed}`
      : trimmed.startsWith("/")
        ? `https://duckduckgo.com${trimmed}`
        : trimmed;
    const parsed = new URL(normalized);
    if (
      parsed.hostname.endsWith("duckduckgo.com") &&
      parsed.pathname.startsWith("/l/")
    ) {
      const target = parsed.searchParams.get("uddg");
      if (target && /^https?:\/\//i.test(target)) return target;
      return null;
    }
    if (
      parsed.hostname.endsWith("duckduckgo.com") &&
      parsed.pathname.startsWith("/y.js")
    ) {
      // Ad click redirect
      return null;
    }
    if (parsed.protocol === "http:" || parsed.protocol === "https:") {
      return parsed.toString();
    }
  } catch {
    return null;
  }
  return null;
}

export function parseDuckDuckGoHtmlResults(
  html: string,
  limit = 10
): WebSearchCandidate[] {
  const { document } = parseHTML(html);
  const results: WebSearchCandidate[] = [];
  const seenUrls = new Set<string>();

  const nodes = document.querySelectorAll(".result");
  for (const node of nodes) {
    if (results.length >= limit) break;
    const cls = node.getAttribute("class") || "";
    if (cls.includes("result--ad") || cls.includes("result--more")) continue;

    const link =
      node.querySelector("a.result__a") ??
      node.querySelector(".result__title a");
    if (!link) continue;

    const rawHref = link.getAttribute("href") || "";
    const url = decodeDuckDuckGoHref(rawHref);
    if (!url || seenUrls.has(url)) continue;

    const title = (link.textContent || "").replace(/\s+/g, " ").trim();
    const snippetEl = node.querySelector(".result__snippet");
    const snippet = (snippetEl?.textContent || "").replace(/\s+/g, " ").trim();
    if (!title) continue;

    seenUrls.add(url);
    results.push({
      title: title.slice(0, 240),
      url,
      snippet: snippet.slice(0, 500),
      engine: "duckduckgo",
    });
  }

  return results;
}

function toDdgTimeFilter(timeRange: WebSearchTimeRange): string {
  switch (timeRange) {
    case "day": return "d";
    case "week": return "w";
    case "month": return "m";
    case "year": return "y";
    default: return "";
  }
}

export async function searchDuckDuckGo(
  query: string,
  opts: {
    limit: number;
    locale: "vi" | "en";
    timeRange: WebSearchTimeRange;
    signal?: AbortSignal;
  }
): Promise<WebSearchCandidate[]> {
  const params = new URLSearchParams({ q: query });
  const df = toDdgTimeFilter(opts.timeRange);
  if (df) params.set("df", df);
  if (opts.locale === "vi") params.set("kl", "vn-vi");

  const ddgUrl = `https://html.duckduckgo.com/html/?${params.toString()}`;
  const { response } = await fetchExternalFollowingSafeRedirects(ddgUrl, {
    headers: {
      "User-Agent": BROWSER_UA,
      Accept: "text/html,application/xhtml+xml;q=0.9,*/*;q=0.8",
      "Accept-Language":
        opts.locale === "vi" ? "vi-VN,vi;q=0.9,en;q=0.8" : "en-US,en;q=0.9",
    },
    signal: mergeSignal(opts.signal, 9_500),
    maxResponseBytes: 2 * 1024 * 1024,
  });
  if (!response.ok) return [];
  const html = await response.text();
  return parseDuckDuckGoHtmlResults(html, opts.limit);
}

export function parseRssItems(
  xml: string,
  engine: "bing" | "google_news",
  limit: number
): WebSearchCandidate[] {
  let parsed: Record<string, unknown>;
  try {
    parsed = xmlParser.parse(xml) as Record<string, unknown>;
  } catch {
    return [];
  }
  const rss = parsed.rss as { channel?: { item?: unknown } } | undefined;
  const rawItems = rss?.channel?.item;
  const items = Array.isArray(rawItems) ? rawItems : rawItems ? [rawItems] : [];

  const results: WebSearchCandidate[] = [];
  const seen = new Set<string>();
  for (const raw of items) {
    if (results.length >= limit) break;
    if (!raw || typeof raw !== "object") continue;
    const item = raw as Record<string, unknown>;
    const title = stripHtmlTags(String(item.title || "")).slice(0, 240);
    const link = String(item.link || "").trim();
    if (!title || !/^https?:\/\//i.test(link) || seen.has(link)) continue;
    const description = stripHtmlTags(String(item.description || "")).slice(0, 500);
    const pubRaw = String(item.pubDate || "").trim();
    const pubTs = pubRaw ? Date.parse(pubRaw) : NaN;
    const publishedDate = Number.isFinite(pubTs)
      ? new Date(pubTs).toISOString().slice(0, 10)
      : undefined;

    seen.add(link);
    results.push({
      title,
      url: link,
      snippet: description,
      engine,
      publishedDate,
    });
  }
  return results;
}

export async function searchBingRss(
  query: string,
  opts: {
    limit: number;
    locale: "vi" | "en";
    timeRange: WebSearchTimeRange;
    signal?: AbortSignal;
  }
): Promise<WebSearchCandidate[]> {
  const params = new URLSearchParams({
    format: "rss",
    q: query,
    count: String(Math.min(15, Math.max(5, opts.limit))),
  });
  if (opts.locale === "vi") {
    params.set("mkt", "vi-VN");
    params.set("setlang", "vi");
  } else {
    params.set("mkt", "en-US");
  }
  if (opts.timeRange === "day") params.set("filters", 'ex1:"ez1"');
  else if (opts.timeRange === "week") params.set("filters", 'ex1:"ez2"');
  else if (opts.timeRange === "month") params.set("filters", 'ex1:"ez3"');

  const url = `https://www.bing.com/search?${params.toString()}`;
  const { response } = await fetchExternalFollowingSafeRedirects(url, {
    headers: {
      "User-Agent": BROWSER_UA,
      Accept: "application/rss+xml, application/xml, text/xml;q=0.9, */*;q=0.8",
      "Accept-Language":
        opts.locale === "vi" ? "vi-VN,vi;q=0.9,en;q=0.8" : "en-US,en;q=0.9",
    },
    signal: mergeSignal(opts.signal, 9_000),
    maxResponseBytes: 2 * 1024 * 1024,
  });
  if (!response.ok) return [];
  const xml = await response.text();
  return parseRssItems(xml, "bing", opts.limit);
}

export async function searchGoogleNewsRss(
  query: string,
  opts: {
    limit: number;
    locale: "vi" | "en";
    timeRange: WebSearchTimeRange;
    signal?: AbortSignal;
  }
): Promise<WebSearchCandidate[]> {
  const whenSuffix =
    opts.timeRange === "day"
      ? " when:1d"
      : opts.timeRange === "week"
        ? " when:7d"
        : opts.timeRange === "month"
          ? " when:30d"
          : opts.timeRange === "year"
            ? " when:1y"
            : "";
  const fullQuery = `${query}${whenSuffix}`.trim();
  const isVi = opts.locale === "vi";
  const url = `https://news.google.com/rss/search?q=${encodeURIComponent(fullQuery)}&hl=${isVi ? "vi" : "en-US"}&gl=${isVi ? "VN" : "US"}&ceid=${isVi ? "VN:vi" : "US:en"}`;

  const { response } = await fetchExternalFollowingSafeRedirects(url, {
    headers: {
      "User-Agent": "PageWise-Search/2.0 (+https://pagewise.local)",
      Accept: "application/rss+xml, application/xml, text/xml",
    },
    signal: mergeSignal(opts.signal, 8_000),
    maxResponseBytes: 2 * 1024 * 1024,
  });
  if (!response.ok) return [];
  const xml = await response.text();
  return parseRssItems(xml, "google_news", opts.limit);
}

export async function searchWikipedia(
  query: string,
  opts: {
    limit: number;
    locale: "vi" | "en";
    signal?: AbortSignal;
  }
): Promise<WebSearchCandidate[]> {
  const wikiHost = opts.locale === "vi" ? "vi.wikipedia.org" : "en.wikipedia.org";
  const apiUrl = `https://${wikiHost}/w/api.php?action=query&list=search&srsearch=${encodeURIComponent(query)}&srlimit=${Math.min(6, opts.limit)}&utf8=1&format=json`;
  const { response } = await fetchExternalFollowingSafeRedirects(apiUrl, {
    headers: {
      "User-Agent": "PageWise-Search/2.0 (+https://pagewise.local)",
      Accept: "application/json",
    },
    signal: mergeSignal(opts.signal, 7_500),
    maxResponseBytes: 1024 * 1024,
  });
  if (!response.ok) return [];
  const json = (await response.json()) as {
    query?: { search?: Array<{ title?: string; snippet?: string; timestamp?: string }> };
  };
  const items = json.query?.search ?? [];
  return items
    .filter((item) => typeof item.title === "string" && item.title.trim())
    .slice(0, opts.limit)
    .map((item) => {
      const title = item.title!.trim();
      const snippet = stripHtmlTags(String(item.snippet || "")).slice(0, 450);
      const publishedDate =
        typeof item.timestamp === "string" && item.timestamp.length >= 10
          ? item.timestamp.slice(0, 10)
          : undefined;
      return {
        title,
        url: `https://${wikiHost}/wiki/${encodeURIComponent(title.replace(/\s+/g, "_"))}`,
        snippet,
        engine: "wikipedia" as const,
        publishedDate,
      };
    });
}
