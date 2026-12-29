import { parseHTML } from "linkedom";
import type { WebExtractorPlugin, WebVideoItem } from "@/core";
import {
  escapeHtml,
  extractDomain,
  plainTextToHtml,
  safeExternalUrl,
  type ExtractedWebPayload,
  type WebExtractContext,
} from "../types";
import { buildSafeEmbedFromUrl } from "../video-embed-utils";

const VIMEO_RE = /(^|\.)vimeo\.com$/i;
const BILIBILI_RE = /(^|\.)bilibili\.com$/i;
const LOOM_RE = /(^|\.)loom\.com$/i;
const DAILYMOTION_RE = /(^|\.)(dailymotion\.com|dai\.ly)$/i;
const STREAMABLE_RE = /(^|\.)streamable\.com$/i;

async function fetchVimeoOembed(
  url: URL,
  ctx: WebExtractContext
): Promise<ExtractedWebPayload | null> {
  const data = await ctx.fetchJson<{
    title?: string;
    author_name?: string;
    description?: string;
    thumbnail_url?: string;
    video_id?: number;
    duration?: number;
    width?: number;
    height?: number;
  }>(`https://vimeo.com/api/oembed.json?url=${encodeURIComponent(url.href)}`);
  if (!data?.title && !data?.video_id) return null;

  const videoId = data.video_id ? String(data.video_id) : /\/(\d{5,15})/.exec(url.pathname)?.[1];
  const embedUrl = videoId ? `https://player.vimeo.com/video/${videoId}` : undefined;
  const poster = safeExternalUrl(data.thumbnail_url) || undefined;
  const title = data.title?.trim() || "Vimeo Video";
  const desc = data.description?.trim() || "";

  const videos: WebVideoItem[] = embedUrl
    ? [
        {
          kind: "embed",
          embedUrl,
          provider: "vimeo",
          poster,
          title,
          aspectRatio:
            data.width && data.height && data.width / data.height < 0.8 ? "9:16" : "16:9",
          durationSeconds: data.duration,
          originalUrl: url.href,
        },
      ]
    : [];

  return {
    kind: "media",
    platform: "vimeo",
    title,
    author: data.author_name?.trim() || "",
    siteName: "Vimeo",
    domain: "vimeo.com",
    canonicalUrl: url.href,
    coverImage: poster,
    excerpt: desc.slice(0, 240) || undefined,
    videos,
    articleHtml: desc ? plainTextToHtml(desc) : `<p>${escapeHtml(title)}</p>`,
    suggestedTags: ["vimeo", "video"],
  };
}

function extractVideoPlatformFromHtml(
  html: string,
  url: string
): ExtractedWebPayload | null {
  const embed = buildSafeEmbedFromUrl(url);
  if (!embed) return null;
  const { document } = parseHTML(html);
  const meta = (sel: string) => document.querySelector(sel)?.getAttribute("content")?.trim() || "";
  const title =
    meta('meta[property="og:title"]') ||
    document.querySelector("title")?.textContent?.trim() ||
    "Video";
  const desc = meta('meta[property="og:description"]') || meta('meta[name="description"]') || "";
  const poster = safeExternalUrl(meta('meta[property="og:image"]'), url) || undefined;
  const author = meta('meta[name="author"]') || "";
  const domain = extractDomain(url);
  const platform =
    VIMEO_RE.test(domain)
      ? "vimeo"
      : BILIBILI_RE.test(domain)
        ? "bilibili"
        : "generic";
  const siteName =
    meta('meta[property="og:site_name"]') ||
    (platform === "vimeo" ? "Vimeo" : platform === "bilibili" ? "Bilibili" : domain);

  return {
    kind: "media",
    platform,
    title,
    author,
    siteName,
    domain,
    canonicalUrl: url,
    coverImage: poster,
    excerpt: desc.slice(0, 240) || undefined,
    videos: [{ ...embed, poster, title }],
    articleHtml: desc ? plainTextToHtml(desc) : `<p>${escapeHtml(title)}</p>`,
    suggestedTags: Array.from(new Set([platform !== "generic" ? platform : "", "video"].filter(Boolean))),
  };
}

export const mediaEmbedExtractorPlugin: WebExtractorPlugin<
  WebExtractContext,
  ExtractedWebPayload
> = {
  id: "web.media.embed",
  platforms: ["vimeo", "bilibili"],
  order: 22,
  matches: (url) => {
    try {
      const host = new URL(url).hostname;
      return (
        VIMEO_RE.test(host) ||
        BILIBILI_RE.test(host) ||
        LOOM_RE.test(host) ||
        DAILYMOTION_RE.test(host) ||
        STREAMABLE_RE.test(host)
      );
    } catch {
      return false;
    }
  },
  fetchStructured: async (url, ctx) => {
    if (VIMEO_RE.test(url.hostname)) return fetchVimeoOembed(url, ctx);
    return null;
  },
  extractFromHtml: async (html, url) => extractVideoPlatformFromHtml(html, url),
};
