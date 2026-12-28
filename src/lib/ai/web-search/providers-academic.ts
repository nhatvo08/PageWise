import { XMLParser } from "fast-xml-parser";
import { fetchExternalFollowingSafeRedirects } from "@/lib/security/safe-fetch";
import type { WebSearchCandidate } from "./types";

const xmlParser = new XMLParser({
  processEntities: false,
  parseTagValue: false,
});

const ACADEMIC_INTENT_PATTERN =
  /\b(paper|papers|arxiv|pubmed|doi|study|studies|meta-analysis|clinical trial|systematic review|benchmark|theorem|algorithm|neural network|transformer|llm|research|journal|citation|nghiên cứu|bài báo khoa học|luận văn|thử nghiệm lâm sàng|cơ chế bệnh sinh|học thuật)\b/i;

const BIOMEDICAL_PATTERN =
  /\b(clinical|trial|disease|syndrome|drug|therapy|patient|cancer|diabetes|vaccine|protein|gene|dna|rna|medical|medicine|pubmed|y khoa|bệnh|thuốc|điều trị|lâm sàng|dược|vắc xin|ung thư|miễn dịch)\b/i;

export function looksLikeAcademicQuery(query: string): boolean {
  return ACADEMIC_INTENT_PATTERN.test(query);
}

export function looksLikeBiomedicalQuery(query: string): boolean {
  return BIOMEDICAL_PATTERN.test(query);
}

function mergeSignal(parent: AbortSignal | undefined, timeoutMs: number): AbortSignal {
  const timeout = AbortSignal.timeout(timeoutMs);
  return parent ? AbortSignal.any([parent, timeout]) : timeout;
}

