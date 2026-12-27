import { Readability } from "@mozilla/readability";
import { parseHTML } from "linkedom";
import type { WebArchetype, WebExtractorPlugin } from "@/core";
import { prepareWebPage } from "../../web-page";
import {
  extractDomain,
  plainTextToHtml,
  safeExternalUrl,
  type ExtractedWebPayload,
  type StructuredWebItem,
  type WebExtractContext,
} from "../types";

interface JsonLdDetection {
  kind?: WebArchetype;
  title?: string;
  author?: string;
  publishedAt?: string;
  items?: StructuredWebItem[];
}

function asString(v: unknown): string {
  return typeof v === "string" ? v.trim() : "";
}

function readAuthorName(a: unknown): string {
  if (!a) return "";
  if (typeof a === "string") return a.trim();
  if (Array.isArray(a)) return a.map(readAuthorName).filter(Boolean).join(", ");
  if (typeof a === "object" && "name" in a) return asString((a as { name?: unknown }).name);
  return "";
}

function asRecord(v: unknown): Record<string, unknown> | null {
  return v && typeof v === "object" ? (v as Record<string, unknown>) : null;
}

function buildQaJsonLd(node: Record<string, unknown>, maxComments: number): JsonLdDetection {
  const items: StructuredWebItem[] = [
    {
      id: "ld-q",
      role: "op",
      depth: 0,
      author: readAuthorName(node.author) || undefined,
      isOp: true,
      timestamp: asString(node.dateCreated || node.datePublished) || undefined,
      score: typeof node.upvoteCount === "number" ? node.upvoteCount : undefined,
      html: plainTextToHtml(asString(node.text)),
    },
  ];
  const accepted = asRecord(node.acceptedAnswer);
  if (accepted?.text) {
    items.push({
      id: "ld-accepted",
      role: "accepted_answer",
      depth: 0,
      author: readAuthorName(accepted.author) || undefined,
      authorBadge: "Accepted",
      score: typeof accepted.upvoteCount === "number" ? accepted.upvoteCount : undefined,
      html: plainTextToHtml(asString(accepted.text)),
    });
  }
  const suggested = Array.isArray(node.suggestedAnswer) ? node.suggestedAnswer : [];
  for (const rawAns of suggested.slice(0, maxComments)) {
    const ans = asRecord(rawAns);
    if (!ans?.text) continue;
    items.push({
      id: `ld-a-${items.length}`,
      role: "answer",
      depth: 0,
      author: readAuthorName(ans.author) || undefined,
      score: typeof ans.upvoteCount === "number" ? ans.upvoteCount : undefined,
      html: plainTextToHtml(asString(ans.text)),
    });
  }
  return {
    kind: "qa",
    title: asString(node.name || node.headline),
    author: readAuthorName(node.author),
    publishedAt: asString(node.datePublished || node.dateCreated) || undefined,
    items,
  };
}

function buildForumJsonLd(
  node: Record<string, unknown>,
  maxComments: number
): JsonLdDetection | null {
  const opAuthor = readAuthorName(node.author);
  const items: StructuredWebItem[] = [
    {
      id: "ld-op",
      role: "op",
      depth: 0,
      author: opAuthor || undefined,
      isOp: true,
      timestamp: asString(node.datePublished) || undefined,
      html: plainTextToHtml(asString(node.text || node.articleBody)),
    },
  ];
  const comments = Array.isArray(node.comment) ? node.comment : [];
  for (const rawComment of comments.slice(0, maxComments)) {
    const c = asRecord(rawComment);
    const txt = asString(c?.text);
    if (!c || !txt) continue;
    const cAuthor = readAuthorName(c.author);
    items.push({
      id: `ld-c-${items.length}`,
      role: "comment",
      depth: 0,
      author: cAuthor || undefined,
      isOp: Boolean(opAuthor && cAuthor === opAuthor),
      timestamp: asString(c.datePublished) || undefined,
      html: plainTextToHtml(txt),
    });
  }
  if (items.length <= 1) return null;
  return {
    kind: "forum",
    title: asString(node.headline || node.name),
    author: opAuthor,
    publishedAt: asString(node.datePublished) || undefined,
    items,
  };
}

function inspectJsonLdNode(
  node: Record<string, unknown>,
  maxComments: number,
  out: JsonLdDetection
): JsonLdDetection | null {
  const rawType = node["@type"];
  const typeVal = Array.isArray(rawType) ? rawType.join(" ") : String(rawType || "");

  if (/QAPage|Question/i.test(typeVal) && node.text) {
    return buildQaJsonLd(node, maxComments);
  }
  if (/DiscussionForumPosting/i.test(typeVal) && (node.text || node.articleBody)) {
    const forum = buildForumJsonLd(node, maxComments);
    if (forum) return forum;
  }
  if (/SocialMediaPosting/i.test(typeVal)) {
    out.kind = out.kind || "social";
  } else if (/TechArticle|APIReference/i.test(typeVal)) {
    out.kind = out.kind || "docs";
  }
  if (!out.publishedAt) {
    out.publishedAt = asString(node.datePublished || node.dateCreated) || undefined;
  }
  return null;
}

function inspectJsonLd(document: Document, maxComments: number): JsonLdDetection {
  const out: JsonLdDetection = {};
  for (const script of Array.from(document.querySelectorAll('script[type="application/ld+json"]'))) {
    try {
      const raw: unknown = JSON.parse(script.textContent || "");
      const list = Array.isArray(raw) ? raw : [raw];
      for (const rawEntry of list) {
        const entry = asRecord(rawEntry);
        const graph = Array.isArray(entry?.["@graph"]) ? entry["@graph"] : [];
        for (const candidate of [entry, entry?.mainEntity, ...graph]) {
          const node = asRecord(candidate);
          if (!node) continue;
          const match = inspectJsonLdNode(node, maxComments, out);
          if (match) return match;
        }
      }
    } catch {
      // ignore malformed json-ld
    }
  }
  return out;
}

