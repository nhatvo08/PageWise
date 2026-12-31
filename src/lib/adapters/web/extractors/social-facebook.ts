import { parseHTML } from "linkedom";
import {
  buildFacebookVideoEmbedUrl,
  isFacebookReelUrl,
  isFacebookVideoUrl,
  type WebExtractorPlugin,
  type WebMediaItem,
  type WebVideoItem,
} from "@/core";
import {
  escapeHtml,
  extractDomain,
  extractHashtags,
  formatRichSocialHtml,
  safeExternalUrl,
  type ExtractedWebPayload,
  type StructuredWebItem,
  type WebExtractContext,
} from "../types";
import { extractMediaFromDocument } from "../video-embed-utils";
import { extractFacebookEmbeddedJson, fbMediaIdentity } from "./facebook-json";
import {
  cleanCanonicalFacebookUrl,
  parseFacebookOgTitle,
  type ParsedFacebookOgTitle,
} from "./facebook-meta";

const FB_HOST_RE = /(^|\.)(facebook\.com|fb\.com|fb\.watch|m\.facebook\.com|mbasic\.facebook\.com|web\.facebook\.com)$/i;
const FB_UI_NOISE_RE =
  /^(?:thích|phản hồi|chia sẻ|bình luận|xem thêm|ẩn|tất cả cảm xúc|viết bình luận|gửi|theo dõi|like|reply|share|comment|see more|view more|hide|all reactions|write a comment|follow|most relevant|newest|all comments|phù hợp nhất|mới nhất|tất cả bình luận|đã chỉnh sửa|edited|see translation|xem bản dịch|top fan|fan cứng|\d+\s*(?:bình luận|lượt chia sẻ|lượt xem|comments?|shares?|likes?|views?|phản hồi|replies))$/i;
const FB_LOGIN_BOILERPLATE_RE =
  /^(?:log in or sign up to view|log into facebook|đăng nhập hoặc đăng ký để xem|đăng nhập facebook|create new account|tạo tài khoản mới|see posts, photos and more on facebook)/i;

function isLikelyContentImage(img: Element): boolean {
  const src =
    img.getAttribute("data-ploi") ||
    img.getAttribute("data-src") ||
    img.getAttribute("src") ||
    "";
  if (!src || src.startsWith("data:image/svg")) return false;
  if (/emoji\.php|rsrc\.php\/v\d+\/.*\.(?:png|svg)|static\.xx\.fbcdn\.net\/images\/emoji/i.test(src)) {
    return false;
  }
  if (/\/(?:p|s)(?:24|32|36|40|48|50|60|64|72)x(?:24|32|36|40|48|50|60|64|72)\//i.test(src)) {
    return false;
  }
  const w = Number(img.getAttribute("width") || 0);
  const h = Number(img.getAttribute("height") || 0);
  if ((w > 0 && w < 80) || (h > 0 && h < 80)) return false;
  return true;
}

function cleanFacebookText(raw: string): string {
  return raw
    .split(/\r?\n/)
    .map((l) => l.trim())
    .filter((l) => l && !FB_UI_NOISE_RE.test(l) && !FB_LOGIN_BOILERPLATE_RE.test(l))
    .join("\n")
    .trim();
}

function extractImagesFromElement(el: Element, baseUrl: string): WebMediaItem[] {
  const items: WebMediaItem[] = [];
  const seen = new Set<string>();
  for (const img of Array.from(el.querySelectorAll("img"))) {
    // Do not steal images from nested comments when extracting OP
    if (el.matches('[role="article"], article')) {
      const owner = img.closest('[role="article"], article');
      if (owner && owner !== el) continue;
    }
    if (!isLikelyContentImage(img)) continue;
    const raw =
      img.getAttribute("data-ploi") ||
      img.getAttribute("data-src") ||
      img.getAttribute("src") ||
      "";
    const resolved = raw.startsWith("data:image/") ? raw : safeExternalUrl(raw, baseUrl);
    if (!resolved) continue;
    const key = fbMediaIdentity(resolved);
    if (seen.has(key)) continue;
    seen.add(key);
    const alt = img.getAttribute("alt")?.trim() || undefined;
    const width = Number(img.getAttribute("width") || 0) || undefined;
    const height = Number(img.getAttribute("height") || 0) || undefined;
    items.push({
      src: resolved,
      originalUrl: resolved.startsWith("http") ? resolved : undefined,
      alt: alt && !/^no photo description/i.test(alt) ? alt : undefined,
      width,
      height,
    });
  }
  return items;
}

function mergeMediaItems(...lists: WebMediaItem[][]): WebMediaItem[] {
  const out: WebMediaItem[] = [];
  const seen = new Set<string>();
  for (const list of lists) {
    for (const item of list) {
      if (!item.src) continue;
      const key = fbMediaIdentity(item.src);
      if (seen.has(key)) continue;
      seen.add(key);
      out.push(item);
      if (out.length >= 60) return out;
    }
  }
  return out;
}

