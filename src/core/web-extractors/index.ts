import { createRegistry } from "../registry";

/**
 * Socket: Universal Web Extractor Registry (client-safe).
 * Zero DB/fs/feature/lib imports allowed in src/core/.
 */

export type WebArchetype = "article" | "forum" | "qa" | "social" | "docs" | "media";

export type WebPlatformId =
  | "facebook"
  | "x"
  | "instagram"
  | "tiktok"
  | "linkedin"
  | "threads"
  | "youtube"
  | "vimeo"
  | "bilibili"
  | "reddit"
  | "hackernews"
  | "stackoverflow"
  | "discourse"
  | "xenforo"
  | "vbulletin"
  | "github"
  | "arxiv"
  | "wikipedia"
  | "notion"
  | "substack"
  | "medium"
  | "devto"
  | "generic";

export type WebSectionRole =
  | "article"
  | "op"
  | "accepted_answer"
  | "answer"
  | "comment"
  | "reply";

export type WebCaptureSource =
  | "url-api"
  | "url-static"
  | "url-browser"
  | "clipper"
  | "mhtml"
  | "paste";

export interface WebMediaItem {
  src: string;
  originalUrl?: string;
  alt?: string;
  caption?: string;
  width?: number;
  height?: number;
}

export interface WebVideoItem {
  kind: "native" | "embed";
  src?: string;
  embedUrl?: string;
  provider?: string;
  poster?: string;
  title?: string;
  aspectRatio?: "16:9" | "9:16" | "4:3" | "1:1";
  durationSeconds?: number;
  originalUrl?: string;
}

export interface WebAudioItem {
  src: string;
  title?: string;
  mimeType?: string;
}

export interface WebSharedLinkCard {
  url: string;
  title?: string;
  description?: string;
  domain?: string;
  image?: string;
}

export interface WebQuotedPost {
  author?: string;
  authorHandle?: string;
  text: string;
  url?: string;
  timestamp?: string;
  image?: string;
}

export interface WebSectionMeta {
  unitIndex: number;
  role: WebSectionRole;
  itemId?: string;
  parentId?: string;
  depth?: number;
  author?: string;
  authorHandle?: string;
  authorBadge?: string;
  isOp?: boolean;
  timestamp?: string;
  score?: number;
  replyCount?: number;
  permalink?: string;
  mediaUrls?: string[];
  mediaItems?: WebMediaItem[];
  videos?: WebVideoItem[];
  audios?: WebAudioItem[];
  sharedLink?: WebSharedLinkCard;
  quotedPost?: WebQuotedPost;
  hashtags?: string[];
  collapsedByDefault?: boolean;
}

export interface WebDiscussionSummaryMeta {
  generatedAt: number;
  locale: "vi" | "en";
  markdown: string;
}

export interface WebDocumentStats {
  likes?: number;
  comments?: number;
  shares?: number;
  views?: number;
  pagesFetched?: number;
}

export interface WebDocumentMeta {
  version: 1;
  kind: WebArchetype;
  platform: WebPlatformId;
  siteName: string;
  domain: string;
  canonicalUrl?: string;
  faviconUrl?: string;
  coverImage?: string;
  excerpt?: string;
  publishedAt?: string;
  fetchedAt: number;
  readingTimeMinutes?: number;
  wordCount?: number;
  groupName?: string;
  captureSource: WebCaptureSource;
  stats?: WebDocumentStats;
  sectionMeta?: WebSectionMeta[];
  videos?: WebVideoItem[];
  audios?: WebAudioItem[];
  gallery?: WebMediaItem[];
  hasVideo?: boolean;
  imageCount?: number;
  aiDiscussionSummary?: WebDiscussionSummaryMeta;
}

export interface WebDocumentSummary {
  kind: WebArchetype;
  platform: WebPlatformId;
  siteName: string;
  domain: string;
  coverImage?: string;
  excerpt?: string;
  publishedAt?: string;
  fetchedAt: number;
  readingTimeMinutes?: number;
  groupName?: string;
  captureSource: WebCaptureSource;
  stats?: WebDocumentStats;
  hasVideo?: boolean;
  imageCount?: number;
}

export interface WebExtractorPlugin<
  TContext = unknown,
  TResult = unknown,
> {
  readonly id: string;
  readonly platforms: readonly WebPlatformId[];
  readonly order?: number;
  /** Return true when this plugin should handle the given URL or HTML/document input. */
  matches: (url: string, htmlHint?: string) => boolean;
  /** Optional public JSON/API fetch directly from URL without HTML scraping. */
  fetchStructured?: (url: URL, ctx: TContext) => Promise<TResult | null>;
  /** Extract structured content from an already-fetched/parsed HTML document. */
  extractFromHtml?: (html: string, url: string, ctx: TContext) => Promise<TResult | null>;
}

export const webExtractorRegistry =
  createRegistry<WebExtractorPlugin>("web-extractors", { allowOverride: true });

export function listWebExtractorsSorted(
  registry = webExtractorRegistry
): WebExtractorPlugin[] {
  return [...registry.list()].sort((a, b) => (a.order ?? 100) - (b.order ?? 100));
}

export function extractWebMeta(
  mediaMeta: Record<string, unknown> | null | undefined
): WebDocumentMeta | null {
  if (!mediaMeta || typeof mediaMeta !== "object") return null;
  const raw = (mediaMeta as { web?: unknown }).web;
  if (!raw || typeof raw !== "object") return null;
  const web = raw as Partial<WebDocumentMeta>;
  if (web.version !== 1 || !web.kind || !web.platform || !web.domain) return null;
  return web as WebDocumentMeta;
}

export function toWebDocumentSummary(
  mediaMeta: Record<string, unknown> | null | undefined
): WebDocumentSummary | null {
  const web = extractWebMeta(mediaMeta);
  if (!web) return null;
  return {
    kind: web.kind,
    platform: web.platform,
    siteName: web.siteName,
    domain: web.domain,
    coverImage: web.coverImage,
    excerpt: web.excerpt,
    publishedAt: web.publishedAt,
    fetchedAt: web.fetchedAt,
    readingTimeMinutes: web.readingTimeMinutes,
    groupName: web.groupName,
    captureSource: web.captureSource,
    stats: web.stats,
    hasVideo: web.hasVideo,
    imageCount: web.imageCount,
  };
}

export {
  detectWebUrlInfo,
  isAllowedVideoEmbedUrl,
  isFacebookVideoUrl,
  isFacebookReelUrl,
  buildFacebookVideoEmbedUrl,
  type DirectFileKind,
  type DetectedUrlInfo,
} from "./url-detect";
