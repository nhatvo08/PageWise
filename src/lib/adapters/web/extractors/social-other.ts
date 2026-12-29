import { parseHTML } from "linkedom";
import type { WebExtractorPlugin, WebMediaItem, WebVideoItem } from "@/core";
import {
  escapeHtml,
  extractDomain,
  extractHashtags,
  formatRichSocialHtml,
  plainTextToHtml,
  safeExternalUrl,
  type ExtractedWebPayload,
  type StructuredWebItem,
  type WebExtractContext,
} from "../types";
import { buildSafeEmbedFromUrl, extractMediaFromDocument } from "../video-embed-utils";
import { buildSocialMediaFigures, extractXFromHtml, fetchXStructured } from "./social-x";

const X_HOST_RE = /(^|\.)(x\.com|twitter\.com)$/i;
const LINKEDIN_HOST_RE = /(^|\.)linkedin\.com$/i;
const THREADS_HOST_RE = /(^|\.)threads\.(net|com)$/i;
const INSTAGRAM_HOST_RE = /(^|\.)instagram\.com$/i;
const TIKTOK_HOST_RE = /(^|\.)tiktok\.com$/i;

async function fetchTikTokOembed(
  url: URL,
  ctx: WebExtractContext
): Promise<ExtractedWebPayload | null> {
  const oembedUrl = `https://www.tiktok.com/oembed?url=${encodeURIComponent(url.href)}`;
  const data = await ctx.fetchJson<{
    title?: string;
    author_name?: string;
    author_unique_id?: string;
    thumbnail_url?: string;
    embed_product_id?: string;
  }>(oembedUrl);
  if (!data) return null;

  const videoId =
    data.embed_product_id || /\/video\/(\d{8,25})/.exec(url.pathname)?.[1] || "";
  const embedUrl = videoId ? `https://www.tiktok.com/embed/v2/${videoId}` : undefined;
  const poster = safeExternalUrl(data.thumbnail_url) || undefined;
  const title = data.title?.trim() || (data.author_name ? `TikTok by ${data.author_name}` : "TikTok Video");
  const author = data.author_name?.trim() || "";
  const handle = data.author_unique_id ? `@${data.author_unique_id}` : undefined;

  const videos: WebVideoItem[] = embedUrl
    ? [
        {
          kind: "embed",
          embedUrl,
          provider: "tiktok",
          poster,
          title,
          aspectRatio: "9:16",
          originalUrl: url.href,
        },
      ]
    : [];

  return {
    kind: "media",
    platform: "tiktok",
    title,
    author,
    siteName: "TikTok",
    domain: "tiktok.com",
    canonicalUrl: url.href,
    coverImage: poster,
    items: [
      {
        id: `tiktok-${videoId || "op"}`,
        role: "op",
        depth: 0,
        author: author || undefined,
        authorHandle: handle,
        isOp: true,
        html: formatRichSocialHtml(title),
        videos: videos.length > 0 ? videos : undefined,
        hashtags: extractHashtags(title),
      },
    ],
    suggestedTags: ["tiktok", "video"],
  };
}

function collectSocialNodeImages(node: Element, baseUrl: string): WebMediaItem[] {
  const items: WebMediaItem[] = [];
  const seen = new Set<string>();
  for (const img of Array.from(node.querySelectorAll("img"))) {
    const raw = img.getAttribute("data-src") || img.getAttribute("src") || "";
    const resolved = safeExternalUrl(raw, baseUrl);
    if (!resolved || seen.has(resolved)) continue;
    if (/emoji|avatar|profile-displayphoto-shrink_100|icon/i.test(resolved)) continue;
    const w = Number(img.getAttribute("width") || 0);
    const h = Number(img.getAttribute("height") || 0);
    if ((w > 0 && w < 80) || (h > 0 && h < 80)) continue;
    seen.add(resolved);
    items.push({
      src: resolved,
      originalUrl: resolved,
      alt: img.getAttribute("alt")?.trim() || undefined,
    });
  }
  return items;
}

function extractInstagramFromHtml(html: string, url: string): ExtractedWebPayload | null {
  const { document } = parseHTML(html);
  const harvested = extractMediaFromDocument(document, url);
  const ogTitle = document.querySelector('meta[property="og:title"]')?.getAttribute("content")?.trim() || "";
  const ogDesc = document.querySelector('meta[property="og:description"]')?.getAttribute("content")?.trim() || "";
  const embed = buildSafeEmbedFromUrl(url, { poster: harvested.ogImages[0], title: ogTitle || undefined });
  const videos = harvested.videos.length > 0 ? harvested.videos : embed ? [embed] : [];
  const images: WebMediaItem[] = Array.from(new Set([...harvested.ogImages, ...harvested.ldImages]))
    .slice(0, 20)
    .map((src) => ({ src, originalUrl: src }));

  const text = ogDesc || ogTitle;
  if (!text && images.length === 0 && videos.length === 0) return null;

  const isReel = /\/(?:reel|reels|tv)\//i.test(url);
  const authorMatch = /^([^:]+?)\s+on\s+Instagram/i.exec(ogTitle);
  const author = authorMatch?.[1]?.trim() || "";

  return {
    kind: isReel ? "media" : "social",
    platform: "instagram",
    title: ogTitle || "Instagram Post",
    author,
    siteName: "Instagram",
    domain: "instagram.com",
    canonicalUrl: url,
    coverImage: images[0]?.src,
    items: [
      {
        id: "ig-op",
        role: "op",
        depth: 0,
        author: author || undefined,
        isOp: true,
        html: `${formatRichSocialHtml(text)}\n${buildSocialMediaFigures(images, "Instagram media")}`.trim() || `<p>${escapeHtml(ogTitle || "Instagram")}</p>`,
        mediaUrls: images.length > 0 ? images.map((i) => i.src) : undefined,
        mediaItems: images.length > 0 ? images : undefined,
        videos: videos.length > 0 ? videos : undefined,
        hashtags: extractHashtags(text),
      },
    ],
    suggestedTags: Array.from(new Set(["instagram", isReel ? "video" : "social"])),
  };
}

