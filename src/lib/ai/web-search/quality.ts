import type {
  ScoredWebCandidate,
  WebSearchCandidate,
  WebSearchTimeRange,
  WebSourceCategory,
} from "./types";

const TRACKING_PARAMS = new Set([
  "utm_source", "utm_medium", "utm_campaign", "utm_term", "utm_content",
  "utm_id", "fbclid", "gclid", "dclid", "msclkid", "mc_cid", "mc_eid",
  "ref", "ref_src", "ref_url", "spm", "si", "yclid", "_hsenc", "_hsmi",
]);

const OFFICIAL_SUFFIXES = [".gov", ".gov.vn", ".edu", ".edu.vn", ".ac.uk", ".ac.jp", ".int", ".mil"];

const OFFICIAL_DOMAINS = new Set([
  "who.int", "un.org", "worldbank.org", "imf.org", "oecd.org", "w3.org",
  "ietf.org", "iso.org", "rfc-editor.org", "developer.mozilla.org",
  "react.dev", "nextjs.org", "nodejs.org", "python.org", "rust-lang.org",
  "typescriptlang.org", "go.dev", "kubernetes.io", "docker.com",
  "openai.com", "anthropic.com", "ai.google.dev", "deepmind.google",
  "deepseek.com", "github.com", "microsoft.com", "apple.com",
  "aws.amazon.com", "cloud.google.com", "cloudflare.com", "vercel.com",
  "sqlite.org", "postgresql.org", "nginx.org", "mozilla.org",
]);

const ACADEMIC_DOMAINS = new Set([
  "arxiv.org", "pubmed.ncbi.nlm.nih.gov", "ncbi.nlm.nih.gov", "pmc.ncbi.nlm.nih.gov",
  "nature.com", "science.org", "sciencedirect.com", "springer.com", "link.springer.com",
  "ieee.org", "ieeexplore.ieee.org", "acm.org", "dl.acm.org", "semanticscholar.org",
  "openalex.org", "scholar.google.com", "jstor.org", "pnas.org", "thelancet.com",
  "nejm.org", "bmj.com", "plos.org", "journals.plos.org", "biorxiv.org", "medrxiv.org",
  "aclanthology.org", "openreview.net", "proceedings.neurips.cc", "jmlr.org",
  "frontiersin.org", "mdpi.com", "tandfonline.com", "wiley.com", "onlinelibrary.wiley.com",
  "oup.com", "academic.oup.com", "cambridge.org", "ssrn.com", "researchgate.net",
]);

const DOCS_DOMAINS = new Set([
  "devdocs.io", "readthedocs.io", "readthedocs.org", "learn.microsoft.com",
  "web.dev", "wiki.archlinux.org", "man7.org", "pkg.go.dev", "crates.io",
  "pypi.org", "npmjs.com", "huggingface.co", "pytorch.org", "tensorflow.org",
  "tailwindcss.com", "vite.dev", "vitest.dev", "drizzle.team",
]);

const REPUTABLE_NEWS_DOMAINS = new Set([
  // International
  "reuters.com", "apnews.com", "bbc.com", "bbc.co.uk", "ft.com", "economist.com",
  "bloomberg.com", "wsj.com", "nytimes.com", "theguardian.com", "washingtonpost.com",
  "cnbc.com", "forbes.com", "techcrunch.com", "theverge.com", "arstechnica.com",
  "wired.com", "zdnet.com", "venturebeat.com", "mittechnologyreview.com",
  "technologyreview.com", "nature.com", "nhk.or.jp", "nikkei.com", "aljazeera.com",
  // Vietnam mainstream
  "vnexpress.net", "tuoitre.vn", "thanhnien.vn", "baochinhphu.vn", "chinhphu.vn",
  "vietnamplus.vn", "nhandan.vn", "dantri.com.vn", "vietnamnet.vn", "cafef.vn",
  "vneconomy.vn", "laodong.vn", "suckhoedoisong.vn", "nld.com.vn", "tienphong.vn",
  "vtv.vn", "vov.vn", "thesaigontimes.vn", "tinhte.vn", "ictnews.vietnamnet.vn",
]);

const REFERENCE_DOMAINS = new Set([
  "wikipedia.org", "wikimedia.org", "britannica.com", "merriam-webster.com",
  "dictionary.cambridge.org", "stackoverflow.com", "stackexchange.com",
  "superuser.com", "serverfault.com", "askubuntu.com", "mathoverflow.net",
]);

