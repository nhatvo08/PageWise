import {
  listWebExtractorsSorted,
  webExtractorRegistry,
  type WebExtractorPlugin,
  type WebMediaItem,
  type WebQuotedPost,
  type WebSharedLinkCard,
  type WebVideoItem,
} from "@/core";
import { fetchExternalFollowingSafeRedirects } from "@/lib/security/safe-fetch";
import type { ParsedDocument } from "../types";
import { facebookExtractorPlugin } from "./extractors/social-facebook";
import { vietnamForumExtractorPlugin } from "./extractors/forum-vietnam";
import { globalForumApiExtractorPlugin } from "./extractors/forum-global-api";
import { mediaEmbedExtractorPlugin } from "./extractors/media-embed";
import { techKnowledgeExtractorPlugin } from "./extractors/tech-knowledge";
import { otherSocialExtractorPlugin } from "./extractors/social-other";
import { genericWebExtractorPlugin } from "./extractors/generic-web";
import { parseMhtmlBuffer } from "./mhtml";
import { buildParsedWebDocument } from "./normalize";
import {
  escapeHtml,
  extractDomain,
  extractHashtags,
  formatRichSocialHtml,
  type ExtractedWebPayload,
  type StructuredWebItem,
  type WebExtractContext,
  type WebExtractOptions,
} from "./types";

const BUILTIN_EXTRACTORS: readonly WebExtractorPlugin<
  WebExtractContext,
  ExtractedWebPayload
>[] = [
  facebookExtractorPlugin,
  globalForumApiExtractorPlugin,
  vietnamForumExtractorPlugin,
  mediaEmbedExtractorPlugin,
  techKnowledgeExtractorPlugin,
  otherSocialExtractorPlugin,
  genericWebExtractorPlugin,
];

let registered = false;
export function ensureWebExtractorsRegistered(): void {
  if (registered) return;
  registered = true;
  for (const plugin of BUILTIN_EXTRACTORS) {
    if (!webExtractorRegistry.has(plugin.id)) {
      webExtractorRegistry.register(plugin as WebExtractorPlugin);
    }
  }
}
ensureWebExtractorsRegistered();

function createContext(options: WebExtractOptions): WebExtractContext {
  const locale = options.locale ?? "vi";
  return {
    maxComments: Math.max(10, Math.min(300, options.maxComments ?? 100)),
    maxForumPages: Math.max(1, Math.min(5, options.maxForumPages ?? 1)),
    locale,
    signal: options.signal,
    fetchJson: async <T = unknown>(url: string, headers?: Record<string, string>) => {
      try {
        const timeout = AbortSignal.timeout(12_000);
        const signal = options.signal ? AbortSignal.any([options.signal, timeout]) : timeout;
        const { response } = await fetchExternalFollowingSafeRedirects(
          url,
          {
            headers: {
              "User-Agent": "PageWise/1.0 (+https://pagewise.local; Educational Reader)",
              "Accept-Encoding": "gzip, deflate, br",
              Accept: "application/json,text/plain;q=0.8,*/*;q=0.5",
              ...headers,
            },
            signal,
            maxResponseBytes: 6 * 1024 * 1024,
          },
          4
        );
        if (!response.ok) return null;
        return (await response.json()) as T;
      } catch {
        return null;
      }
    },
    fetchHtml: async (url: string, headers?: Record<string, string>) => {
      try {
        const timeout = AbortSignal.timeout(15_000);
        const signal = options.signal ? AbortSignal.any([options.signal, timeout]) : timeout;
        const { response, url: finalUrl } = await fetchExternalFollowingSafeRedirects(
          url,
          {
            headers: {
              "User-Agent":
                "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36",
              "Accept-Language": locale === "vi" ? "vi-VN,vi;q=0.9,en;q=0.8" : "en-US,en;q=0.9,vi;q=0.8",
              "Accept-Encoding": "gzip, deflate, br",
              Accept: "text/html,application/xhtml+xml,application/xml;q=0.9,*/*;q=0.8",
              "Sec-Fetch-Dest": "document",
              "Sec-Fetch-Mode": "navigate",
              "Sec-Fetch-Site": "none",
              "Upgrade-Insecure-Requests": "1",
              ...headers,
            },
            signal,
            maxResponseBytes: 8 * 1024 * 1024,
          },
          4
        );
        if (!response.ok) return null;
        return { html: await response.text(), finalUrl: finalUrl.href };
      } catch {
        return null;
      }
    },
  };
}

