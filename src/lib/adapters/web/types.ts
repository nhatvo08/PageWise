import type {
  WebArchetype,
  WebCaptureSource,
  WebDocumentStats,
  WebPlatformId,
  WebSectionRole,
} from "@/core";

export interface ClientAssetInput {
  originalUrl: string;
  cid?: string;
  dataUrl?: string;
  buffer?: Buffer;
  mimeType?: string;
}

export interface StructuredWebItem {
  id?: string;
  parentId?: string;
  role: WebSectionRole;
  depth?: number;
  author?: string;
  authorHandle?: string;
  authorBadge?: string;
  isOp?: boolean;
  timestamp?: string;
  score?: number;
  replyCount?: number;
  permalink?: string;
  heading?: string;
  html: string;
  mediaUrls?: string[];
  collapsedByDefault?: boolean;
}

export interface ExtractedWebPayload {
  kind: WebArchetype;
  platform: WebPlatformId;
  title: string;
  author?: string;
  siteName: string;
  domain: string;
  canonicalUrl?: string;
  faviconUrl?: string;
  coverImage?: string;
  excerpt?: string;
  publishedAt?: string;
  groupName?: string;
  stats?: WebDocumentStats;
  /** Used for forum, qa, social discussions */
  items?: StructuredWebItem[];
  /** Used for article, docs (split into sections by headings) */
  articleHtml?: string;
  /** Extra auto-generated source tags (e.g. ["reddit", "forum"]) */
  suggestedTags?: string[];
}

export interface WebExtractOptions {
  maxComments?: number;
  maxForumPages?: number;
  archiveImages?: boolean;
  captureSource?: WebCaptureSource;
  locale?: "vi" | "en";
  signal?: AbortSignal;
  clientAssets?: ClientAssetInput[];
}

export interface WebExtractContext {
  maxComments: number;
  maxForumPages: number;
  locale: "vi" | "en";
  signal?: AbortSignal;
  fetchJson: <T = unknown>(url: string, headers?: Record<string, string>) => Promise<T | null>;
  fetchHtml: (url: string, headers?: Record<string, string>) => Promise<{ html: string; finalUrl: string } | null>;
}

const TRACKING_PARAMS = new Set([
  "fbclid",
  "gclid",
  "dclid",
  "msclkid",
  "mc_cid",
  "mc_eid",
  "ref",
  "ref_src",
  "ref_url",
  "si",
  "s",
  "t",
  "share_id",
  "mibextid",
  "rdid",
  "__cft__[0]",
  "__tn__",
]);

export function normalizeCanonicalUrl(rawUrl: string): string {
  try {
    const u = new URL(rawUrl.trim());
    if (u.protocol !== "http:" && u.protocol !== "https:") return rawUrl.trim();
    u.hash = "";
    u.hostname = u.hostname.toLowerCase().replace(/^www\./, "");
    const keep: Array<[string, string]> = [];
    for (const [k, v] of u.searchParams.entries()) {
      const low = k.toLowerCase();
      if (low.startsWith("utm_") || TRACKING_PARAMS.has(low)) continue;
      keep.push([k, v]);
    }
    keep.sort(([a], [b]) => a.localeCompare(b));
    u.search = "";
    for (const [k, v] of keep) u.searchParams.append(k, v);
    if (u.pathname.length > 1 && u.pathname.endsWith("/")) {
      u.pathname = u.pathname.slice(0, -1);
    }
    return u.href;
  } catch {
    return rawUrl.trim();
  }
}

export function extractDomain(rawUrl: string): string {
  try {
    return new URL(rawUrl).hostname.toLowerCase().replace(/^www\./, "");
  } catch {
    return "web";
  }
}

export function safeExternalUrl(raw: string | undefined | null, base?: string): string {
  if (!raw || typeof raw !== "string") return "";
  const trimmed = raw.trim();
  if (!trimmed || trimmed.startsWith("javascript:") || trimmed.startsWith("vbscript:")) return "";
  if (trimmed.startsWith("__PW_MEDIA__/")) return trimmed;
  try {
    const url = base ? new URL(trimmed, base) : new URL(trimmed);
    if ((url.protocol === "http:" || url.protocol === "https:") && !url.username && !url.password) {
      return url.href;
    }
  } catch {
    return "";
  }
  return "";
}

export function escapeHtml(text: string): string {
  return text
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&#39;");
}

export function plainTextToHtml(text: string): string {
  const clean = text.replace(/\r\n/g, "\n").trim();
  if (!clean) return "";
  return clean
    .split(/\n{2,}/)
    .map((para) => `<p>${escapeHtml(para).replace(/\n/g, "<br/>")}</p>`)
    .join("\n");
}

export function stripHtmlToText(html: string): string {
  return html
    .replace(/<script[\s\S]*?<\/script>/gi, " ")
    .replace(/<style[\s\S]*?<\/style>/gi, " ")
    .replace(/<br\s*\/?>/gi, "\n")
    .replace(/<\/(p|div|li|h[1-6]|blockquote|tr)>/gi, "\n")
    .replace(/<[^>]+>/g, " ")
    .replace(/&nbsp;/gi, " ")
    .replace(/&amp;/gi, "&")
    .replace(/&lt;/gi, "<")
    .replace(/&gt;/gi, ">")
    .replace(/&quot;/gi, '"')
    .replace(/&#39;/gi, "'")
    .replace(/[ \t]+\n/g, "\n")
    .replace(/\n{3,}/g, "\n\n")
    .replace(/[ \t]{2,}/g, " ")
    .trim();
}