function extractLinkedInOrThreadsFromHtml(
  html: string,
  url: string,
  platform: "linkedin" | "threads",
  maxComments: number
): ExtractedWebPayload | null {
  const { document } = parseHTML(html);
  const harvested = extractMediaFromDocument(document, url);
  const ogTitle = document.querySelector('meta[property="og:title"]')?.getAttribute("content")?.trim() || "";
  const ogDesc = document.querySelector('meta[property="og:description"]')?.getAttribute("content")?.trim() || "";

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
    const mediaItems = collectSocialNodeImages(node, url);
    if (!body && mediaItems.length === 0) continue;
    if (body.length < 10 && mediaItems.length === 0) continue;
    const author =
      node.querySelector(".update-components-actor__name, a[role='link'] span, h3")?.textContent?.trim() || "";
    if (i === 0 && author) opAuthor = author;
    const mediaUrls = mediaItems.map((m) => m.src);
    items.push({
      id: `${platform}-${i + 1}`,
      role: i === 0 ? "op" : "comment",
      depth: 0,
      author: author || undefined,
      isOp: i === 0,
      html: `${formatRichSocialHtml(body)}\n${buildSocialMediaFigures(mediaItems, `${platform} media`)}`.trim(),
      mediaUrls: mediaUrls.length > 0 ? mediaUrls : undefined,
      mediaItems: mediaItems.length > 0 ? mediaItems : undefined,
      videos: i === 0 && harvested.videos.length > 0 ? harvested.videos : undefined,
      hashtags: extractHashtags(body),
    });
  }

  if (items.length === 0 && (ogDesc.length >= 20 || harvested.ogImages.length > 0 || harvested.videos.length > 0)) {
    const ogItems: WebMediaItem[] = harvested.ogImages.map((src) => ({ src, originalUrl: src }));
    items.push({
      id: `${platform}-op`,
      role: "op",
      depth: 0,
      html: `${plainTextToHtml(ogDesc)}\n${buildSocialMediaFigures(ogItems, platform)}`.trim(),
      mediaUrls: ogItems.length > 0 ? ogItems.map((m) => m.src) : undefined,
      mediaItems: ogItems.length > 0 ? ogItems : undefined,
      videos: harvested.videos.length > 0 ? harvested.videos : undefined,
      hashtags: extractHashtags(ogDesc),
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
    coverImage: items[0].mediaUrls?.[0] || harvested.ogImages[0] || undefined,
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
  platforms: ["x", "linkedin", "threads", "instagram", "tiktok"],
  order: 30,
  matches: (url) => {
    try {
      const host = new URL(url).hostname;
      return (
        X_HOST_RE.test(host) ||
        LINKEDIN_HOST_RE.test(host) ||
        THREADS_HOST_RE.test(host) ||
        INSTAGRAM_HOST_RE.test(host) ||
        TIKTOK_HOST_RE.test(host)
      );
    } catch {
      return false;
    }
  },
  fetchStructured: async (url, ctx) => {
    if (X_HOST_RE.test(url.hostname)) return fetchXStructured(url, ctx);
    if (TIKTOK_HOST_RE.test(url.hostname)) return fetchTikTokOembed(url, ctx);
    return null;
  },
  extractFromHtml: async (html, url, ctx) => {
    const host = extractDomain(url);
    if (X_HOST_RE.test(host)) return extractXFromHtml(html, url, ctx.maxComments);
    if (INSTAGRAM_HOST_RE.test(host)) return extractInstagramFromHtml(html, url);
    if (TIKTOK_HOST_RE.test(host)) {
      const embed = buildSafeEmbedFromUrl(url);
      if (!embed) return null;
      const { document } = parseHTML(html);
      const title =
        document.querySelector('meta[property="og:title"]')?.getAttribute("content")?.trim() ||
        document.querySelector("title")?.textContent?.trim() ||
        "TikTok Video";
      const poster = safeExternalUrl(
        document.querySelector('meta[property="og:image"]')?.getAttribute("content"),
        url
      );
      return {
        kind: "media",
        platform: "tiktok",
        title,
        siteName: "TikTok",
        domain: "tiktok.com",
        canonicalUrl: url,
        coverImage: poster || undefined,
        videos: [{ ...embed, poster: poster || undefined, title }],
        articleHtml: `<p>${escapeHtml(title)}</p>`,
        suggestedTags: ["tiktok", "video"],
      };
    }
    if (LINKEDIN_HOST_RE.test(host)) {
      return extractLinkedInOrThreadsFromHtml(html, url, "linkedin", ctx.maxComments);
    }
    if (THREADS_HOST_RE.test(host)) {
      return extractLinkedInOrThreadsFromHtml(html, url, "threads", ctx.maxComments);
    }
    return null;
  },
};
