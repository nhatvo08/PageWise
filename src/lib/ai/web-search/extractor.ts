import { Readability } from "@mozilla/readability";
import { parseHTML } from "linkedom";
import { extractText, getDocumentProxy } from "unpdf";
import { fetchExternalFollowingSafeRedirects } from "@/lib/security/safe-fetch";
import { extractedPageCache } from "./cache";
import { renderSpaPageSafely } from "./playwright-fallback";
import { tokenizeSearchText } from "./quality";
import type { ExtractedPageContent, WebReadStatus } from "./types";

const MAX_HTML_BYTES = 4 * 1024 * 1024;
const MAX_PDF_BYTES = 8 * 1024 * 1024;
const MAX_PDF_PAGES_TO_READ = 15;

const JS_SHELL_MARKERS =
  /enable javascript|javascript is required|please wait|loading\.\.\.|đang tải|__next_data__|id="root"|id="app"|window\.__initial/i;

function normalizeDateString(raw: unknown): string | undefined {
  if (typeof raw !== "string") return undefined;
  const trimmed = raw.trim();
  if (!trimmed) return undefined;
  const isoMatch = /^(\d{4}-\d{2}-\d{2})/.exec(trimmed);
  if (isoMatch) return isoMatch[1];
  const parsed = Date.parse(trimmed);
  if (!Number.isFinite(parsed)) return undefined;
  const year = new Date(parsed).getUTCFullYear();
  if (year < 1990 || year > 2100) return undefined;
  return new Date(parsed).toISOString().slice(0, 10);
}

function extractJsonLdMeta(document: Document): {
  title?: string;
  author?: string;
  publishedDate?: string;
  articleBody?: string;
} {
  let title: string | undefined;
  let author: string | undefined;
  let publishedDate: string | undefined;
  let articleBody: string | undefined;

  for (const script of document.querySelectorAll('script[type="application/ld+json"]')) {
    try {
      const parsed = JSON.parse(script.textContent || "");
      const entries = Array.isArray(parsed) ? parsed : [parsed];
      for (const entry of entries) {
        const graph = Array.isArray(entry?.["@graph"]) ? entry["@graph"] : [];
        const nodes = [entry, entry?.mainEntity, ...graph];
        for (const node of nodes) {
          if (!node || typeof node !== "object") continue;
          if (!publishedDate) {
            publishedDate =
              normalizeDateString(node.dateModified) ||
              normalizeDateString(node.datePublished) ||
              normalizeDateString(node.dateCreated);
          }
          if (!title && typeof node.headline === "string" && node.headline.trim()) {
            title = node.headline.trim();
          }
          if (!author && node.author) {
            const list = Array.isArray(node.author) ? node.author : [node.author];
            const names = list
              .map((a: unknown) =>
                typeof a === "string"
                  ? a.trim()
                  : typeof (a as { name?: unknown })?.name === "string"
                    ? ((a as { name: string }).name).trim()
                    : ""
              )
              .filter(Boolean);
            if (names.length > 0) author = names.slice(0, 3).join(", ");
          }
          if (
            typeof node.articleBody === "string" &&
            String(node.isAccessibleForFree) !== "false" &&
            node.articleBody.length > (articleBody?.length ?? 0)
          ) {
            articleBody = node.articleBody.trim();
          }
        }
      }
    } catch {
      // Ignore malformed JSON-LD blocks
    }
  }
  return { title, author, publishedDate, articleBody };
}

