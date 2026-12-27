import { parseHTML } from "linkedom";
import type { WebExtractorPlugin } from "@/core";
import {
  extractDomain,
  plainTextToHtml,
  safeExternalUrl,
  type ExtractedWebPayload,
  type StructuredWebItem,
  type WebExtractContext,
} from "../types";

const X_HOST_RE = /(^|\.)(x\.com|twitter\.com)$/i;
const LINKEDIN_HOST_RE = /(^|\.)linkedin\.com$/i;
const THREADS_HOST_RE = /(^|\.)threads\.(net|com)$/i;

async function fetchXOembed(
  url: URL,
  ctx: WebExtractContext
): Promise<ExtractedWebPayload | null> {
  if (!/\/status\/\d+/i.test(url.pathname)) return null;
  const oembedUrl = `https://publish.twitter.com/oembed?omit_script=true&url=${encodeURIComponent(url.href)}`;
  const data = await ctx.fetchJson<{
    author_name?: string;
    author_url?: string;
    html?: string;
  }>(oembedUrl);
  if (!data?.html) return null;

  const { document } = parseHTML(data.html);
  const text = document.querySelector("blockquote p")?.textContent?.trim() || "";
  if (!text) return null;

  const author = data.author_name?.trim() || "";
  const handle = data.author_url ? `@${data.author_url.split("/").filter(Boolean).pop()}` : undefined;
  return {
    kind: "social",
    platform: "x",
    title: author ? `${author}: ${text.slice(0, 80)}` : text.slice(0, 90),
    author,
    siteName: "X (Twitter)",
    domain: "x.com",
    canonicalUrl: url.href,
    items: [
      {
        id: "x-op",
        role: "op",
        depth: 0,
        author: author || undefined,
        authorHandle: handle,
        isOp: true,
        html: data.html,
      },
    ],
    suggestedTags: ["x", "social"],
  };
}

function extractXFromHtml(html: string, url: string, maxComments: number): ExtractedWebPayload | null {
  const { document } = parseHTML(html);
  const tweets = Array.from(document.querySelectorAll('article[data-testid="tweet"], article'));
  const items: StructuredWebItem[] = [];
  let opAuthor = "";

  for (let i = 0; i < tweets.length && items.length <= maxComments; i++) {
    const tw = tweets[i];
    const bodyText =
      tw.querySelector('[data-testid="tweetText"]')?.textContent?.trim() ||
      tw.textContent?.trim() ||
      "";
    const imgs = Array.from(tw.querySelectorAll('img[src*="pbs.twimg.com/media"]'))
      .map((img) => safeExternalUrl(img.getAttribute("src"), url))
      .filter(Boolean);
    if (!bodyText && imgs.length === 0) continue;

    const author =
      tw.querySelector('[data-testid="User-Name"] span')?.textContent?.trim() || "";
    const timestamp = tw.querySelector("time")?.getAttribute("datetime") || undefined;
    if (i === 0 && author) opAuthor = author;
    const isOp = i === 0 || (Boolean(opAuthor) && author === opAuthor);

    items.push({
      id: `x-${i + 1}`,
      role: i === 0 ? "op" : isOp ? "comment" : "reply",
      depth: i === 0 || isOp ? 0 : 1,
      author: author || undefined,
      authorBadge: isOp && i > 0 ? "OP" : undefined,
      isOp,
      timestamp,
      html: `${plainTextToHtml(bodyText)}${imgs.map((s) => `<figure><img src="${s}" alt="X media" /></figure>`).join("")}`,
      mediaUrls: imgs.length > 0 ? imgs : undefined,
    });
  }

  if (items.length === 0) return null;
  const firstText = items[0].html.replace(/<[^>]+>/g, " ").replace(/\s+/g, " ").trim().slice(0, 80);
  return {
    kind: "social",
    platform: "x",
    title: opAuthor ? `${opAuthor}: ${firstText}` : firstText || "X Thread",
    author: opAuthor,
    siteName: "X (Twitter)",
    domain: "x.com",
    canonicalUrl: url,
    coverImage: items[0].mediaUrls?.[0],
    items,
    stats: { comments: Math.max(0, items.length - 1) },
    suggestedTags: ["x", "social"],
  };
}