/** Try structured public JSON/API extractors directly from URL (Reddit, HN, Discourse, GitHub, X oEmbed). */
export async function tryExtractWebViaPublicApi(
  url: URL,
  options: WebExtractOptions = {}
): Promise<ParsedDocument | null> {
  ensureWebExtractorsRegistered();
  const ctx = createContext(options);
  const plugins = listWebExtractorsSorted() as Array<
    WebExtractorPlugin<WebExtractContext, ExtractedWebPayload>
  >;

  for (const plugin of plugins) {
    if (!plugin.fetchStructured || !plugin.matches(url.href)) continue;
    const payload = await plugin.fetchStructured(url, ctx).catch(() => null);
    if (
      payload &&
      ((payload.items && payload.items.length > 0) ||
        payload.articleHtml?.trim() ||
        (payload.videos && payload.videos.length > 0) ||
        (payload.gallery && payload.gallery.length > 0))
    ) {
      return buildParsedWebDocument(payload, url.href, {
        ...options,
        captureSource: "url-api",
      });
    }
  }
  return null;
}

/** Extract structured web document from HTML (static fetch, Playwright render, Clipper HTML, or MHTML). */
export async function extractWebFromHtml(
  html: string,
  sourceUrl: string,
  options: WebExtractOptions = {}
): Promise<ParsedDocument | null> {
  ensureWebExtractorsRegistered();
  const ctx = createContext(options);
  const plugins = listWebExtractorsSorted() as Array<
    WebExtractorPlugin<WebExtractContext, ExtractedWebPayload>
  >;

  for (const plugin of plugins) {
    if (!plugin.extractFromHtml || !plugin.matches(sourceUrl, html)) continue;
    const payload = await plugin.extractFromHtml(html, sourceUrl, ctx);
    if (
      payload &&
      ((payload.items && payload.items.length > 0) ||
        payload.articleHtml?.trim() ||
        (payload.videos && payload.videos.length > 0) ||
        (payload.gallery && payload.gallery.length > 0))
    ) {
      return buildParsedWebDocument(payload, sourceUrl, options);
    }
  }
  return null;
}

/** Extract structured web document from a .mhtml / .mht archive buffer. */
export async function extractWebFromMhtml(
  buffer: Buffer,
  fallbackTitle: string,
  options: WebExtractOptions = {}
): Promise<ParsedDocument> {
  const parsed = parseMhtmlBuffer(buffer);
  const url = parsed.sourceUrl || "https://archived.local/";
  const doc = await extractWebFromHtml(parsed.html, url, {
    ...options,
    captureSource: "mhtml",
    clientAssets: [...(options.clientAssets || []), ...parsed.assets],
  });
  if (doc) {
    if (parsed.subject && (!doc.title || doc.title === "Web Article")) {
      doc.title = parsed.subject;
    }
    return doc;
  }
  const fallbackPayload: ExtractedWebPayload = {
    kind: "article",
    platform: "generic",
    title: parsed.subject || fallbackTitle,
    siteName: extractDomain(url),
    domain: extractDomain(url),
    canonicalUrl: parsed.sourceUrl,
    articleHtml: parsed.html,
  };
  return buildParsedWebDocument(fallbackPayload, parsed.sourceUrl, {
    ...options,
    captureSource: "mhtml",
    clientAssets: [...(options.clientAssets || []), ...parsed.assets],
  });
}