export async function searchArxiv(
  query: string,
  limit = 5,
  signal?: AbortSignal
): Promise<WebSearchCandidate[]> {
  const url = `https://export.arxiv.org/api/query?search_query=all:${encodeURIComponent(query)}&start=0&max_results=${Math.min(8, limit)}&sortBy=relevance`;
  const { response } = await fetchExternalFollowingSafeRedirects(url, {
    headers: {
      "User-Agent": "PageWise-Research/2.0 (+https://pagewise.local)",
      Accept: "application/atom+xml, application/xml",
    },
    signal: mergeSignal(signal, 8_500),
    maxResponseBytes: 2 * 1024 * 1024,
  });
  if (!response.ok) return [];
  const xml = await response.text();
  const parsed = xmlParser.parse(xml) as {
    feed?: {
      entry?: unknown;
    };
  };
  const rawEntries = parsed.feed?.entry;
  const entries = Array.isArray(rawEntries)
    ? rawEntries
    : rawEntries
      ? [rawEntries]
      : [];

  const results: WebSearchCandidate[] = [];
  for (const raw of entries) {
    if (!raw || typeof raw !== "object") continue;
    const entry = raw as Record<string, unknown>;
    const idUrl = String(entry.id || "").trim();
    const title = String(entry.title || "").replace(/\s+/g, " ").trim();
    const summary = String(entry.summary || "").replace(/\s+/g, " ").trim();
    if (!idUrl || !title) continue;

    const published = String(entry.published || "").slice(0, 10) || undefined;
    const rawAuthors = entry.author;
    const authors = (Array.isArray(rawAuthors) ? rawAuthors : rawAuthors ? [rawAuthors] : [])
      .map((a) => (a && typeof a === "object" ? String((a as { name?: unknown }).name || "") : ""))
      .filter(Boolean)
      .slice(0, 3)
      .join(", ");

    // Prefer https abs URL for readable metadata + abstract; PDF link is also accessible
    const absUrl = idUrl.replace(/^http:\/\//i, "https://");
    results.push({
      title: title.slice(0, 240),
      url: absUrl,
      snippet: summary.slice(0, 500),
      rawContent: summary.length > 200 ? `Abstract: ${summary}` : undefined,
      engine: "arxiv",
      publishedDate: published,
      author: authors || undefined,
    });
  }
  return results;
}

function reconstructAbstract(
  invertedIndex?: Record<string, number[]> | null
): string {
  if (!invertedIndex || typeof invertedIndex !== "object") return "";
  const words: string[] = [];
  for (const [word, positions] of Object.entries(invertedIndex)) {
    if (!Array.isArray(positions)) continue;
    for (const pos of positions) {
      if (pos >= 0 && pos < 260) words[pos] = word;
    }
  }
  return words.filter(Boolean).join(" ").trim();
}

export async function searchOpenAlex(
  query: string,
  limit = 5,
  signal?: AbortSignal
): Promise<WebSearchCandidate[]> {
  const url = `https://api.openalex.org/works?per-page=${Math.min(8, limit)}&search=${encodeURIComponent(query)}&select=id,doi,title,publication_date,cited_by_count,open_access,abstract_inverted_index,authorships`;
  const { response } = await fetchExternalFollowingSafeRedirects(url, {
    headers: {
      "User-Agent": "PageWise-Research/2.0 (mailto:research@pagewise.local)",
      Accept: "application/json",
    },
    signal: mergeSignal(signal, 8_000),
    maxResponseBytes: 2 * 1024 * 1024,
  });
  if (!response.ok) return [];
  const data = (await response.json()) as {
    results?: Array<{
      id?: string;
      doi?: string;
      title?: string;
      publication_date?: string;
      cited_by_count?: number;
      open_access?: { oa_url?: string };
      abstract_inverted_index?: Record<string, number[]>;
      authorships?: Array<{ author?: { display_name?: string } }>;
    }>;
  };

  const results: WebSearchCandidate[] = [];
  for (const item of data.results ?? []) {
    const title = (item.title || "").trim();
    const targetUrl = item.open_access?.oa_url || item.doi || item.id || "";
    if (!title || !/^https?:\/\//i.test(targetUrl)) continue;
    const abstract = reconstructAbstract(item.abstract_inverted_index);
    const authors = (item.authorships ?? [])
      .map((a) => a.author?.display_name || "")
      .filter(Boolean)
      .slice(0, 3)
      .join(", ");

    results.push({
      title: title.slice(0, 240),
      url: targetUrl,
      snippet: (abstract || title).slice(0, 500),
      rawContent: abstract.length > 200 ? `Abstract: ${abstract}` : undefined,
      engine: "openalex",
      publishedDate: item.publication_date?.slice(0, 10) || undefined,
      author: authors || undefined,
      citationCount:
        typeof item.cited_by_count === "number" ? item.cited_by_count : undefined,
    });
  }
  return results;
}

export async function searchSemanticScholar(
  query: string,
  limit = 5,
  signal?: AbortSignal
): Promise<WebSearchCandidate[]> {
  const url = `https://api.semanticscholar.org/graph/v1/paper/search?query=${encodeURIComponent(query)}&limit=${Math.min(8, limit)}&fields=title,url,abstract,year,publicationDate,citationCount,authors,openAccessPdf`;
  const { response } = await fetchExternalFollowingSafeRedirects(url, {
    headers: {
      "User-Agent": "PageWise-Research/2.0 (+https://pagewise.local)",
      Accept: "application/json",
    },
    signal: mergeSignal(signal, 7_500),
    maxResponseBytes: 2 * 1024 * 1024,
  });
  if (!response.ok) return [];
  const data = (await response.json()) as {
    data?: Array<{
      title?: string;
      url?: string;
      abstract?: string;
      year?: number;
      publicationDate?: string;
      citationCount?: number;
      openAccessPdf?: { url?: string };
      authors?: Array<{ name?: string }>;
    }>;
  };

  const results: WebSearchCandidate[] = [];
  for (const item of data.data ?? []) {
    const title = (item.title || "").trim();
    const targetUrl = item.openAccessPdf?.url || item.url || "";
    if (!title || !/^https?:\/\//i.test(targetUrl)) continue;
    const abstract = (item.abstract || "").trim();
    const authors = (item.authors ?? [])
      .map((a) => a.name || "")
      .filter(Boolean)
      .slice(0, 3)
      .join(", ");
    const publishedDate =
      item.publicationDate?.slice(0, 10) ||
      (item.year ? `${item.year}-01-01` : undefined);

    results.push({
      title: title.slice(0, 240),
      url: targetUrl,
      snippet: (abstract || title).slice(0, 500),
      rawContent: abstract.length > 200 ? `Abstract: ${abstract}` : undefined,
      engine: "semantic_scholar",
      publishedDate,
      author: authors || undefined,
      citationCount:
        typeof item.citationCount === "number" ? item.citationCount : undefined,
    });
  }
  return results;
}

export async function searchPubMed(
  query: string,
  limit = 5,
  signal?: AbortSignal
): Promise<WebSearchCandidate[]> {
  const searchUrl = `https://eutils.ncbi.nlm.nih.gov/entrez/eutils/esearch.fcgi?db=pubmed&retmode=json&retmax=${Math.min(6, limit)}&sort=relevance&term=${encodeURIComponent(query)}`;
  const { response: searchRes } = await fetchExternalFollowingSafeRedirects(searchUrl, {
    headers: { "User-Agent": "PageWise-Research/2.0 (+https://pagewise.local)" },
    signal: mergeSignal(signal, 7_500),
    maxResponseBytes: 1024 * 1024,
  });
  if (!searchRes.ok) return [];
  const searchJson = (await searchRes.json()) as {
    esearchresult?: { idlist?: string[] };
  };
  const ids = (searchJson.esearchresult?.idlist ?? []).slice(0, limit);
  if (ids.length === 0) return [];

  const summaryUrl = `https://eutils.ncbi.nlm.nih.gov/entrez/eutils/esummary.fcgi?db=pubmed&retmode=json&id=${ids.join(",")}`;
  const { response: sumRes } = await fetchExternalFollowingSafeRedirects(summaryUrl, {
    headers: { "User-Agent": "PageWise-Research/2.0 (+https://pagewise.local)" },
    signal: mergeSignal(signal, 7_500),
    maxResponseBytes: 1024 * 1024,
  });
  if (!sumRes.ok) return [];
  const sumJson = (await sumRes.json()) as {
    result?: Record<
      string,
      {
        title?: string;
        pubdate?: string;
        fulljournalname?: string;
        source?: string;
        authors?: Array<{ name?: string }>;
      }
    >;
  };
  const resultMap = sumJson.result ?? {};
  const results: WebSearchCandidate[] = [];
  for (const id of ids) {
    const rec = resultMap[id];
    if (!rec?.title) continue;
    const journal = rec.fulljournalname || rec.source || "PubMed";
    const authors = (rec.authors ?? [])
      .map((a) => a.name || "")
      .filter(Boolean)
      .slice(0, 3)
      .join(", ");
    const dateTs = rec.pubdate ? Date.parse(rec.pubdate) : NaN;
    const publishedDate = Number.isFinite(dateTs)
      ? new Date(dateTs).toISOString().slice(0, 10)
      : undefined;

    results.push({
      title: rec.title.replace(/\s+/g, " ").trim().slice(0, 240),
      url: `https://pubmed.ncbi.nlm.nih.gov/${id}/`,
      snippet: `${journal}${rec.pubdate ? ` (${rec.pubdate})` : ""}${authors ? ` — ${authors}` : ""}`,
      engine: "pubmed",
      publishedDate,
      author: authors || undefined,
    });
  }
  return results;
}
