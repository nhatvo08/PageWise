import { z } from "zod";

export type WebSearchTopic = "general" | "news" | "academic" | "docs";
export type WebSearchTimeRange = "any" | "day" | "week" | "month" | "year";
export type WebSearchDepth = "fast" | "balanced" | "deep";
export type WebSearchEngineMode = "auto" | "pagewise" | "native";

export type ExternalSearchApiProvider =
  | "tavily"
  | "brave"
  | "serper"
  | "exa"
  | "searxng";

export type WebSearchProviderId =
  | ExternalSearchApiProvider
  | "duckduckgo"
  | "bing"
  | "google_news"
  | "wikipedia"
  | "arxiv"
  | "openalex"
  | "semantic_scholar"
  | "pubmed";

export type WebSourceCategory =
  | "official"
  | "academic"
  | "docs"
  | "news"
  | "reference"
  | "community"
  | "web";

export type WebReadStatus = "full" | "pdf" | "playwright" | "snippet";

export interface WebSearchCandidate {
  title: string;
  url: string;
  snippet: string;
  engine: WebSearchProviderId;
  publishedDate?: string;
  author?: string;
  /** Optional raw page text already supplied by providers like Tavily/Exa */
  rawContent?: string;
  /** Optional provider relevance hint (0..1) */
  providerScore?: number;
  /** Optional citation count from academic databases */
  citationCount?: number;
}

export interface ScoredWebCandidate extends WebSearchCandidate {
  canonicalUrl: string;
  domain: string;
  category: WebSourceCategory;
  qualityScore: number;
  authorityScore: number;
  relevanceScore: number;
  engines: WebSearchProviderId[];
  matchedQueries: string[];
  isPreferredDomain: boolean;
}

export interface ExtractedPageContent {
  url: string;
  finalUrl: string;
  ok: boolean;
  title: string;
  content: string;
  excerpt: string;
  publishedDate?: string;
  author?: string;
  readStatus: WebReadStatus;
  charCount: number;
  error?: string;
}

export interface EnrichedWebSearchResult {
  index: number;
  title: string;
  url: string;
  domain: string;
  snippet: string;
  content?: string;
  publishedDate?: string;
  author?: string;
  category: WebSourceCategory;
  readStatus: WebReadStatus;
  qualityScore: number;
  engines: WebSearchProviderId[];
  citationCount?: number;
}

export interface WebSearchStats {
  queriesExecuted: string[];
  totalCandidates: number;
  filteredCount: number;
  pagesRead: number;
  providersUsed: WebSearchProviderId[];
  failedProviders: string[];
  durationMs: number;
  fromCache: boolean;
  depth: WebSearchDepth;
  topic: WebSearchTopic;
}

export interface WebSearchResponse {
  ok: boolean;
  query: string;
  queries: string[];
  results: EnrichedWebSearchResult[];
  stats: WebSearchStats;
  summary: string;
  error?: string;
}

export interface WebSearchRequest {
  queries: string[];
  topic?: WebSearchTopic;
  timeRange?: WebSearchTimeRange;
  depth?: WebSearchDepth;
  maxResults?: number;
  includeDomains?: string[];
  excludeDomains?: string[];
  locale: "vi" | "en";
  signal?: AbortSignal;
  /** Force a specific provider for connection testing */
  forceProvider?: ExternalSearchApiProvider | "free";
  /** Skip reading full pages (useful for fast provider ping tests) */
  skipPageRead?: boolean;
}

export interface WebSearchApiSecrets {
  tavilyApiKey: string;
  braveApiKey: string;
  serperApiKey: string;
  exaApiKey: string;
}

export interface WebSearchPublicConfig {
  engineMode: WebSearchEngineMode;
  defaultDepth: WebSearchDepth;
  providerOrder: ExternalSearchApiProvider[];
  searxngUrl: string;
  preferredDomains: string[];
  blockedDomains: string[];
  enableAcademicChannels: boolean;
  enablePlaywrightFallback: boolean;
}

export interface WebSearchRuntimeConfig extends WebSearchPublicConfig {
  secrets: WebSearchApiSecrets;
}

export interface WebSearchClientSettings extends WebSearchPublicConfig {
  keys: {
    tavily: { hasKey: boolean; masked: string; fromEnv: boolean };
    brave: { hasKey: boolean; masked: string; fromEnv: boolean };
    serper: { hasKey: boolean; masked: string; fromEnv: boolean };
    exa: { hasKey: boolean; masked: string; fromEnv: boolean };
  };
  searxngFromEnv: boolean;
}

export const EXTERNAL_SEARCH_PROVIDERS: readonly ExternalSearchApiProvider[] = [
  "tavily",
  "brave",
  "serper",
  "exa",
  "searxng",
] as const;

export const DEFAULT_WEB_SEARCH_PUBLIC_CONFIG: WebSearchPublicConfig = {
  engineMode: "auto",
  defaultDepth: "balanced",
  providerOrder: ["tavily", "brave", "serper", "exa", "searxng"],
  searxngUrl: "",
  preferredDomains: [],
  blockedDomains: [],
  enableAcademicChannels: true,
  enablePlaywrightFallback: true,
};

export const webSearchPublicConfigSchema = z.object({
  engineMode: z.enum(["auto", "pagewise", "native"]).default("auto"),
  defaultDepth: z.enum(["fast", "balanced", "deep"]).default("balanced"),
  providerOrder: z
    .array(z.enum(["tavily", "brave", "serper", "exa", "searxng"]))
    .max(5)
    .default(["tavily", "brave", "serper", "exa", "searxng"]),
  searxngUrl: z.string().trim().max(500).default(""),
  preferredDomains: z.array(z.string().trim().min(2).max(160)).max(60).default([]),
  blockedDomains: z.array(z.string().trim().min(2).max(160)).max(60).default([]),
  enableAcademicChannels: z.boolean().default(true),
  enablePlaywrightFallback: z.boolean().default(true),
});

export const webSearchUpdateSchema = webSearchPublicConfigSchema.partial().extend({
  tavilyApiKey: z.string().max(400).optional(),
  braveApiKey: z.string().max(400).optional(),
  serperApiKey: z.string().max(400).optional(),
  exaApiKey: z.string().max(400).optional(),
  clearTavilyApiKey: z.boolean().optional(),
  clearBraveApiKey: z.boolean().optional(),
  clearSerperApiKey: z.boolean().optional(),
  clearExaApiKey: z.boolean().optional(),
});

export type WebSearchUpdateInput = z.infer<typeof webSearchUpdateSchema>;
