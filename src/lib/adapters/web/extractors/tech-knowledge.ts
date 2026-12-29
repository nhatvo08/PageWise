import { parseHTML } from "linkedom";
import { marked } from "marked";
import type { WebExtractorPlugin } from "@/core";
import { prepareWebPage } from "../../web-page";
import {
  escapeHtml,
  extractDomain,
  safeExternalUrl,
  type ExtractedWebPayload,
  type StructuredWebItem,
  type WebExtractContext,
} from "../types";

const GITHUB_RE = /(^|\.)github\.com$/i;
const ARXIV_RE = /(^|\.)arxiv\.org$/i;
const WIKI_RE = /(^|\.)wikipedia\.org$/i;
const NOTION_RE = /(^|\.)notion\.site$/i;
const DOC_PLATFORM_RE =
  /(^|\.)(substack\.com|medium\.com|dev\.to|hashnode\.dev|readthedocs\.io|developer\.mozilla\.org|docs\.github\.com)$/i;

function markdownToHtml(md: string): string {
  const rendered = marked.parse(md || "", { async: false });
  return typeof rendered === "string" ? rendered : "";
}

async function fetchGitHubIssueOrPr(
  url: URL,
  ctx: WebExtractContext
): Promise<ExtractedWebPayload | null> {
  const m = /^\/([^/]+)\/([^/]+)\/(issues|pull)\/(\d+)/i.exec(url.pathname);
  if (!m) return null;
  const [, owner, repo, kindPath, num] = m;
  const headers = {
    Accept: "application/vnd.github+json",
    "User-Agent": "PageWise/1.0",
  };
  const issue = await ctx.fetchJson<{
    title?: string;
    body?: string;
    state?: string;
    created_at?: string;
    comments?: number;
    user?: { login?: string };
    labels?: Array<{ name?: string }>;
    reactions?: { total_count?: number };
  }>(`https://api.github.com/repos/${owner}/${repo}/issues/${num}`, headers);
  if (!issue?.title) return null;

  const comments =
    (await ctx.fetchJson<
      Array<{
        id: number;
        body?: string;
        created_at?: string;
        author_association?: string;
        user?: { login?: string };
        reactions?: { total_count?: number };
      }>
    >(
      `https://api.github.com/repos/${owner}/${repo}/issues/${num}/comments?per_page=${Math.min(100, ctx.maxComments)}`,
      headers
    )) || [];

  const opLogin = issue.user?.login || "";
  const labelTags = (issue.labels || [])
    .map((l) => l.name?.trim().toLowerCase() || "")
    .filter(Boolean)
    .slice(0, 4);

  const stateBadge = issue.state ? issue.state.toUpperCase() : undefined;
  const items: StructuredWebItem[] = [
    {
      id: `gh-${num}`,
      role: "op",
      depth: 0,
      author: opLogin ? `@${opLogin}` : undefined,
      authorBadge: stateBadge,
      isOp: true,
      timestamp: issue.created_at,
      score: issue.reactions?.total_count,
      html: markdownToHtml(issue.body || "") || `<p>${escapeHtml(issue.title)}</p>`,
    },
  ];

  for (const c of comments.slice(0, ctx.maxComments)) {
    if (!c.body?.trim()) continue;
    const login = c.user?.login || "";
    const isOp = Boolean(opLogin && login === opLogin);
    const badge = isOp
      ? "OP"
      : c.author_association && !["NONE", "FIRST_TIME_CONTRIBUTOR"].includes(c.author_association)
        ? c.author_association
        : undefined;
    items.push({
      id: String(c.id),
      role: "comment",
      depth: 0,
      author: login ? `@${login}` : undefined,
      authorBadge: badge,
      isOp,
      timestamp: c.created_at,
      score: c.reactions?.total_count,
      html: markdownToHtml(c.body),
    });
  }

  return {
    kind: "forum",
    platform: "github",
    title: `${issue.title} (#${num})`,
    author: opLogin ? `@${opLogin}` : "",
    siteName: `GitHub · ${owner}/${repo}`,
    domain: "github.com",
    canonicalUrl: `https://github.com/${owner}/${repo}/${kindPath}/${num}`,
    publishedAt: issue.created_at,
    groupName: `${owner}/${repo}`,
    items,
    stats: {
      likes: issue.reactions?.total_count,
      comments: issue.comments ?? Math.max(0, items.length - 1),
    },
    suggestedTags: Array.from(new Set(["github", kindPath === "pull" ? "pr" : "issue", ...labelTags])),
  };
}