function mergeVideos(primary: WebVideoItem[], secondary: WebVideoItem[]): WebVideoItem[] {
  const out: WebVideoItem[] = [];
  const seen = new Set<string>();
  for (const v of [...primary, ...secondary]) {
    const key = v.src || v.embedUrl || "";
    if (!key || seen.has(key)) continue;
    seen.add(key);
    out.push({
      ...v,
      provider: v.provider || "facebook",
    });
  }
  return out;
}

function extractArticleAuthor(article: Element): string {
  const selectors = [
    "h2 a",
    "h3 a",
    "h4 a",
    'a[role="link"] strong span',
    'a[role="link"] span[dir="auto"]',
    "strong a",
    "strong",
  ];
  for (const sel of selectors) {
    const text = article.querySelector(sel)?.textContent?.trim() || "";
    if (
      text &&
      text.length >= 2 &&
      text.length <= 80 &&
      !FB_UI_NOISE_RE.test(text) &&
      !FB_LOGIN_BOILERPLATE_RE.test(text)
    ) {
      return text;
    }
  }
  return "";
}

function extractArticleBody(article: Element): string {
  const messageBlocks = Array.from(
    article.querySelectorAll('[data-ad-preview="message"], [data-ad-comet-preview="message"], div[dir="auto"]')
  );
  const paragraphs: string[] = [];
  const seen = new Set<string>();

  for (const block of messageBlocks) {
    if (block.closest('[role="article"], article') !== article) continue;
    const text = cleanFacebookText(block.textContent || "");
    if (!text || text.length < 2) continue;
    if (seen.has(text)) continue;
    seen.add(text);
    paragraphs.push(text);
  }

  if (paragraphs.length > 0) return paragraphs.join("\n\n");
  return cleanFacebookText(article.textContent || "");
}

function extractFacebookMeta(document: Document, url: string) {
  const ogTitle =
    document.querySelector('meta[property="og:title"]')?.getAttribute("content")?.trim() || "";
  const ogDesc =
    document.querySelector('meta[property="og:description"]')?.getAttribute("content")?.trim() || "";
  const ogImage = safeExternalUrl(
    document.querySelector('meta[property="og:image"]')?.getAttribute("content"),
    url
  );
  const docTitle = document.querySelector("title")?.textContent?.trim() || "";
  return { ogTitle, ogDesc, ogImage, docTitle };
}

function buildFiguresHtml(mediaItems: WebMediaItem[], fallbackAlt: string): string {
  return mediaItems
    .map((m) => `<figure><img src="${escapeHtml(m.src)}" alt="${escapeHtml(m.alt || fallbackAlt)}" /></figure>`)
    .join("\n");
}

function buildFacebookCommentItem(
  node: Element,
  index: number,
  url: string,
  opText: string,
  mainAuthor: string
): StructuredWebItem | null {
  const author = extractArticleAuthor(node);
  const body = extractArticleBody(node);
  const mediaItems = extractImagesFromElement(node, url);
  if (!body && mediaItems.length === 0) return null;
  if (body && body === opText) return null;

  const label = (node.getAttribute("aria-label") || "").toLowerCase();
  const isReply =
    /reply|phản hồi|trả lời/.test(label) || Boolean(node.parentElement?.closest('[role="article"], article'));
  const isOp = Boolean(mainAuthor && author && author.toLowerCase() === mainAuthor.toLowerCase());
  const mediaUrls = mediaItems.map((m) => m.src);

  return {
    id: `fb-c-${index + 1}`,
    role: isReply ? "reply" : "comment",
    depth: isReply ? 1 : 0,
    author: author || undefined,
    authorBadge: isOp ? "OP" : undefined,
    isOp,
    html: `${formatRichSocialHtml(body)}\n${buildFiguresHtml(mediaItems, "Comment image")}`.trim(),
    mediaUrls: mediaUrls.length > 0 ? mediaUrls : undefined,
    mediaItems: mediaItems.length > 0 ? mediaItems : undefined,
  };
}

function truncateAtWord(text: string, maxLen: number): string {
  const clean = text.replace(/\s+/g, " ").trim();
  if (clean.length <= maxLen) return clean;
  const cut = clean.slice(0, maxLen);
  const lastSpace = cut.lastIndexOf(" ");
  return `${(lastSpace > maxLen * 0.6 ? cut.slice(0, lastSpace) : cut).trimEnd()}…`;
}