function extractLinkedInOrThreadsFromHtml(
  html: string,
  url: string,
  platform: "linkedin" | "threads",
  maxComments: number
): ExtractedWebPayload | null {
  const { document } = parseHTML(html);
  const ogTitle = document.querySelector('meta[property="og:title"]')?.getAttribute("content")?.trim() || "";
  const ogDesc = document.querySelector('meta[property="og:description"]')?.getAttribute("content")?.trim() || "";
  const ogImage = safeExternalUrl(document.querySelector('meta[property="og:image"]')?.getAttribute("content"), url);

  const postNodes =
    platform === "linkedin"
      ? Array.from(document.querySelectorAll(".feed-shared-update-v2, article"))
      : Array.from(document.querySelectorAll('[data-pressable-container="true"], article'));

  const items: StructuredWebItem[] = [];
  let opAuthor = "";

  for (let i = 0; i < postNodes.length && items.length <= maxComments; i++) {
    const node = postNodes[i];
    const body =
      node.querySelector(".update-components-text, .feed-shared-text, [dir='auto']")?.textContent?.trim() ||
      "";
    if (!body || body.length < 10) continue;
    const author =
      node.querySelector(".update-components-actor__name, a[role='link'] span, h3")?.textContent?.trim() || "";
    if (i === 0 && author) opAuthor = author;
    items.push({
      id: `${platform}-${i + 1}`,
      role: i === 0 ? "op" : "comment",
      depth: 0,
      author: author || undefined,
      isOp: i === 0,
      html: plainTextToHtml(body),
    });
  }

  if (items.length === 0 && ogDesc.length >= 20) {
    items.push({
      id: `${platform}-op`,
      role: "op",
      depth: 0,
      html: `${plainTextToHtml(ogDesc)}${ogImage ? `<figure><img src="${ogImage}" alt="${platform}" /></figure>` : ""}`,
      mediaUrls: ogImage ? [ogImage] : undefined,
    });
  }

  if (items.length === 0) return null;
  return {
    kind: "social",
    platform,
    title: ogTitle || (opAuthor ? `${opAuthor} on ${platform}` : `${platform} post`),
    author: opAuthor,
    siteName: platform === "linkedin" ? "LinkedIn" : "Threads",
    domain: extractDomain(url),
    canonicalUrl: url,
    coverImage: ogImage || undefined,
    items,
    stats: { comments: Math.max(0, items.length - 1) },
    suggestedTags: [platform, "social"],
  };
}

export const otherSocialExtractorPlugin: WebExtractorPlugin<
  WebExtractContext,
  ExtractedWebPayload
> = {
  id: "web.social.other",
  platforms: ["x", "linkedin", "threads"],
  order: 30,
  matches: (url) => {
    try {
      const host = new URL(url).hostname;
      return X_HOST_RE.test(host) || LINKEDIN_HOST_RE.test(host) || THREADS_HOST_RE.test(host);
    } catch {
      return false;
    }
  },
  fetchStructured: async (url, ctx) => {
    if (X_HOST_RE.test(url.hostname)) return fetchXOembed(url, ctx);
    return null;
  },
  extractFromHtml: async (html, url, ctx) => {
    const host = extractDomain(url);
    if (X_HOST_RE.test(host)) return extractXFromHtml(html, url, ctx.maxComments);
    if (LINKEDIN_HOST_RE.test(host)) {
      return extractLinkedInOrThreadsFromHtml(html, url, "linkedin", ctx.maxComments);
    }
    if (THREADS_HOST_RE.test(host)) {
      return extractLinkedInOrThreadsFromHtml(html, url, "threads", ctx.maxComments);
    }
    return null;
  },
};
