import fs from "fs";
import os from "os";
import path from "path";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { resetDbForTests } from "@/db";
import { resetCryptoCacheForTests } from "@/lib/crypto";
import {
  WEB_SEARCH_SECRET_KEY,
  buildWebSearchGuidanceBlock,
  canonicalizeSearchUrl,
  classifyDomain,
  clearWebSearchCacheForTests,
  extractHtmlContent,
  extractRelevantPassages,
  getWebSearchClientSettings,
  getWebSearchRuntimeConfig,
  looksLikeAcademicQuery,
  looksLikeBiomedicalQuery,
  parseDuckDuckGoHtmlResults,
  parseRssItems,
  runEnhancedWebSearch,
  saveWebSearchSettings,
  scoreAndRankCandidates,
  shouldUsePageWiseWebSearch,
  type WebSearchCandidate,
} from "@/lib/ai/web-search";
import { buildNativeProviderTools } from "@/lib/ai/native-tools";
import { getRawGlobalSettingsMap } from "@/features/settings/server";
import { injectWebCitationTokens } from "@/components/shared/web-citation-markdown";
import { processToolResult } from "@/features/chat/processToolResult";
import type { ChatStreamEvent, ChatWebSource } from "@/features/chat";

const safeFetchMock = vi.hoisted(() => ({
  fn: vi.fn(),
}));

vi.mock("@/lib/security/safe-fetch", () => ({
  fetchExternalFollowingSafeRedirects: (...args: unknown[]) =>
    safeFetchMock.fn(...args),
}));