function resolveFacebookTitle(opts: {
  parsedOg: ParsedFacebookOgTitle;
  docTitle: string;
  seoTitle?: string;
  mainAuthor: string;
  opText: string;
  isVideo: boolean;
}): string {
  const { parsedOg, docTitle, seoTitle, mainAuthor, opText, isVideo } = opts;
  const firstLine = truncateAtWord(opText, 110);
  const authorLower = mainAuthor.trim().toLowerCase();

  const ogHeadline =
    parsedOg.headline && parsedOg.headline.toLowerCase() !== authorLower
      ? parsedOg.headline
      : "";
  const cleanDoc =
    docTitle && !/^(?:\(\d+\)\s*)?(?:facebook|log in|đăng nhập)/i.test(docTitle)
      ? docTitle
          .replace(/\s*\|\s*Facebook$/i, "")
          .replace(new RegExp(`^${mainAuthor.replace(/[.*+?^${}()|[\]\\]/g, "\\$&")}\\s*[-–—:]\\s*`, "i"), "")
          .trim()
      : "";

  return (
    seoTitle?.trim() ||
    ogHeadline ||
    firstLine ||
    (cleanDoc && cleanDoc.toLowerCase() !== authorLower ? cleanDoc : "") ||
    (mainAuthor ? `${mainAuthor} · ${isVideo ? "Video" : "Facebook"}` : isVideo ? "Facebook Video" : "Facebook Post")
  );
}

function extractFacebookFromHtml(
  html: string,
  url: string,
  maxComments: number
): ExtractedWebPayload | null {
  // 1. Harvest embedded JSON & video/media BEFORE removing <script> and <iframe>
  const embedded = extractFacebookEmbeddedJson(html, url);
  const cleanUrl = embedded.shareableUrl || cleanCanonicalFacebookUrl(url);
  const { document } = parseHTML(html);
  const { ogTitle, ogDesc, ogImage, docTitle } = extractFacebookMeta(document, cleanUrl);
  const parsedOg = parseFacebookOgTitle(ogTitle);
  const harvested = extractMediaFromDocument(document, cleanUrl);

  // 2. Remove chrome/navigation/forms before reading DOM articles
  for (const el of Array.from(
    document.querySelectorAll('script, style, noscript, nav, [role="navigation"], [role="banner"], form')
  )) {
    el.remove();
  }

  const { groupName, articles, primary, mainAuthor, urlIsVideo, opText, domOpImages } =
    readFacebookPost(document, cleanUrl, ogDesc, embedded, parsedOg);
  const ogMediaItems: WebMediaItem[] = harvested.ogImages
    .filter((u) => !/rsrc\.php|static\.xx\.fbcdn\.net\/rsrc/i.test(u))
    .map((u) => ({ src: u, originalUrl: u }));

  // 3. Assemble videos (prefer direct stream from JSON/DOM, fallback to official FB embed for video URLs)
  let videos = mergeVideos(embedded.videos, harvested.videos);
  const title = resolveFacebookTitle({
    parsedOg,
    docTitle,
    seoTitle: embedded.seoTitle,
    mainAuthor,
    opText,
    isVideo: videos.length > 0 || urlIsVideo,
  });

  videos = completeVideoMetadata(videos, urlIsVideo, cleanUrl, title, domOpImages, ogImage);

  // Never show random video-thumbnail gallery on dedicated Video/Reel pages
  const mergedOpImages =
    urlIsVideo && videos.length > 0
      ? []
      : mergeMediaItems(
          domOpImages,
          embedded.images,
          domOpImages.length === 0 && embedded.images.length === 0 ? ogMediaItems : []
        );

  const opTime =
    primary
      ?.querySelector("abbr, time, a[aria-label*='giờ'], a[aria-label*='phút'], a[aria-label*='ngày']")
      ?.textContent?.trim() ||
    embedded.publishedAt ||
    undefined;

  const hasMedia = mergedOpImages.length + videos.length > 0;
  if (opText.length < 10 && !hasMedia && !embedded.sharedLink && !embedded.quotedPost) return null;

  const hashtags = extractHashtags(opText);
  const mediaUrls = mergedOpImages.map((m) => m.src);
  const opHtml = `${formatRichSocialHtml(opText)}\n${buildFiguresHtml(mergedOpImages, "Facebook post image")}`.trim();

  const items: StructuredWebItem[] = [
    {
      id: "fb-op",
      role: "op",
      depth: 0,
      author: mainAuthor || undefined,
      isOp: true,
      timestamp: opTime,
      html: opHtml || `<p>${escapeHtml(title)}</p>`,
      mediaUrls: mediaUrls.length > 0 ? mediaUrls : undefined,
      mediaItems: mergedOpImages.length > 0 ? mergedOpImages : undefined,
      videos: videos.length > 0 ? videos : undefined,
      sharedLink: embedded.sharedLink,
      quotedPost: embedded.quotedPost,
      hashtags: hashtags.length > 0 ? hashtags : undefined,
    },
  ];

  // Extract comments from DOM articles
  const commentNodes = articles.slice(1);
  for (let i = 0; i < commentNodes.length && items.length - 1 < maxComments; i++) {
    const comment = buildFacebookCommentItem(commentNodes[i], i, cleanUrl, opText, mainAuthor);
    if (comment) items.push(comment);
  }

  const isPureVideo = videos.length > 0 && urlIsVideo && items.length === 1;

  return {
    kind: isPureVideo ? "media" : "social",
    platform: "facebook",
    title,
    author: mainAuthor,
    siteName: groupName ? `Facebook · ${groupName}` : "Facebook",
    domain: extractDomain(cleanUrl) || "facebook.com",
    canonicalUrl: cleanUrl,
    coverImage: videos[0]?.poster || mergedOpImages[0]?.src || ogImage || undefined,
    publishedAt: embedded.publishedAt,
    groupName: groupName || undefined,
    items,
    stats: facebookStats(parsedOg, embedded, items),
    suggestedTags: Array.from(
      new Set([
        "facebook",
        isPureVideo ? (isFacebookReelUrl(cleanUrl) ? "reel" : "video") : "social",
        ...(mergedOpImages.length > 1 ? ["gallery"] : []),
      ])
    ),
  };
}