function readDocumentMeta(document: Document, url: string) {
  const domain = extractDomain(url);
  const meta = (sel: string) => document.querySelector(sel)?.getAttribute("content")?.trim() || "";
  const siteName = meta('meta[property="og:site_name"]') || domain;
  const coverImage =
    safeExternalUrl(meta('meta[property="og:image"]') || meta('meta[name="twitter:image"]'), url) ||
    undefined;
  const publishedAt =
    meta('meta[property="article:published_time"]') ||
    meta('meta[name="pubdate"]') ||
    document.querySelector("time[datetime]")?.getAttribute("datetime") ||
    undefined;
  const excerpt = meta('meta[property="og:description"]') || meta('meta[name="description"]') || undefined;
  const canonicalUrl =
    safeExternalUrl(document.querySelector('link[rel="canonical"]')?.getAttribute("href"), url) || url;

  return { domain, meta, siteName, coverImage, publishedAt, excerpt, canonicalUrl };
}

function extractReadabilityFallback(
  document: Document,
  initialTitle: string,
  initialAuthor: string
): { title: string; author: string; articleHtml: string } {
  let title = initialTitle;
  let author = initialAuthor;
  let articleHtml = "";
  try {
    const readableDoc = document.cloneNode(true) as unknown as Document;
    for (const el of Array.from(readableDoc.querySelectorAll("div.mermaid"))) {
      const pre = readableDoc.createElement("pre");
      pre.setAttribute("class", "mermaid");
      pre.textContent = el.textContent || "";
      el.replaceWith(pre);
    }
    const parsed = new Readability(readableDoc, { keepClasses: true }).parse();
    if (parsed) {
      if (parsed.title) title = parsed.title.trim();
      if (parsed.byline && !author) author = parsed.byline.trim();
      articleHtml = parsed.content || "";
    }
  } catch {
    // fallback below
  }
  return { title, author, articleHtml };
}

function resolveArticleRelativeUrls(articleHtml: string, baseUrl: string): string {
  const { document: bodyDoc } = parseHTML(`<div id="r">${articleHtml}</div>`);
  const root = bodyDoc.getElementById("r");
  if (!root) return articleHtml;

  for (const el of Array.from(root.querySelectorAll("a[href], img[src]"))) {
    const attr = el.tagName.toLowerCase() === "a" ? "href" : "src";
    const rel = el.getAttribute(attr)?.trim();
    if (!rel || /^(?:#|data:|mailto:|https?:)/i.test(rel)) continue;
    const resolved = safeExternalUrl(rel, baseUrl);
    if (resolved) el.setAttribute(attr, resolved);
    else el.removeAttribute(attr);
  }
  return root.innerHTML;
}

export const genericWebExtractorPlugin: WebExtractorPlugin<
  WebExtractContext,
  ExtractedWebPayload
> = {
  id: "web.generic",
  platforms: ["generic"],
  order: 999,
  matches: () => true,
  extractFromHtml: async (html, url, ctx) => {
    const fragment = url && !/<(?:html|body)\b/i.test(html);
    const { document } = parseHTML(fragment ? `<html><body>${html}</body></html>` : html);
    const { domain, meta, siteName, coverImage, publishedAt, excerpt, canonicalUrl } =
      readDocumentMeta(document, url);

    const ld = inspectJsonLd(document, ctx.maxComments);
    if (ld.items && ld.items.length > 0) {
      return {
        kind: ld.kind || "forum",
        platform: "generic",
        title:
          ld.title ||
          meta('meta[property="og:title"]') ||
          document.querySelector("title")?.textContent?.trim() ||
          siteName,
        author: ld.author || meta('meta[name="author"]'),
        siteName,
        domain,
        canonicalUrl,
        coverImage,
        publishedAt: ld.publishedAt || publishedAt,
        excerpt,
        items: ld.items,
        stats: { comments: Math.max(0, ld.items.length - 1) },
        suggestedTags: [ld.kind === "qa" ? "qa" : "forum"],
      };
    }

    // Use PageWise's battle-tested prepareWebPage + Readability pipeline
    const prepared = prepareWebPage(document, url);
    let title = prepared.title || siteName || "Web Article";
    let author = prepared.author || "";
    let articleHtml = prepared.primary?.textContent?.trim() ? prepared.primary.innerHTML : "";

    if (!articleHtml) {
      const readable = extractReadabilityFallback(document, title, author);
      title = readable.title;
      author = readable.author;
      articleHtml = readable.articleHtml;
    }

    if (!articleHtml) {
      articleHtml = document.body?.innerHTML || "";
    }

    // Resolve relative links/images against base before returning
    articleHtml = resolveArticleRelativeUrls(articleHtml, prepared.base || url);

    const isDocs =
      ld.kind === "docs" ||
      /^docs\.|wiki\./i.test(domain) ||
      /\/(docs|documentation|reference|guide)\//i.test(url);

    return {
      kind: ld.kind || (isDocs ? "docs" : "article"),
      platform: "generic",
      title,
      author,
      siteName,
      domain,
      canonicalUrl,
      coverImage,
      publishedAt,
      excerpt,
      articleHtml,
      suggestedTags: [],
    };
  },
};