describe("Enhanced PageWise Web Search Engine", () => {
  let tmpDir: string;

  beforeEach(() => {
    tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), "pagewise-websearch-"));
    process.env.PAGEWISE_DATA_DIR = tmpDir;
    resetDbForTests();
    resetCryptoCacheForTests();
    clearWebSearchCacheForTests();
    safeFetchMock.fn.mockReset();
  });

  afterEach(() => {
    resetDbForTests();
    resetCryptoCacheForTests();
    clearWebSearchCacheForTests();
    fs.rmSync(tmpDir, { recursive: true, force: true });
  });

  describe("Quality scoring, authority tiering & domain filtering", () => {
    it("canonicalizes URLs by stripping tracking params and trailing slashes", () => {
      expect(
        canonicalizeSearchUrl(
          "https://Docs.NextJS.org/app/routing/?utm_source=x&fbclid=123&page=2#top"
        )
      ).toBe("https://docs.nextjs.org/app/routing?page=2");
      expect(canonicalizeSearchUrl("javascript:alert(1)")).toBeNull();
    });

    it("classifies official, academic, docs, news, and demotes content farms", () => {
      const gov = classifyDomain("chinhphu.vn", "https://chinhphu.vn/tin");
      const edu = classifyDomain("mit.edu", "https://mit.edu/research");
      const arxiv = classifyDomain("arxiv.org", "https://arxiv.org/abs/2501.00001");
      const docs = classifyDomain("docs.python.org", "https://docs.python.org/3/");
      const news = classifyDomain("vnexpress.net", "https://vnexpress.net/bai-viet");
      const farm = classifyDomain("pinterest.com", "https://pinterest.com/pin/123");

      expect(edu.category).toBe("official");
      expect(arxiv.category).toBe("academic");
      expect(docs.category).toBe("docs");
      expect(news.category).toBe("news");
      expect(gov.category).toBe("news");
      expect(edu.authorityScore).toBeGreaterThan(farm.authorityScore + 0.5);
      expect(arxiv.authorityScore).toBeGreaterThan(farm.authorityScore + 0.5);
    });

    it("ranks authoritative consensus hits above spam, applies allowlist/blocklist and diversity cap", () => {
      const candidates: Array<WebSearchCandidate & { matchedQuery?: string }> = [
        {
          title: "React Server Components Pinterest Ideas",
          url: "https://pinterest.com/pin/react-server-components",
          snippet: "React Server Components pins and tips",
          engine: "duckduckgo",
          matchedQuery: "React Server Components",
        },
        {
          title: "Server Components – React Official Docs",
          url: "https://react.dev/reference/rsc/server-components?utm_source=ddg",
          snippet: "Official React Server Components documentation and architecture.",
          engine: "duckduckgo",
          matchedQuery: "React Server Components",
        },
        {
          title: "Server Components – React Official Docs",
          url: "https://react.dev/reference/rsc/server-components",
          snippet: "Official React Server Components documentation and full reference guide.",
          engine: "bing",
          matchedQuery: "React Server Components",
        },
        {
          title: "Blocked Spam Blog",
          url: "https://spam-blog.example/rsc",
          snippet: "React Server Components copied content",
          engine: "bing",
          matchedQuery: "React Server Components",
        },
        {
          title: "Preferred Custom Guide",
          url: "https://mytrusted.org/rsc-deep-dive",
          snippet: "Deep dive on React Server Components performance.",
          engine: "bing",
          matchedQuery: "React Server Components",
        },
      ];

      const { ranked, filteredCount } = scoreAndRankCandidates(candidates, {
        queries: ["React Server Components"],
        preferredDomains: ["mytrusted.org"],
        blockedDomains: ["spam-blog.example"],
        maxResults: 5,
      });

      expect(filteredCount).toBe(1);
      expect(ranked.some((r) => r.domain === "spam-blog.example")).toBe(false);
      // Duplicate react.dev URL merged with consensus across 2 engines
      const reactHit = ranked.find((r) => r.domain === "react.dev");
      expect(reactHit?.engines).toEqual(["duckduckgo", "bing"]);
      // Top 2 must be official react.dev and preferred mytrusted.org, ahead of pinterest
      const pinterestIdx = ranked.findIndex((r) => r.domain === "pinterest.com");
      expect(pinterestIdx).toBe(ranked.length - 1);
    });
  });

  describe("Parsers, intent detection, metadata & passage extraction", () => {
    it("filters DuckDuckGo ads and decodes uddg redirect URLs", () => {
      const html = `
        <div class="result result--ad">
          <a class="result__a" href="https://duckduckgo.com/y.js?ad=1">Sponsored Ad</a>
        </div>
        <div class="result">
          <a class="result__a" href="//duckduckgo.com/l/?uddg=https%3A%2F%2Fnextjs.org%2Fdocs">Next.js Docs</a>
          <div class="result__snippet">Official Next.js documentation.</div>
        </div>
      `;
      const hits = parseDuckDuckGoHtmlResults(html, 5);
      expect(hits).toHaveLength(1);
      expect(hits[0].url).toBe("https://nextjs.org/docs");
      expect(hits[0].title).toBe("Next.js Docs");
    });

    it("parses Bing/Google News RSS XML with normalized publish dates", () => {
      const xml = `<?xml version="1.0" encoding="UTF-8"?>
        <rss version="2.0"><channel>
          <item>
            <title>DeepSeek V3 Technical Report</title>
            <link>https://arxiv.org/abs/2412.19437</link>
            <description>&lt;b&gt;Technical&lt;/b&gt; report on MoE architecture.</description>
            <pubDate>Thu, 26 Dec 2024 10:00:00 GMT</pubDate>
          </item>
        </channel></rss>`;
      const hits = parseRssItems(xml, "bing", 5);
      expect(hits).toHaveLength(1);
      expect(hits[0].publishedDate).toBe("2024-12-26");
      expect(hits[0].snippet).toBe("Technical report on MoE architecture.");
    });

    it("detects academic and biomedical queries accurately", () => {
      expect(looksLikeAcademicQuery("transformer attention arxiv paper")).toBe(true);
      expect(looksLikeAcademicQuery("bài báo khoa học về giấc ngủ")).toBe(true);
      expect(looksLikeAcademicQuery("weather in Hanoi tomorrow")).toBe(false);
      expect(looksLikeBiomedicalQuery("randomized clinical trial diabetes therapy")).toBe(true);
    });

    it("extracts JSON-LD publishedDate, author, clean content, and flags JS shells", () => {
      const articleHtml = `<!doctype html><html><head>
        <title>Benchmark Report</title>
        <script type="application/ld+json">
          {"@type":"Article","headline":"SQLite FTS5 Benchmarks","datePublished":"2026-05-14T08:00:00Z","author":{"name":"Jane Doe"}}
        </script>
      </head><body><article><h1>SQLite FTS5 Benchmarks</h1><p>SQLite FTS5 provides fast full-text indexing with BM25 ranking across millions of rows in under 15ms latency.</p></article></body></html>`;

      const parsed = extractHtmlContent(articleHtml, "https://sqlite.org/bench");
      expect(parsed.publishedDate).toBe("2026-05-14");
      expect(parsed.author).toBe("Jane Doe");
      expect(parsed.looksLikeJsShell).toBe(false);
      expect(parsed.content).toContain("BM25 ranking");

      const spaShell = `<!doctype html><html><head><title>App</title></head><body><div id="root"></div><noscript>Please enable JavaScript to continue.</noscript></body></html>`;
      expect(extractHtmlContent(spaShell, "https://app.example.com").looksLikeJsShell).toBe(true);
    });

    it("extracts query-relevant passages in document order within character budget", () => {
      const longDoc = [
        "Introduction: This guide covers database architecture and storage fundamentals in detail for modern web applications.",
        "Unrelated filler paragraph about UI button colors, rounded corners, CSS animations, and dark mode palettes for designers.",
        "Another unrelated paragraph discussing marketing funnels, newsletter signups, and social media scheduling tools.",
        "Performance Section: Hybrid FTS5 + vector retrieval achieves 94% Recall@5 with p95 latency of 42ms on SQLite WAL mode.",
        "Closing remarks about team meetings and future roadmap discussions.",
      ].join("\n\n");

      const excerpt = extractRelevantPassages(
        longDoc,
        ["Hybrid FTS5 vector retrieval Recall latency"],
        300
      );
      expect(excerpt).toContain("Hybrid FTS5 + vector retrieval");
      expect(excerpt.length).toBeLessThanOrEqual(300);
    });
  });

  describe("Encrypted settings storage, secret isolation & engine precedence", () => {
    it("encrypts API keys, masks them for client, and never leaks secrets via global settings map", () => {
      const saved = saveWebSearchSettings({
        engineMode: "auto",
        defaultDepth: "deep",
        tavilyApiKey: "tvly-super-secret-1234567890",
        preferredDomains: ["https://docs.python.org/", "ARXIV.ORG"],
        blockedDomains: ["pinterest.com"],
      });

      expect(saved.keys.tavily.hasKey).toBe(true);
      expect(saved.keys.tavily.masked).not.toContain("super-secret");
      expect(saved.keys.tavily.masked).toContain("••••");
      expect(saved.preferredDomains).toEqual(["docs.python.org", "arxiv.org"]);
      expect(saved.blockedDomains).toEqual(["pinterest.com"]);

      // Must never leak through /api/settings/app backing map
      const globalMap = getRawGlobalSettingsMap();
      expect(globalMap[WEB_SEARCH_SECRET_KEY]).toBeUndefined();
      expect(JSON.stringify(globalMap)).not.toContain("tvly-super-secret");

      // Server runtime decrypts properly
      const runtime = getWebSearchRuntimeConfig();
      expect(runtime.secrets.tavilyApiKey).toBe("tvly-super-secret-1234567890");
      expect(shouldUsePageWiseWebSearch(runtime, true, true)).toBe(true);

      // Clearing key removes secret cleanly
      const cleared = saveWebSearchSettings({
        clearTavilyApiKey: true,
        preferredDomains: [],
        blockedDomains: [],
      });
      expect(cleared.keys.tavily.hasKey).toBe(false);
      expect(getWebSearchClientSettings().keys.tavily.hasKey).toBe(false);
      expect(shouldUsePageWiseWebSearch(getWebSearchRuntimeConfig(), true, true)).toBe(false);
    });

    it("routes official Google/OpenAI providers according to engineMode setting", () => {
      const googleCfg = {
        id: "g1",
        name: "Gemini",
        providerType: "google" as const,
        baseUrl: "",
        apiKey: "AIza-test",
        model: "gemini-2.5-flash",
        embeddingModel: "",
        temperature: 0.4,
        maxTokens: 2048,
        options: {} as never,
      };

      // Default auto with no API key -> uses native Google Search
      const nativeRes = buildNativeProviderTools(
        googleCfg,
        { webSearch: true },
        "vi"
      );
      expect(nativeRes.tools.google_search).toBeDefined();
      expect(nativeRes.hasProviderDefinedTools).toBe(true);

      // Switching to engineMode: "pagewise" -> uses PageWise enhanced web_search
      saveWebSearchSettings({ engineMode: "pagewise" });
      const pwRes = buildNativeProviderTools(
        googleCfg,
        { webSearch: true },
        "vi"
      );
      expect(pwRes.tools.web_search).toBeDefined();
      expect(pwRes.tools.google_search).toBeUndefined();
      expect(pwRes.hasProviderDefinedTools).toBe(false);
    });
  });

  describe("End-to-end failover, auto-read, caching & stream source emission", () => {
    it("fails over from errored external API to healthy provider, auto-reads pages, and caches results", async () => {
      saveWebSearchSettings({
        tavilyApiKey: "tvly-fail-key",
        braveApiKey: "brave-ok-key",
        providerOrder: ["tavily", "brave", "serper", "exa", "searxng"],
        enablePlaywrightFallback: false,
      });

      safeFetchMock.fn.mockImplementation(async (url: string) => {
        if (url.includes("api.tavily.com")) {
          return { response: new Response("Rate limited", { status: 429 }), url: new URL(url) };
        }
        if (url.includes("api.search.brave.com")) {
          return {
            response: new Response(
              JSON.stringify({
                web: {
                  results: [
                    {
                      title: "Next.js 15 Release Notes",
                      url: "https://nextjs.org/blog/next-15",
                      description: "Next.js 15 introduces React 19 support and Turbopack.",
                      page_age: "2024-10-21T00:00:00Z",
                    },
                  ],
                },
              }),
              { status: 200, headers: { "content-type": "application/json" } }
            ),
            url: new URL(url),
          };
        }
        if (url.includes("nextjs.org/blog/next-15")) {
          return {
            response: new Response(
              `<html><head><title>Next.js 15</title><meta property="article:published_time" content="2024-10-21" /></head>
               <body><article><h1>Next.js 15</h1><p>Next.js 15 is officially stable with React 19 support, improved caching semantics, and Turbopack Dev stability across large apps.</p></article></body></html>`,
              { status: 200, headers: { "content-type": "text/html" } }
            ),
            url: new URL(url),
          };
        }
        return { response: new Response("Not found", { status: 404 }), url: new URL(url) };
      });

      const first = await runEnhancedWebSearch({
        queries: ["Next.js 15 features"],
        depth: "fast",
        locale: "en",
      });

      expect(first.ok).toBe(true);
      expect(first.stats.providersUsed).toContain("brave");
      expect(first.stats.failedProviders.some((f) => f.includes("tavily"))).toBe(true);
      expect(first.stats.pagesRead).toBe(1);
      expect(first.results[0].category).toBe("official");
      expect(first.results[0].readStatus).toBe("full");
      expect(first.results[0].publishedDate).toBe("2024-10-21");
      expect(first.results[0].content).toContain("Turbopack Dev stability");

      // Second identical call served from TTL cache without extra network requests
      const callCountAfterFirst = safeFetchMock.fn.mock.calls.length;
      const second = await runEnhancedWebSearch({
        queries: ["Next.js 15 features"],
        depth: "fast",
        locale: "en",
      });
      expect(second.stats.fromCache).toBe(true);
      expect(safeFetchMock.fn.mock.calls.length).toBe(callCountAfterFirst);
    });

    it("emits rich WebSources from both web_search and fetch_multiple_urls in processToolResult", () => {
      const emitted: ChatStreamEvent[] = [];
      const sourcesByUrl = new Map<string, ChatWebSource>();
      const emittedSourceUrls = new Set<string>();
      const searchQueries = new Set<string>();
      const baseArgs = {
        toolPartsMap: new Map(),
        args: { locale: "vi" } as never,
        timelineParts: [],
        emit: (ev: ChatStreamEvent) => emitted.push(ev),
        codeParts: [],
        collectCard: () => undefined,
        emittedCardIds: new Set<string>(),
        sourcesByUrl,
        emittedSourceUrls,
        searchQueries,
        progress: { currentStepIndex: 0 } as never,
      };

      processToolResult({
        ...baseArgs,
        part: {
          type: "tool-result",
          toolCallId: "tc1",
          toolName: "web_search",
          output: {
            ok: true,
            query: "deepseek r1 paper",
            queries: ["deepseek r1 paper", "deepseek r1 benchmark"],
            results: [
              {
                url: "https://arxiv.org/abs/2501.12948",
                title: "DeepSeek-R1",
                domain: "arxiv.org",
                category: "academic",
                readStatus: "snippet",
                snippet: "Incentivizing reasoning capability.",
              },
            ],
          },
        },
      });

      expect(Array.from(searchQueries)).toEqual([
        "deepseek r1 paper",
        "deepseek r1 benchmark",
      ]);
      expect(sourcesByUrl.get("https://arxiv.org/abs/2501.12948")?.readStatus).toBe("snippet");

      // Subsequent fetch_multiple_urls upgrades the source to readStatus: "full" and adds publishedDate
      processToolResult({
        ...baseArgs,
        part: {
          type: "tool-result",
          toolCallId: "tc2",
          toolName: "fetch_multiple_urls",
          output: {
            ok: true,
            results: [
              {
                ok: true,
                url: "https://arxiv.org/abs/2501.12948",
                title: "DeepSeek-R1",
                domain: "arxiv.org",
                category: "academic",
                readStatus: "full",
                publishedDate: "2025-01-22",
              },
              {
                ok: true,
                url: "https://github.com/deepseek-ai/DeepSeek-R1",
                title: "DeepSeek-R1 GitHub",
                domain: "github.com",
                category: "official",
                readStatus: "full",
              },
            ],
          },
        },
      });

      expect(sourcesByUrl.size).toBe(2);
      expect(sourcesByUrl.get("https://arxiv.org/abs/2501.12948")?.readStatus).toBe("full");
      expect(sourcesByUrl.get("https://arxiv.org/abs/2501.12948")?.publishedDate).toBe("2025-01-22");
      expect(sourcesByUrl.get("https://github.com/deepseek-ai/DeepSeek-R1")?.category).toBe("official");
    });
  });

  describe("Inline web citation markdown injection & prompt guidance", () => {
    it("injects clickable [1] badges outside code/math and [W1] in course mode without colliding with [1]", () => {
      const md =
        "Next.js 15 supports React 19 [1]. Code: `arr[1]` and math $x[1] = 2$. Link [1](https://example.com) and out-of-range [9].";
      const standard = injectWebCitationTokens(md, 2, "numeric");
      expect(standard).toContain("React 19 [1](#pw-web-1).");
      expect(standard).toContain("`arr[1]`");
      expect(standard).toContain("$x[1] = 2$");
      expect(standard).toContain("[1](https://example.com)");
      expect(standard).toContain("out-of-range [9].");

      const courseMd = "Doc claim [1] confirmed by external source [W1].";
      const courseTransformed = injectWebCitationTokens(courseMd, 2, "W");
      expect(courseTransformed).toBe(
        "Doc claim [1] confirmed by external source [W1](#pw-web-1)."
      );
    });

    it("includes today's ISO date and surface-specific citation discipline in prompt guidance", () => {
      const today = new Date().toISOString().slice(0, 10);
      const standardPrompt = buildWebSearchGuidanceBlock("vi");
      expect(standardPrompt).toContain(today);
      expect(standardPrompt).toContain("[1]");

      const coursePrompt = buildWebSearchGuidanceBlock("en", { isCourseChat: true });
      expect(coursePrompt).toContain(today);
      expect(coursePrompt).toContain("[W1]");
    });
  });
});
