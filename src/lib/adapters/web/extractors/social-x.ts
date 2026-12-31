import { parseHTML } from "linkedom";
import type { WebMediaItem, WebQuotedPost, WebVideoItem } from "@/core";
import {
  escapeHtml,
  extractHashtags,
  formatRichSocialHtml,
  safeExternalUrl,
  type ExtractedWebPayload,
  type StructuredWebItem,
  type WebExtractContext,
} from "../types";
import { extractMediaFromDocument } from "../video-embed-utils";

interface FxTweetData {
  text?: string;
  author?: { name?: string; screen_name?: string };
  created_at?: string;
  likes?: number;
  retweets?: number;
  replies?: number;
  views?: number;
  media?: {
    photos?: Array<{ url?: string; altText?: string; width?: number; height?: number }>;
    videos?: Array<{
      url?: string;
      thumbnail_url?: string;
      width?: number;
      height?: number;
      duration?: number;
    }>;
  };
  quote?: {
    text?: string;
    url?: string;
    created_at?: string;
    author?: { name?: string; screen_name?: string };
    media?: { photos?: Array<{ url?: string }> };
  };
}

export function buildSocialMediaFigures(mediaItems: WebMediaItem[], fallbackAlt: string): string {
  return mediaItems
    .map((m) => `<figure><img src="${escapeHtml(m.src)}" alt="${escapeHtml(m.alt || fallbackAlt)}" /></figure>`)
    .join("\n");
}

async function fetchXViaFxTwitter(
  url: URL,
  ctx: WebExtractContext
): Promise<ExtractedWebPayload | null> {
  const m = /^\/([^/]+)\/status\/(\d+)/i.exec(url.pathname);
  if (!m) return null;
  const [, screenName, statusId] = m;
  const data = await ctx.fetchJson<{ code?: number; tweet?: FxTweetData }>(
    `https://api.fxtwitter.com/${encodeURIComponent(screenName)}/status/${statusId}`
  );
  const tw = data?.tweet;
  if (!tw) return null;

  const text = (tw.text || "").trim();
  const author = tw.author?.name?.trim() || "";
  const handle = tw.author?.screen_name ? `@${tw.author.screen_name}` : undefined;

  const { mediaItems, videos } = collectTweetMedia(tw, url);

  let quotedPost: WebQuotedPost | undefined;
  if (tw.quote?.text) {
    quotedPost = {
      author: tw.quote.author?.name || undefined,
      authorHandle: tw.quote.author?.screen_name ? `@${tw.quote.author.screen_name}` : undefined,
      text: tw.quote.text.trim(),
      url: safeExternalUrl(tw.quote.url) || undefined,
      timestamp: tw.quote.created_at,
      image: safeExternalUrl(tw.quote.media?.photos?.[0]?.url) || undefined,
    };
  }

  if (!text && mediaItems.length === 0 && videos.length === 0) return null;

  const hashtags = extractHashtags(text);
  const mediaUrls = mediaItems.map((i) => i.src);
  const html = `${formatRichSocialHtml(text)}\n${buildSocialMediaFigures(mediaItems, "X media")}`.trim();

  return {
    kind: videos.length > 0 && !text ? "media" : "social",
    platform: "x",
    title: author ? `${author}: ${text.slice(0, 80) || "Post"}` : text.slice(0, 90) || "X Post",
    author,
    siteName: "X (Twitter)",
    domain: "x.com",
    canonicalUrl: `https://x.com/${tw.author?.screen_name || screenName}/status/${statusId}`,
    coverImage: videos[0]?.poster || mediaUrls[0],
    publishedAt: tw.created_at,
    stats: {
      likes: tw.likes,
      comments: tw.replies,
      shares: tw.retweets,
      views: tw.views,
    },
    items: [
      {
        id: `x-${statusId}`,
        role: "op",
        depth: 0,
        author: author || undefined,
        authorHandle: handle,
        isOp: true,
        timestamp: tw.created_at,
        score: tw.likes,
        html: html || `<p>${escapeHtml(author || "X Post")}</p>`,
        mediaUrls: mediaUrls.length > 0 ? mediaUrls : undefined,
        mediaItems: mediaItems.length > 0 ? mediaItems : undefined,
        videos: videos.length > 0 ? videos : undefined,
        quotedPost,
        hashtags: hashtags.length > 0 ? hashtags : undefined,
      },
    ],
    suggestedTags: Array.from(
      new Set(["x", "social", ...(mediaItems.length > 1 ? ["gallery"] : []), ...(videos.length > 0 ? ["video"] : [])])
    ),
  };
}