export interface ClipperStructuredInput {
  kind?: "article" | "forum" | "qa" | "social" | "docs" | "media";
  platform?: ExtractedWebPayload["platform"];
  title?: string;
  author?: string;
  siteName?: string;
  groupName?: string;
  publishedAt?: string;
  coverImage?: string;
  stats?: { likes?: number; comments?: number; shares?: number };
  items: Array<{
    id?: string;
    parentId?: string;
    role?: StructuredWebItem["role"];
    depth?: number;
    author?: string;
    authorHandle?: string;
    authorBadge?: string;
    isOp?: boolean;
    timestamp?: string;
    score?: number;
    html?: string;
    text?: string;
    mediaUrls?: string[];
    mediaItems?: WebMediaItem[];
    videos?: WebVideoItem[];
    sharedLink?: WebSharedLinkCard;
    quotedPost?: WebQuotedPost;
    hashtags?: string[];
  }>;
}

/** Build a ParsedDocument directly from structured Clipper v2 extraction (Facebook, X, LinkedIn, etc.). */
export async function extractWebFromStructuredClip(
  structured: ClipperStructuredInput,
  sourceUrl: string | undefined,
  options: WebExtractOptions = {}
): Promise<ParsedDocument> {
  const domain = sourceUrl ? extractDomain(sourceUrl) : "web";
  const platform = structured.platform || (domain.includes("facebook") ? "facebook" : "generic");
  const kind = structured.kind || (platform === "facebook" || platform === "x" || platform === "linkedin" ? "social" : "forum");
  const items: StructuredWebItem[] = structured.items
    .map((item, idx): StructuredWebItem | null => {
      const bodyHtml = item.html?.trim() || (item.text ? formatRichSocialHtml(item.text) : "");
      const mediaUrls = item.mediaUrls || item.mediaItems?.map((m) => m.src) || [];
      const mediaHtml = mediaUrls
        .filter((u) => !bodyHtml.includes(u))
        .map((u) => `<figure><img src="${escapeHtml(u)}" alt="Captured media" /></figure>`)
        .join("\n");
      const fullHtml = `${bodyHtml}\n${mediaHtml}`.trim();
      const hasMedia = mediaUrls.length > 0 || Boolean(item.videos?.length) || Boolean(item.sharedLink);
      if (!fullHtml && !hasMedia) return null;
      const hashtags = item.hashtags?.length
        ? item.hashtags
        : item.text
          ? extractHashtags(item.text)
          : undefined;
      return {
        id: item.id || `clip-${idx + 1}`,
        parentId: item.parentId,
        role: item.role || (idx === 0 ? "op" : "comment"),
        depth: item.depth ?? 0,
        author: item.author,
        authorHandle: item.authorHandle,
        authorBadge: item.authorBadge,
        isOp: item.isOp ?? idx === 0,
        timestamp: item.timestamp,
        score: item.score,
        html: fullHtml || `<p>${escapeHtml(structured.title || "Web Clip")}</p>`,
        mediaUrls: mediaUrls.length > 0 ? mediaUrls : undefined,
        mediaItems: item.mediaItems,
        videos: item.videos,
        sharedLink: item.sharedLink,
        quotedPost: item.quotedPost,
        hashtags: hashtags && hashtags.length > 0 ? hashtags : undefined,
      };
    })
    .filter((i): i is StructuredWebItem => i !== null);

  const payload: ExtractedWebPayload = {
    kind,
    platform,
    title: structured.title?.trim() || items[0]?.author || "Web Clip",
    author: structured.author || items[0]?.author || "",
    siteName: structured.siteName || domain,
    domain,
    canonicalUrl: sourceUrl,
    coverImage: structured.coverImage || items[0]?.videos?.[0]?.poster || items[0]?.mediaUrls?.[0],
    publishedAt: structured.publishedAt,
    groupName: structured.groupName,
    stats: structured.stats,
    items,
    suggestedTags: Array.from(new Set([platform !== "generic" ? platform : "", kind, "web-clip"].filter(Boolean))),
  };

  return buildParsedWebDocument(payload, sourceUrl, {
    ...options,
    captureSource: "clipper",
  });
}

export { isMhtmlBuffer } from "./mhtml";
export { buildParsedWebDocument } from "./normalize";
export { normalizeCanonicalUrl } from "./types";
export type { ClientAssetInput, WebExtractOptions, ExtractedWebPayload } from "./types";