function extractGitHubFromHtml(html: string, url: string, maxComments: number): ExtractedWebPayload | null {
  const { document } = parseHTML(html);
  // Repo README / Docs page
  const readme = document.querySelector("article.markdown-body");
  const timeline = Array.from(document.querySelectorAll(".timeline-comment"));

  if (timeline.length > 0) {
    const title =
      document.querySelector(".js-issue-title, h1 bdi, h1")?.textContent?.trim() || "GitHub Discussion";
    const items: StructuredWebItem[] = [];
    let opAuthor = "";
    for (let i = 0; i < timeline.length && items.length <= maxComments; i++) {
      const box = timeline[i];
      const body = box.querySelector(".comment-body")?.innerHTML?.trim();
      if (!body) continue;
      const author = box.querySelector(".author")?.textContent?.trim() || "";
      if (i === 0 && author) opAuthor = author;
      items.push({
        id: box.getAttribute("id") || `gh-c-${i}`,
        role: i === 0 ? "op" : "comment",
        depth: 0,
        author: author || undefined,
        isOp: i === 0 || (Boolean(opAuthor) && author === opAuthor),
        timestamp: box.querySelector("relative-time, time")?.getAttribute("datetime") || undefined,
        html: body,
      });
    }
    if (items.length > 0) {
      return {
        kind: "forum",
        platform: "github",
        title,
        author: opAuthor,
        siteName: "GitHub",
        domain: "github.com",
        canonicalUrl: url,
        items,
        stats: { comments: Math.max(0, items.length - 1) },
        suggestedTags: ["github", "forum"],
      };
    }
  }

  if (readme?.innerHTML?.trim()) {
    const title =
      document.querySelector('meta[property="og:title"]')?.getAttribute("content")?.trim() ||
      document.querySelector("title")?.textContent?.trim() ||
      "GitHub Repository";
    return {
      kind: "docs",
      platform: "github",
      title,
      siteName: "GitHub",
      domain: "github.com",
      canonicalUrl: url,
      articleHtml: readme.innerHTML,
      suggestedTags: ["github", "docs"],
    };
  }
  return null;
}

function extractArxivFromHtml(html: string, url: string): ExtractedWebPayload | null {
  const { document } = parseHTML(html);
  const absId = /\/abs\/([0-9]+\.[0-9]+(?:v\d+)?|[a-z-]+\/[0-9]+)/i.exec(url)?.[1];
  const title = (
    document.querySelector("h1.title")?.textContent?.replace(/^Title:\s*/i, "").trim() ||
    document.querySelector('meta[name="citation_title"]')?.getAttribute("content")?.trim() ||
    document.querySelector("title")?.textContent?.trim() ||
    ""
  );
  const abstractText = (
    document.querySelector("blockquote.abstract")?.textContent?.replace(/^Abstract:\s*/i, "").trim() ||
    document.querySelector('meta[name="citation_abstract"]')?.getAttribute("content")?.trim() ||
    ""
  );
  if (!title && !abstractText) return null;

  const authors = Array.from(document.querySelectorAll('.authors a, meta[name="citation_author"]'))
    .map((el) => el.getAttribute("content")?.trim() || el.textContent?.trim() || "")
    .filter(Boolean);
  const uniqueAuthors = Array.from(new Set(authors)).slice(0, 12);
  const subjects = document.querySelector(".tablecell.subjects")?.textContent?.trim() || "";
  const publishedAt =
    document.querySelector('meta[name="citation_date"]')?.getAttribute("content")?.trim() ||
    document.querySelector(".dateline")?.textContent?.trim() ||
    undefined;
  const pdfUrl =
    safeExternalUrl(
      document.querySelector('meta[name="citation_pdf_url"]')?.getAttribute("content") ||
        (absId ? `https://arxiv.org/pdf/${absId}.pdf` : ""),
      url
    ) || "";

  const htmlParts: string[] = [
    `<h1>${escapeHtml(title)}</h1>`,
    uniqueAuthors.length > 0 ? `<p><strong>Authors:</strong> ${escapeHtml(uniqueAuthors.join(", "))}</p>` : "",
    subjects ? `<p><strong>Subjects:</strong> ${escapeHtml(subjects)}</p>` : "",
    pdfUrl
      ? `<p><a href="${escapeHtml(pdfUrl)}" target="_blank" rel="noopener noreferrer">Download / Open Full PDF (${escapeHtml(absId || "arXiv")})</a></p>`
      : "",
    abstractText ? `<h2>Abstract</h2><p>${escapeHtml(abstractText)}</p>` : "",
  ].filter(Boolean);

  return {
    kind: "docs",
    platform: "arxiv",
    title: title || `arXiv:${absId || "Paper"}`,
    author: uniqueAuthors.join(", "),
    siteName: "arXiv",
    domain: "arxiv.org",
    canonicalUrl: absId ? `https://arxiv.org/abs/${absId}` : url,
    publishedAt,
    excerpt: abstractText.slice(0, 260) || undefined,
    articleHtml: htmlParts.join("\n"),
    suggestedTags: ["arxiv", "paper", "research"],
  };
}