async function fetchXViaVxTwitter(
  url: URL,
  ctx: WebExtractContext
): Promise<ExtractedWebPayload | null> {
  const m = /^\/([^/]+)\/status\/(\d+)/i.exec(url.pathname);
  if (!m) return null;
  const [, screenName, statusId] = m;
  const data = await ctx.fetchJson<{
    text?: string;
    user_name?: string;
    user_screen_name?: string;
    date?: string;
    likes?: number;
    retweets?: number;
    replies?: number;
    media_extended?: Array<{
      type?: string;
      url?: string;
      thumbnail_url?: string;
      altText?: string;
      size?: { width?: number; height?: number };
      duration_millis?: number;
    }>;
  }>(`https://api.vxtwitter.com/${encodeURIComponent(screenName)}/status/${statusId}`);
  if (!data?.text && !data?.media_extended?.length) return null;

  const text = (data.text || "").trim();
  const author = data.user_name?.trim() || "";
  const handle = data.user_screen_name ? `@${data.user_screen_name}` : undefined;
  const mediaItems: WebMediaItem[] = [];
  const videos: WebVideoItem[] = [];
  for (const mItem of data.media_extended || []) {
    const src = safeExternalUrl(mItem.url);
    if (!src) continue;
    if (mItem.type === "video" || mItem.type === "gif") {
      const w = mItem.size?.width;
      const h = mItem.size?.height;
      videos.push({
        kind: "native",
        src,
        provider: "x",
        poster: safeExternalUrl(mItem.thumbnail_url) || undefined,
        aspectRatio: w && h && w / h < 0.78 ? "9:16" : w && h && w / h < 1.15 ? "1:1" : "16:9",
        durationSeconds:
          typeof mItem.duration_millis === "number" ? Math.round(mItem.duration_millis / 1000) : undefined,
        originalUrl: url.href,
      });
    } else {
      mediaItems.push({
        src,
        originalUrl: src,
        alt: mItem.altText?.trim() || undefined,
        width: mItem.size?.width,
        height: mItem.size?.height,
      });
    }
  }
  const mediaUrls = mediaItems.map((i) => i.src);
  const html = `${formatRichSocialHtml(text)}\n${buildSocialMediaFigures(mediaItems, "X media")}`.trim();
  return {
    kind: videos.length > 0 && !text ? "media" : "social",
    platform: "x",
    title: author ? `${author}: ${text.slice(0, 80) || "Post"}` : text.slice(0, 90) || "X Post",
    author,
    siteName: "X (Twitter)",
    domain: "x.com",
    canonicalUrl: `https://x.com/${data.user_screen_name || screenName}/status/${statusId}`,
    coverImage: videos[0]?.poster || mediaUrls[0],
    publishedAt: data.date,
    stats: { likes: data.likes, comments: data.replies, shares: data.retweets },
    items: [
      {
        id: `x-${statusId}`,
        role: "op",
        depth: 0,
        author: author || undefined,
        authorHandle: handle,
        isOp: true,
        timestamp: data.date,
        score: data.likes,
        html: html || `<p>${escapeHtml(author || "X Post")}</p>`,
        mediaUrls: mediaUrls.length > 0 ? mediaUrls : undefined,
        mediaItems: mediaItems.length > 0 ? mediaItems : undefined,
        videos: videos.length > 0 ? videos : undefined,
        hashtags: extractHashtags(text),
      },
    ],
    suggestedTags: Array.from(new Set(["x", "social", ...(videos.length > 0 ? ["video"] : [])])),
  };
}

