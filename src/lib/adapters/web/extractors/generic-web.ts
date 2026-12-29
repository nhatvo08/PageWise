import { Readability } from "@mozilla/readability";
import { parseHTML } from "linkedom";
import type { WebArchetype, WebExtractorPlugin, WebMediaItem } from "@/core";
import { prepareWebPage } from "../../web-page";
import {
  escapeHtml,
  extractDomain,
  plainTextToHtml,
  safeExternalUrl,
  type ExtractedWebPayload,
  type StructuredWebItem,
  type WebExtractContext,
} from "../types";
import { extractMediaFromDocument } from "../video-embed-utils";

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

function tryExtractRssOrAtomFeed(raw: string, url: string): ExtractedWebPayload | null {
  const head = raw.slice(0, 1200).trim();
  if (!/<(?:rss|feed|rdf:RDF)\b/i.test(head)) return null;
  const itemMatches = Array.from(raw.matchAll(/<(?:item|entry)\b[^>]*>([\s\S]*?)<\/(?:item|entry)>/gi));
  if (itemMatches.length === 0) return null;

  const stripCdata = (s: string) => s.replace(/^<!\[CDATA\[([\s\S]*?)\]\]>$/, "$1").trim();
  const readTag = (xml: string, tag: string) => {
    const m = new RegExp(`<${tag}\\b[^>]*>([\\s\\S]*?)<\\/${tag}>`, "i").exec(xml);
    return m?.[1] ? stripCdata(m[1]) : "";
  };

  const feedTitle = readTag(raw.slice(0, 4000), "title") || extractDomain(url);
  const parts: string[] = [];
  for (const [, block] of itemMatches.slice(0, 30)) {
    const itemTitle = readTag(block, "title");
    const linkMatch =
      /<link\b[^>]*href=["']([^"']+)["'][^>]*\/?>/i.exec(block)?.[1] || readTag(block, "link");
    const safeLink = safeExternalUrl(linkMatch, url);
    const body =
      readTag(block, "content:encoded") ||
      readTag(block, "content") ||
      readTag(block, "description") ||
      readTag(block, "summary");
    const pubDate = readTag(block, "pubDate") || readTag(block, "published") || readTag(block, "updated");
    if (!itemTitle && !body) continue;
    const heading = safeLink
      ? `<h2><a href="${escapeHtml(safeLink)}" target="_blank" rel="noopener noreferrer">${escapeHtml(itemTitle || safeLink)}</a></h2>`
      : `<h2>${escapeHtml(itemTitle)}</h2>`;
    const dateLine = pubDate ? `<p><small>${escapeHtml(pubDate)}</small></p>` : "";
    const bodyHtml = /<[a-z][\s\S]*>/i.test(body) ? body : plainTextToHtml(body);
    parts.push(`${heading}${dateLine}${bodyHtml}`);
  }
  if (parts.length === 0) return null;
  const domain = extractDomain(url);
  return {
    kind: "article",
    platform: "generic",
    title: feedTitle,
    siteName: domain,
    domain,
    canonicalUrl: url,
    articleHtml: parts.join("\n<hr/>\n"),
    suggestedTags: ["rss", "feed"],
  };
}

function collectExtraGalleryImages(
  articleHtml: string,
  harvested: ReturnType<typeof extractMediaFromDocument>,
  url: string
): WebMediaItem[] | undefined {
  const { document } = parseHTML(`<div id="g">${articleHtml}</div>`);
  const root = document.getElementById("g");
  const items: WebMediaItem[] = [];
  const seen = new Set<string>();
  const add = (src: string, alt?: string) => {
    const resolved = safeExternalUrl(src, url);
    if (!resolved || seen.has(resolved)) return;
    if (/emoji|icon|avatar|pixel|tracker|1x1/i.test(resolved)) return;
    seen.add(resolved);
    items.push({ src: resolved, originalUrl: resolved, alt: alt || undefined });
  };

  if (root) {
    for (const img of Array.from(root.querySelectorAll("img"))) {
      const w = Number(img.getAttribute("width") || 0);
      const h = Number(img.getAttribute("height") || 0);
      if ((w > 0 && w < 80) || (h > 0 && h < 80)) continue;
      const src = img.getAttribute("src") || "";
      if (src) add(src, img.getAttribute("alt")?.trim());
    }
  }
  for (const u of harvested.ldImages) add(u);
  if (items.length === 0) {
    for (const u of harvested.ogImages) add(u);
  }
  return items.length >= 2 ? items.slice(0, 60) : undefined;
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
    const rss = tryExtractRssOrAtomFeed(html, url);
    if (rss) return rss;

    const fragment = url && !/<(?:html|body)\b/i.test(html);
    const { document } = parseHTML(fragment ? `<html><body>${html}</body></html>` : html);
    const { domain, meta, siteName, coverImage, publishedAt, excerpt, canonicalUrl } =
      readDocumentMeta(document, url);

    // Harvest embedded videos, audios, and metadata images BEFORE prepareWebPage strips iframes/scripts
    const harvested = extractMediaFromDocument(document, url);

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
        videos: harvested.videos.length > 0 ? harvested.videos : undefined,
        audios: harvested.audios.length > 0 ? harvested.audios : undefined,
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
    const gallery = collectExtraGalleryImages(articleHtml, harvested, prepared.base || url);

    const isDocs =
      ld.kind === "docs" ||
      /^docs\.|wiki\./i.test(domain) ||
      /\/(docs|documentation|reference|guide)\//i.test(url);
    const isMediaHeavy =
      harvested.videos.length > 0 && articleHtml.replace(/<[^>]+>/g, " ").trim().length < 240;

    return {
      kind: ld.kind || (isMediaHeavy ? "media" : isDocs ? "docs" : "article"),
      platform: "generic",
      title,
      author,
      siteName,
      domain,
      canonicalUrl,
      coverImage: coverImage || harvested.videos[0]?.poster || gallery?.[0]?.src,
      publishedAt,
      excerpt,
      articleHtml,
      videos: harvested.videos.length > 0 ? harvested.videos : undefined,
      audios: harvested.audios.length > 0 ? harvested.audios : undefined,
      gallery,
      suggestedTags: [],
    };
  },
};
