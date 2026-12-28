export * from "./types";
export { clearWebSearchCacheForTests } from "./cache";
export {
  WEB_SEARCH_CONFIG_KEY,
  WEB_SEARCH_SECRET_KEY,
  getWebSearchRuntimeConfig,
  getWebSearchClientSettings,
  saveWebSearchSettings,
  hasConfiguredExternalSearchProvider,
  shouldUsePageWiseWebSearch,
} from "./config";
export {
  canonicalizeSearchUrl,
  classifyDomain,
  computeLexicalRelevance,
  extractHostname,
  matchesDomainRule,
  normalizeDomainEntry,
  scoreAndRankCandidates,
} from "./quality";
export {
  decodeDuckDuckGoHref,
  parseDuckDuckGoHtmlResults,
  parseRssItems,
  searchBingRss,
  searchDuckDuckGo,
  searchGoogleNewsRss,
  searchWikipedia,
} from "./providers-free";
export {
  looksLikeAcademicQuery,
  looksLikeBiomedicalQuery,
  searchArxiv,
  searchOpenAlex,
  searchPubMed,
  searchSemanticScholar,
} from "./providers-academic";
export {
  getConfiguredExternalProviders,
  runExternalSearchProvider,
} from "./providers-api";
export {
  extractHtmlContent,
  extractRelevantPassages,
  fetchAndExtractPage,
} from "./extractor";
export { runEnhancedWebSearch } from "./engine";
export { buildWebSearchGuidanceBlock } from "./prompts";