export const facebookExtractorPlugin: WebExtractorPlugin<
  WebExtractContext,
  ExtractedWebPayload
> = {
  id: "web.social.facebook",
  platforms: ["facebook"],
  order: 10,
  matches: (url, htmlHint) => {
    try {
      if (FB_HOST_RE.test(new URL(url).hostname)) return true;
    } catch {
      // ignore invalid url
    }
    return Boolean(
      htmlHint && /facebook\.com|fbcdn\.net|data-ad-preview="message"/i.test(htmlHint.slice(0, 8000))
    );
  },
  extractFromHtml: async (html, url, ctx) =>
    extractFacebookFromHtml(html, url, ctx.maxComments),
};

function readFacebookPost(
  document: Document, cleanUrl: string, ogDesc: string,
  embedded: ReturnType<typeof extractFacebookEmbeddedJson>, parsedOg: ReturnType<typeof parseFacebookOgTitle>
) {
  const groupHeading = document.querySelector("h1")?.textContent?.trim() || "";
  const domGroupName =
    groupHeading && groupHeading.length <= 120 && !/^facebook$/i.test(groupHeading)
      ? groupHeading
      : "";
  const groupName = domGroupName || embedded.groupName || "";

  const articles = Array.from(document.querySelectorAll('[role="article"], article'));
  const primary = articles[0];
  const domAuthor = primary ? extractArticleAuthor(primary) : "";
  const mainAuthor = domAuthor || embedded.author || parsedOg.authorFromOg || "";

  const domOpText = primary ? extractArticleBody(primary) : "";
  const cleanOgDesc = cleanFacebookText(ogDesc);
  const urlIsVideo = isFacebookVideoUrl(cleanUrl);
  const opText = urlIsVideo
    ? domOpText || embedded.messageText || cleanOgDesc
    : domOpText.length >= (embedded.messageText?.length || 0)
      ? domOpText || cleanOgDesc
      : embedded.messageText || domOpText || cleanOgDesc;

  const domOpImages = primary ? extractImagesFromElement(primary, cleanUrl) : [];
  return { groupName, articles, primary, mainAuthor, urlIsVideo, opText, domOpImages };
}

function completeVideoMetadata(
  videos: WebVideoItem[], urlIsVideo: boolean, cleanUrl: string, title: string,
  domOpImages: WebMediaItem[], ogImage: string | undefined
) {
  if (videos.length === 0 && urlIsVideo) {
    videos = [
      {
        kind: "embed",
        embedUrl: buildFacebookVideoEmbedUrl(cleanUrl),
        provider: "facebook",
        poster: domOpImages[0]?.src || ogImage || undefined,
        title,
        aspectRatio: isFacebookReelUrl(cleanUrl) ? "9:16" : "16:9",
        originalUrl: cleanUrl,
      },
    ];
  } else if (videos.length > 0) {
    videos[0] = {
      ...videos[0],
      poster: videos[0].poster || ogImage || domOpImages[0]?.src || undefined,
      title: videos[0].title || title,
    };
  }
  return videos;
}

function facebookStats(
  parsedOg: ReturnType<typeof parseFacebookOgTitle>, embedded: ReturnType<typeof extractFacebookEmbeddedJson>,
  items: StructuredWebItem[]
) {
  return {
    views: parsedOg.views ?? embedded.stats?.views,
    likes: embedded.stats?.likes ?? parsedOg.likes,
    shares: embedded.stats?.shares,
    comments: Math.max(embedded.stats?.comments || 0, Math.max(0, items.length - 1)),
  };
}
