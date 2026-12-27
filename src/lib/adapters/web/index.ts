import {
  listWebExtractorsSorted,
  webExtractorRegistry,
  type WebExtractorPlugin,
} from "@/core";
import { fetchExternalFollowingSafeRedirects } from "@/lib/security/safe-fetch";
import type { ParsedDocument } from "../types";
import { facebookExtractorPlugin } from "./extractors/social-facebook";
import { vietnamForumExtractorPlugin } from "./extractors/forum-vietnam";
import { globalForumApiExtractorPlugin } from "./extractors/forum-global-api";
import { techKnowledgeExtractorPlugin } from "./extractors/tech-knowledge";
import { otherSocialExtractorPlugin } from "./extractors/social-other";
import { genericWebExtractorPlugin } from "./extractors/generic-web";
import { parseMhtmlBuffer } from "./mhtml";
import { buildParsedWebDocument } from "./normalize";
import {
  extractDomain,
  plainTextToHtml,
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
              "User-Agent": "PageWise/1.0",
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
              "User-Agent": "PageWise/1.0",
              "Accept-Language": locale === "vi" ? "vi,en;q=0.8" : "en,vi;q=0.8",
              Accept: "text/html,application/xhtml+xml;q=0.9,*/*;q=0.8",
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
    if (payload && ((payload.items && payload.items.length > 0) || payload.articleHtml?.trim())) {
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
    if (payload && ((payload.items && payload.items.length > 0) || payload.articleHtml?.trim())) {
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
  kind?: "article" | "forum" | "qa" | "social" | "docs";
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
      const bodyHtml = item.html?.trim() || (item.text ? plainTextToHtml(item.text) : "");
      const mediaHtml = (item.mediaUrls || [])
        .filter((u) => !bodyHtml.includes(u))
        .map((u) => `<figure><img src="${u}" alt="Captured media" /></figure>`)
        .join("\n");
      const fullHtml = `${bodyHtml}\n${mediaHtml}`.trim();
      if (!fullHtml) return null;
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
        html: fullHtml,
        mediaUrls: item.mediaUrls,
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
    coverImage: structured.coverImage || items[0]?.mediaUrls?.[0],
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

export { isMhtmlBuffer, parseMhtmlBuffer } from "./mhtml";
export { normalizeCanonicalUrl, extractDomain } from "./types";
export type { ClientAssetInput, WebExtractOptions, ExtractedWebPayload } from "./types";