export function extractHtmlContent(html: string, url: string): {
  title: string;
  content: string;
  publishedDate?: string;
  author?: string;
  looksLikeJsShell: boolean;
} {
  const { document } = parseHTML(html);
  const meta = (selector: string) =>
    document.querySelector(selector)?.getAttribute("content")?.trim() || undefined;

  const jsonLd = extractJsonLdMeta(document);
  const publishedDate =
    jsonLd.publishedDate ||
    normalizeDateString(meta('meta[property="article:modified_time"]')) ||
    normalizeDateString(meta('meta[property="article:published_time"]')) ||
    normalizeDateString(meta('meta[name="publish-date"]')) ||
    normalizeDateString(meta('meta[name="pubdate"]')) ||
    normalizeDateString(meta('meta[name="date"]')) ||
    normalizeDateString(meta('meta[name="DC.date.issued"]')) ||
    normalizeDateString(
      document.querySelector("time[datetime]")?.getAttribute("datetime")
    );

  const author =
    jsonLd.author ||
    meta('meta[name="author"]') ||
    meta('meta[property="article:author"]') ||
    undefined;

  const fallbackTitle =
    meta('meta[property="og:title"]') ||
    jsonLd.title ||
    document.title?.trim() ||
    (() => {
      try {
        return new URL(url).hostname;
      } catch {
        return url;
      }
    })();

  let articleTitle = fallbackTitle;
  let extractedText = "";
  try {
    const reader = new Readability(document);
    const parsed = reader.parse();
    if (parsed?.title?.trim()) articleTitle = parsed.title.trim();
    if (parsed?.textContent?.trim()) extractedText = parsed.textContent;
  } catch {
    // Fall back to body text
  }

  if (jsonLd.articleBody && jsonLd.articleBody.length > extractedText.length * 1.2) {
    extractedText = jsonLd.articleBody;
  }

  if (extractedText.trim().length < 120) {
    const mainEl =
      document.querySelector('main, [role="main"], article') || document.body;
    const bodyText = mainEl?.textContent || "";
    if (bodyText.trim().length > extractedText.trim().length) {
      extractedText = bodyText;
    }
  }

  const cleanText = extractedText
    .replace(/\r\n/g, "\n")
    .replace(/[ \t]+\n/g, "\n")
    .replace(/\n{3,}/g, "\n\n")
    .replace(/[ \t]{2,}/g, " ")
    .trim();

  const looksLikeJsShell =
    cleanText.length < 280 && JS_SHELL_MARKERS.test(html.slice(0, 40_000));

  return {
    title: articleTitle.slice(0, 240),
    content: cleanText,
    publishedDate,
    author: author?.slice(0, 120),
    looksLikeJsShell,
  };
}

/**
 * Selects the most query-relevant passages from a long web page while preserving
 * document reading order, maximizing factual density per token.
 */
export function extractRelevantPassages(
  fullText: string,
  queries: string[],
  maxChars = 3_200
): string {
  const clean = fullText.trim();
  if (!clean) return "";
  if (clean.length <= maxChars) return clean;

  const queryTerms = Array.from(
    new Set(queries.flatMap((q) => tokenizeSearchText(q)))
  );
  // Split into paragraphs; merge tiny lines and subdivide huge paragraphs
  const rawParas = clean
    .split(/\n{2,}/)
    .map((p) => p.replace(/\s+/g, " ").trim())
    .filter((p) => p.length >= 25);

  const chunks: string[] = [];
  for (const para of rawParas) {
    if (para.length <= 650) {
      chunks.push(para);
    } else {
      const sentences = para.split(/(?<=[.!?。！？])\s+/);
      let buf = "";
      for (const s of sentences) {
        if (buf.length + s.length + 1 > 600 && buf.length >= 160) {
          chunks.push(buf.trim());
          buf = s;
        } else {
          buf = buf ? `${buf} ${s}` : s;
        }
      }
      if (buf.trim()) chunks.push(buf.trim());
    }
  }

  if (chunks.length === 0) return clean.slice(0, maxChars);

  const scored = chunks.map((text, idx) => {
    const lower = text.toLowerCase();
    let hits = 0;
    let uniqueHits = 0;
    for (const term of queryTerms) {
      if (lower.includes(term)) {
        uniqueHits++;
        // Count up to 3 occurrences per term
        let pos = 0;
        let count = 0;
        while ((pos = lower.indexOf(term, pos)) !== -1 && count < 3) {
          count++;
          pos += term.length;
        }
        hits += count;
      }
    }
    const termCoverage =
      queryTerms.length > 0 ? uniqueHits / queryTerms.length : 0;
    const tfScore = hits / Math.sqrt(Math.max(40, text.length));
    const leadBonus = idx === 0 ? 0.35 : idx === 1 ? 0.15 : 0;
    const factBonus = /\b\d{4}\b|\d+%|\$\d+|\d+\.\d+/.test(text) ? 0.08 : 0;
    const score = termCoverage * 1.4 + tfScore * 2.5 + leadBonus + factBonus;
    return { idx, text, score };
  });

  scored.sort((a, b) => b.score - a.score);
  const picked: Array<{ idx: number; text: string }> = [];
  let usedChars = 0;
  for (const item of scored) {
    if (usedChars + item.text.length + 6 > maxChars) {
      if (picked.length === 0) {
        picked.push({ idx: item.idx, text: item.text.slice(0, maxChars) });
      }
      continue;
    }
    picked.push({ idx: item.idx, text: item.text });
    usedChars += item.text.length + 6;
    if (usedChars >= maxChars * 0.92) break;
  }

  picked.sort((a, b) => a.idx - b.idx);
  return picked.map((p) => p.text).join("\n\n").slice(0, maxChars);
}