const COMMUNITY_DOMAINS = new Set([
  "reddit.com", "news.ycombinator.com", "lobste.rs", "dev.to", "medium.com",
  "substack.com", "quora.com", "voz.vn", "viblo.asia", "spiderum.com",
]);

const LOW_QUALITY_OR_FARM_DOMAINS = new Set([
  "pinterest.com", "pinterest.co.uk", "scribd.com", "coursehero.com", "chegg.com",
  "slideshare.net", "studocu.com", "brainly.com", "brainly.in", "numerade.com",
  "gauthmath.com", "bartleby.com", "answers.com", "ehow.com", "wikihow.com",
  "softonic.com", "uptodown.com", "cnet.com", "quoracdn.net", "facebook.com",
  "instagram.com", "tiktok.com", "threads.net",
]);

const LOW_QUALITY_PATH_PATTERN =
  /\/(search|tag|tags|category|author|login|signin|signup|register|cart|checkout|wp-login)\b/i;

export function normalizeDomainEntry(raw: string): string {
  const cleaned = raw.trim().toLowerCase();
  if (!cleaned) return "";
  try {
    if (cleaned.includes("://")) {
      return new URL(cleaned).hostname.replace(/^www\./, "");
    }
  } catch {
    // Fall through to plain hostname cleanup
  }
  return cleaned
    .replace(/^https?:\/\//, "")
    .replace(/^www\./, "")
    .split("/")[0]
    .split(":")[0]
    .replace(/[^a-z0-9.-]/g, "");
}

export function extractHostname(url: string): string {
  try {
    return new URL(url).hostname.toLowerCase().replace(/^www\./, "");
  } catch {
    return "";
  }
}

export function matchesDomainRule(hostname: string, rule: string): boolean {
  const host = hostname.toLowerCase().replace(/^www\./, "");
  const cleanRule = normalizeDomainEntry(rule);
  if (!host || !cleanRule) return false;
  return host === cleanRule || host.endsWith(`.${cleanRule}`);
}

export function canonicalizeSearchUrl(rawUrl: string): string | null {
  try {
    const parsed = new URL(rawUrl.trim());
    if (parsed.protocol !== "http:" && parsed.protocol !== "https:") return null;
    if (parsed.username || parsed.password) return null;
    parsed.hash = "";
    for (const key of Array.from(parsed.searchParams.keys())) {
      if (TRACKING_PARAMS.has(key.toLowerCase())) {
        parsed.searchParams.delete(key);
      }
    }
    parsed.hostname = parsed.hostname.toLowerCase();
    if (parsed.pathname.length > 1 && parsed.pathname.endsWith("/")) {
      parsed.pathname = parsed.pathname.slice(0, -1);
    }
    return parsed.toString();
  } catch {
    return null;
  }
}

function matchesSet(hostname: string, domainSet: Set<string>): boolean {
  if (domainSet.has(hostname)) return true;
  const parts = hostname.split(".");
  for (let i = 1; i < parts.length - 1; i++) {
    const suffix = parts.slice(i).join(".");
    if (domainSet.has(suffix)) return true;
  }
  return false;
}

export function classifyDomain(hostname: string, url: string): {
  category: WebSourceCategory;
  authorityScore: number;
} {
  const host = hostname.toLowerCase().replace(/^www\./, "");
  if (!host) return { category: "web", authorityScore: 0.3 };

  if (OFFICIAL_SUFFIXES.some((s) => host.endsWith(s))) {
    return { category: "official", authorityScore: 0.96 };
  }
  if (matchesSet(host, ACADEMIC_DOMAINS)) {
    return { category: "academic", authorityScore: 0.94 };
  }
  if (
    matchesSet(host, DOCS_DOMAINS) ||
    host.startsWith("docs.") ||
    host.startsWith("developer.") ||
    host.startsWith("developers.") ||
    host.startsWith("api.") ||
    /\/docs(\/|$)/i.test(url)
  ) {
    const isOfficialVendor = matchesSet(host, OFFICIAL_DOMAINS);
    return { category: "docs", authorityScore: isOfficialVendor ? 0.92 : 0.87 };
  }
  if (matchesSet(host, OFFICIAL_DOMAINS)) {
    return { category: "official", authorityScore: 0.91 };
  }
  if (matchesSet(host, REPUTABLE_NEWS_DOMAINS)) {
    return { category: "news", authorityScore: 0.84 };
  }
  if (matchesSet(host, REFERENCE_DOMAINS)) {
    return { category: "reference", authorityScore: 0.82 };
  }
  if (matchesSet(host, LOW_QUALITY_OR_FARM_DOMAINS)) {
    return { category: "web", authorityScore: 0.22 };
  }
  if (matchesSet(host, COMMUNITY_DOMAINS)) {
    return { category: "community", authorityScore: 0.62 };
  }
  // Penalize suspicious spammy subdomains / TLDs slightly
  if (/\.(xyz|top|click|buzz|gq|tk|ml|cf)$/.test(host) || host.split(".").length > 4) {
    return { category: "web", authorityScore: 0.32 };
  }
  return { category: "web", authorityScore: 0.56 };
}

export function tokenizeSearchText(text: string): string[] {
  const normalized = text
    .toLowerCase()
    .normalize("NFKC")
    .replace(/[^\p{L}\p{N}]+/gu, " ")
    .trim();
  if (!normalized) return [];
  return normalized.split(/\s+/).filter((t) => t.length >= 2);
}

function stripDiacritics(text: string): string {
  return text
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .replace(/đ/g, "d")
    .replace(/Đ/g, "D");
}

export function computeLexicalRelevance(
  queries: string[],
  title: string,
  snippet: string,
  url: string
): number {
  const queryTerms = Array.from(
    new Set(queries.flatMap((q) => tokenizeSearchText(q)))
  );
  if (queryTerms.length === 0) return 0.5;

  const titleLower = title.toLowerCase();
  const titleAscii = stripDiacritics(titleLower);
  const bodyLower = `${snippet} ${url}`.toLowerCase();
  const bodyAscii = stripDiacritics(bodyLower);

  let weightedHits = 0;
  for (const term of queryTerms) {
    const asciiTerm = stripDiacritics(term);
    if (titleLower.includes(term) || titleAscii.includes(asciiTerm)) {
      weightedHits += 1.0;
    } else if (bodyLower.includes(term) || bodyAscii.includes(asciiTerm)) {
      weightedHits += 0.65;
    }
  }

  const coverage = Math.min(1, weightedHits / Math.max(1, queryTerms.length));
  // Bonus for exact phrase match in title or snippet
  const primaryQuery = queries[0]?.trim().toLowerCase() ?? "";
  const exactBonus =
    primaryQuery.length >= 6 &&
    (titleLower.includes(primaryQuery) || bodyLower.includes(primaryQuery))
      ? 0.14
      : 0;
  return Math.min(1, coverage + exactBonus);
}

function computeRecencyBonus(
  publishedDate: string | undefined,
  timeRange: WebSearchTimeRange
): number {
  if (!publishedDate) return 0;
  const ts = Date.parse(publishedDate);
  if (!Number.isFinite(ts)) return 0;
  const ageDays = Math.max(0, (Date.now() - ts) / (1000 * 60 * 60 * 24));
  if (timeRange === "day") return ageDays <= 2 ? 0.16 : ageDays <= 7 ? 0.04 : -0.15;
  if (timeRange === "week") return ageDays <= 8 ? 0.14 : ageDays <= 30 ? 0.03 : -0.12;
  if (timeRange === "month") return ageDays <= 35 ? 0.12 : ageDays <= 120 ? 0.02 : -0.08;
  if (timeRange === "year") return ageDays <= 370 ? 0.08 : -0.05;
  // For "any", slight freshness preference for recent docs/news without hurting classic papers
  if (ageDays <= 180) return 0.04;
  return 0;
}

export interface RankCandidatesOptions {
  queries: string[];
  timeRange?: WebSearchTimeRange;
  preferredDomains?: string[];
  blockedDomains?: string[];
  includeDomains?: string[];
  excludeDomains?: string[];
  maxResults: number;
}

export function scoreAndRankCandidates(
  rawCandidates: Array<WebSearchCandidate & { matchedQuery?: string }>,
  options: RankCandidatesOptions
): { ranked: ScoredWebCandidate[]; filteredCount: number } {
  const preferred = (options.preferredDomains ?? []).map(normalizeDomainEntry).filter(Boolean);
  const blocked = [
    ...(options.blockedDomains ?? []),
    ...(options.excludeDomains ?? []),
  ]
    .map(normalizeDomainEntry)
    .filter(Boolean);
  const includeOnly = (options.includeDomains ?? [])
    .map(normalizeDomainEntry)
    .filter(Boolean);
  const timeRange = options.timeRange ?? "any";

  const byCanonical = new Map<string, ScoredWebCandidate>();
  let filteredCount = 0;

  for (const item of rawCandidates) {
    const canonicalUrl = canonicalizeSearchUrl(item.url);
    if (!canonicalUrl) {
      filteredCount++;
      continue;
    }
    const domain = extractHostname(canonicalUrl);
    if (!domain) {
      filteredCount++;
      continue;
    }
    if (blocked.some((rule) => matchesDomainRule(domain, rule))) {
      filteredCount++;
      continue;
    }
    if (
      includeOnly.length > 0 &&
      !includeOnly.some((rule) => matchesDomainRule(domain, rule))
    ) {
      filteredCount++;
      continue;
    }

    const existing = byCanonical.get(canonicalUrl);
    if (existing) {
      mergeCandidate(existing, item);
      continue;
    }

    const { category, authorityScore } = classifyDomain(domain, canonicalUrl);
    const isPreferredDomain = preferred.some((rule) => matchesDomainRule(domain, rule));
    const relevanceScore = computeLexicalRelevance(
      options.queries,
      item.title,
      item.snippet,
      canonicalUrl
    );

    byCanonical.set(canonicalUrl, {
      ...item,
      canonicalUrl,
      domain,
      category,
      authorityScore,
      relevanceScore,
      qualityScore: 0,
      engines: [item.engine],
      matchedQueries: item.matchedQuery ? [item.matchedQuery] : [],
      isPreferredDomain,
    });
  }

  // Final composite score
  const scored: ScoredWebCandidate[] = [];
  for (const cand of byCanonical.values()) {
    const consensusBonus = Math.min(0.18, (cand.engines.length - 1) * 0.09);
    const multiQueryBonus = Math.min(0.12, Math.max(0, cand.matchedQueries.length - 1) * 0.06);
    const preferredBonus = cand.isPreferredDomain ? 0.28 : 0;
    const pathPenalty = LOW_QUALITY_PATH_PATTERN.test(cand.canonicalUrl) ? -0.14 : 0;
    const providerHint = cand.providerScore !== undefined ? cand.providerScore * 0.12 : 0;
    const citationBonus =
      cand.citationCount && cand.citationCount >= 20
        ? Math.min(0.1, Math.log10(cand.citationCount) * 0.03)
        : 0;
    const recencyBonus = computeRecencyBonus(cand.publishedDate, timeRange);
    const snippetPenalty = cand.snippet.trim().length < 25 ? -0.06 : 0;

    const rawScore =
      cand.relevanceScore * 0.44 +
      cand.authorityScore * 0.38 +
      consensusBonus +
      multiQueryBonus +
      preferredBonus +
      providerHint +
      citationBonus +
      recencyBonus +
      pathPenalty +
      snippetPenalty;

    cand.qualityScore = Math.max(0.05, Math.min(1, Number(rawScore.toFixed(3))));
    scored.push(cand);
  }

  scored.sort((a, b) => b.qualityScore - a.qualityScore);

  // Domain diversity cap (max 2 per domain unless single-domain includeDomains was requested)
  const maxPerDomain = includeOnly.length === 1 ? options.maxResults : 2;
  const domainCounts = new Map<string, number>();
  const diverse: ScoredWebCandidate[] = [];
  const overflow: ScoredWebCandidate[] = [];

  for (const cand of scored) {
    const count = domainCounts.get(cand.domain) ?? 0;
    if (count < maxPerDomain) {
      domainCounts.set(cand.domain, count + 1);
      diverse.push(cand);
    } else {
      overflow.push(cand);
    }
    if (diverse.length >= options.maxResults) break;
  }

  if (diverse.length < options.maxResults) {
    for (const cand of overflow) {
      diverse.push(cand);
      if (diverse.length >= options.maxResults) break;
    }
  }

  return { ranked: diverse, filteredCount };
}

function mergeCandidate(
  existing: ScoredWebCandidate, item: WebSearchCandidate & { matchedQuery?: string }
): void {
  if (!existing.engines.includes(item.engine)) {
    existing.engines.push(item.engine);
  }
  if (item.matchedQuery && !existing.matchedQueries.includes(item.matchedQuery)) {
    existing.matchedQueries.push(item.matchedQuery);
  }
  if (item.snippet.length > existing.snippet.length) {
    existing.snippet = item.snippet;
  }
  if (!existing.publishedDate && item.publishedDate) {
    existing.publishedDate = item.publishedDate;
  }
  if (!existing.rawContent && item.rawContent) {
    existing.rawContent = item.rawContent;
  }
  if (!existing.author && item.author) {
    existing.author = item.author;
  }
  if (
    item.citationCount !== undefined &&
    (existing.citationCount === undefined || item.citationCount > existing.citationCount)
  ) {
    existing.citationCount = item.citationCount;
  }
}