export const techKnowledgeExtractorPlugin: WebExtractorPlugin<
  WebExtractContext,
  ExtractedWebPayload
> = {
  id: "web.tech.knowledge",
  platforms: ["github", "arxiv", "wikipedia", "notion", "substack", "medium", "devto"],
  order: 25,
  matches: (url, htmlHint) => {
    try {
      const host = new URL(url).hostname;
      if (
        GITHUB_RE.test(host) ||
        ARXIV_RE.test(host) ||
        WIKI_RE.test(host) ||
        NOTION_RE.test(host) ||
        DOC_PLATFORM_RE.test(host)
      ) {
        return true;
      }
      if (/^docs\./i.test(host)) return true;
    } catch {
      // ignore
    }
    return Boolean(htmlHint && /mw-parser-output|substackcdn\.com|dev-to-uploads/i.test(htmlHint.slice(0, 12000)));
  },
  fetchStructured: async (url, ctx) => {
    if (/^github\.com$/i.test(url.hostname)) {
      return fetchGitHubIssueOrPr(url, ctx);
    }
    return null;
  },
  extractFromHtml: async (html, url, ctx) => {
    const domain = extractDomain(url);
    if (ARXIV_RE.test(domain) && /\/abs\//i.test(url)) {
      return extractArxivFromHtml(html, url);
    }
    if (GITHUB_RE.test(domain)) {
      const gh = extractGitHubFromHtml(html, url, ctx.maxComments);
      if (gh) return gh;
    }

    const { document } = parseHTML(html);
    const meta = (sel: string) => document.querySelector(sel)?.getAttribute("content")?.trim() || "";
    const coverImage = safeExternalUrl(meta('meta[property="og:image"]'), url) || undefined;
    const publishedAt =
      meta('meta[property="article:published_time"]') ||
      document.querySelector("time")?.getAttribute("datetime") ||
      undefined;
    const siteName = meta('meta[property="og:site_name"]') || domain;
    const prepared = prepareWebPage(document, url);
    const bodyHtml = prepared.primary?.innerHTML?.trim() || "";
    if (!bodyHtml) return null;

    if (NOTION_RE.test(domain)) {
      return {
        kind: "docs",
        platform: "notion",
        title: prepared.title || siteName || "Notion Page",
        author: prepared.author || "",
        siteName: "Notion",
        domain,
        canonicalUrl: url,
        coverImage,
        publishedAt,
        articleHtml: bodyHtml,
        suggestedTags: ["notion", "docs"],
      };
    }

    if (WIKI_RE.test(domain) || Boolean(document.querySelector(".mw-parser-output"))) {
      return {
        kind: "docs",
        platform: "wikipedia",
        title: prepared.title || "Wikipedia",
        author: "Wikipedia",
        siteName: siteName || "Wikipedia",
        domain,
        canonicalUrl: url,
        coverImage,
        articleHtml: bodyHtml,
        suggestedTags: ["wikipedia", "docs"],
      };
    }

    const isSubstack = domain.includes("substack.com") || /substackcdn/i.test(html.slice(0, 8000));
    const isMedium = domain.includes("medium.com");
    const isDevTo = domain.includes("dev.to");
    const isDocs =
      /^docs\.|developer\.mozilla\.org|readthedocs\.io/i.test(domain) ||
      /\/docs\//i.test(url);

    const platform = isSubstack
      ? "substack"
      : isMedium
        ? "medium"
        : isDevTo
          ? "devto"
          : "generic";

    return {
      kind: isDocs ? "docs" : "article",
      platform,
      title: prepared.title || siteName || "Article",
      author: prepared.author || "",
      siteName,
      domain,
      canonicalUrl: url,
      coverImage,
      publishedAt,
      excerpt: meta('meta[property="og:description"]') || meta('meta[name="description"]') || undefined,
      articleHtml: bodyHtml,
      suggestedTags: Array.from(
        new Set([platform !== "generic" ? platform : "", isDocs ? "docs" : "article"].filter(Boolean))
      ),
    };
  },
};