async function extractRemotePdfText(buffer: Buffer): Promise<string> {
  const pdf = await getDocumentProxy(new Uint8Array(buffer));
  try {
    const total = Math.min(pdf.numPages || 1, MAX_PDF_PAGES_TO_READ);
    const { text } = await extractText(pdf, { mergePages: false });
    const pages = Array.isArray(text) ? text.slice(0, total) : [String(text || "")];
    return pages
      .map((p) => String(p || "").replace(/\s+/g, " ").trim())
      .filter(Boolean)
      .join("\n\n");
  } finally {
    const destroyable = pdf as { destroy?: () => Promise<void> };
    if (typeof destroyable.destroy === "function") {
      await destroyable.destroy().catch(() => {});
    }
  }
}

function pickExcerpt(text: string, queries: string[] | undefined, maxChars: number): string {
  return queries && queries.length > 0
    ? extractRelevantPassages(text, queries, maxChars)
    : text.slice(0, maxChars);
}

async function buildHtmlPageResult(args: {
  rawUrl: string;
  finalUrl: URL;
  rawText: string;
  headers: Headers;
  locale: "vi" | "en";
  queries?: string[];
  maxChars: number;
  enablePlaywrightFallback?: boolean;
  signal?: AbortSignal;
}): Promise<ExtractedPageContent> {
  let extracted = extractHtmlContent(args.rawText, args.finalUrl.toString());
  let readStatus: WebReadStatus = "full";

  if (extracted.looksLikeJsShell && args.enablePlaywrightFallback) {
    const renderedHtml = await renderSpaPageSafely({
      url: args.finalUrl,
      initialHtml: args.rawText,
      headers: args.headers,
      locale: args.locale,
      signal: args.signal,
    });
    if (renderedHtml) {
      const rendered = extractHtmlContent(renderedHtml, args.finalUrl.toString());
      if (rendered.content.length > extracted.content.length + 120) {
        extracted = rendered;
        readStatus = "playwright";
      }
    }
  }

  const fullStored = extracted.content.slice(0, 24_000);
  const result: ExtractedPageContent = {
    url: args.rawUrl,
    finalUrl: args.finalUrl.toString(),
    ok: fullStored.length >= 60,
    title: extracted.title,
    content: fullStored,
    excerpt: pickExcerpt(fullStored, args.queries, args.maxChars),
    publishedDate: extracted.publishedDate,
    author: extracted.author,
    readStatus: fullStored.length >= 60 ? readStatus : "snippet",
    charCount: fullStored.length,
    error: fullStored.length < 60 ? "Page returned minimal readable text" : undefined,
  };
  if (result.ok) extractedPageCache.set(args.rawUrl, result);
  return result;
}