export async function fetchXStructured(
  url: URL,
  ctx: WebExtractContext
): Promise<ExtractedWebPayload | null> {
  const fx = await fetchXViaFxTwitter(url, ctx);
  if (fx) return fx;
  const vx = await fetchXViaVxTwitter(url, ctx);
  if (vx) return vx;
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
        html: formatRichSocialHtml(text),
        hashtags: extractHashtags(text),
      },
    ],
    suggestedTags: ["x", "social"],
  };
}

export function extractXFromHtml(html: string, url: string, maxComments: number): ExtractedWebPayload | null {
  const { document } = parseHTML(html);
  const harvested = extractMediaFromDocument(document, url);
  const tweets = Array.from(document.querySelectorAll('article[data-testid="tweet"], article'));
  const items: StructuredWebItem[] = [];
  let opAuthor = "";

  for (let i = 0; i < tweets.length && items.length <= maxComments; i++) {
    const tw = tweets[i];
    const bodyText =
      tw.querySelector('[data-testid="tweetText"]')?.textContent?.trim() ||
      tw.textContent?.trim() ||
      "";
    if (/javascript is not available|something went wrong/i.test(bodyText) && bodyText.length < 300) {
      continue;
    }
    const imgs = Array.from(tw.querySelectorAll('img[src*="pbs.twimg.com/media"], img[data-src*="pbs.twimg.com/media"]'))
      .map((img) => safeExternalUrl(img.getAttribute("src") || img.getAttribute("data-src"), url))
      .filter(Boolean);
    const uniqueImgs = Array.from(new Set(imgs));
    const mediaItems: WebMediaItem[] = uniqueImgs.map((src) => ({ src, originalUrl: src }));
    const videos = i === 0 ? harvested.videos : [];
    if (!bodyText && mediaItems.length === 0 && videos.length === 0) continue;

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
      html: `${formatRichSocialHtml(bodyText)}\n${buildSocialMediaFigures(mediaItems, "X media")}`.trim(),
      mediaUrls: uniqueImgs.length > 0 ? uniqueImgs : undefined,
      mediaItems: mediaItems.length > 0 ? mediaItems : undefined,
      videos: videos.length > 0 ? videos : undefined,
      hashtags: extractHashtags(bodyText),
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
    coverImage: items[0].mediaUrls?.[0] || harvested.videos[0]?.poster,
    items,
    stats: { comments: Math.max(0, items.length - 1) },
    suggestedTags: ["x", "social"],
  };
}

function collectTweetMedia(tw: FxTweetData, url: URL) {
  const mediaItems: WebMediaItem[] = [];
  for (const p of tw.media?.photos || []) {
    const src = safeExternalUrl(p.url);
    if (!src) continue;
    mediaItems.push({
      src,
      originalUrl: src,
      alt: p.altText?.trim() || undefined,
      caption: p.altText?.trim() || undefined,
      width: p.width,
      height: p.height,
    });
  }

  const videos: WebVideoItem[] = [];
  for (const v of tw.media?.videos || []) {
    const src = safeExternalUrl(v.url);
    if (!src) continue;
    const poster = safeExternalUrl(v.thumbnail_url) || undefined;
    const ratio =
      v.width && v.height && v.width / v.height < 0.78
        ? "9:16"
        : v.width && v.height && v.width / v.height < 1.15
          ? "1:1"
          : "16:9";
    videos.push({
      kind: "native",
      src,
      provider: "x",
      poster,
      aspectRatio: ratio,
      durationSeconds: typeof v.duration === "number" ? Math.round(v.duration) : undefined,
      originalUrl: url.href,
    });
  }
  return { mediaItems, videos };
}