export async function fetchAndExtractPage(
  rawUrl: string,
  opts: {
    locale: "vi" | "en";
    queries?: string[];
    maxChars?: number;
    enablePlaywrightFallback?: boolean;
    timeoutMs?: number;
    signal?: AbortSignal;
  }
): Promise<ExtractedPageContent> {
  const maxChars = opts.maxChars ?? 3_400;
  const cached = extractedPageCache.get(rawUrl);
  if (cached) {
    return { ...cached, excerpt: pickExcerpt(cached.content, opts.queries, maxChars) };
  }

  const timeout = AbortSignal.timeout(opts.timeoutMs ?? 11_000);
  const signal = opts.signal ? AbortSignal.any([opts.signal, timeout]) : timeout;

  try {
    const isPdfHint = /\.pdf(\?|$)/i.test(rawUrl);
    const { response, url: finalUrl } = await fetchExternalFollowingSafeRedirects(
      rawUrl,
      {
        headers: {
          "User-Agent":
            "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36",
          Accept:
            "text/html,application/xhtml+xml,application/pdf,text/plain,application/json;q=0.9,*/*;q=0.8",
          "Accept-Language":
            opts.locale === "vi" ? "vi-VN,vi;q=0.9,en;q=0.8" : "en-US,en;q=0.9",
        },
        signal,
        maxResponseBytes: isPdfHint ? MAX_PDF_BYTES : MAX_HTML_BYTES,
      },
      4
    );

    if (!response.ok) {
      return {
        url: rawUrl,
        finalUrl: finalUrl.toString(),
        ok: false,
        title: finalUrl.hostname,
        content: "",
        excerpt: "",
        readStatus: "snippet",
        charCount: 0,
        error: `HTTP ${response.status} ${response.statusText}`,
      };
    }

    const contentType = (response.headers.get("content-type") || "").toLowerCase();

    // 1. Remote PDF extraction (e.g. arXiv / government / technical PDFs)
    if (contentType.includes("application/pdf") || /\.pdf(\?|$)/i.test(finalUrl.pathname)) {
      const buf = Buffer.from(await response.arrayBuffer());
      const pdfText = await extractRemotePdfText(buf);
      const result: ExtractedPageContent = {
        url: rawUrl,
        finalUrl: finalUrl.toString(),
        ok: pdfText.length > 0,
        title: decodeURIComponent(
          finalUrl.pathname.split("/").pop() || finalUrl.hostname
        ),
        content: pdfText.slice(0, 24_000),
        excerpt: pickExcerpt(pdfText, opts.queries, maxChars),
        readStatus: "pdf",
        charCount: pdfText.length,
        error: pdfText.length === 0 ? "Empty PDF text layer" : undefined,
      };
      if (result.ok) extractedPageCache.set(rawUrl, result);
      return result;
    }

    const rawText = await response.text();

    // 2. HTML extraction (+ optional safe Playwright SPA fallback)
    if (contentType.includes("text/html") || rawText.trimStart().startsWith("<")) {
      return await buildHtmlPageResult({
        rawUrl,
        finalUrl,
        rawText,
        headers: response.headers,
        locale: opts.locale,
        queries: opts.queries,
        maxChars,
        enablePlaywrightFallback: opts.enablePlaywrightFallback,
        signal: opts.signal,
      });
    }

    // 3. Plain text / Markdown / JSON
    const cleanPlain = rawText.trim().slice(0, 24_000);
    const result: ExtractedPageContent = {
      url: rawUrl,
      finalUrl: finalUrl.toString(),
      ok: cleanPlain.length > 0,
      title: finalUrl.hostname,
      content: cleanPlain,
      excerpt: pickExcerpt(cleanPlain, opts.queries, maxChars),
      readStatus: "full",
      charCount: cleanPlain.length,
    };
    if (result.ok) extractedPageCache.set(rawUrl, result);
    return result;
  } catch (err) {
    return {
      url: rawUrl,
      finalUrl: rawUrl,
      ok: false,
      title: rawUrl,
      content: "",
      excerpt: "",
      readStatus: "snippet",
      charCount: 0,
      error: err instanceof Error ? err.message : "Failed to fetch page",
    };
  }
}
