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

const FB_HOST_RE = /(^|\.)(facebook\.com|fb\.com|m\.facebook\.com|mbasic\.facebook\.com)$/i;
const FB_UI_NOISE_RE =
  /^(?:thích|phản hồi|chia sẻ|bình luận|xem thêm|ẩn|tất cả cảm xúc|viết bình luận|gửi|theo dõi|like|reply|share|comment|see more|view more|hide|all reactions|write a comment|follow|most relevant|newest|all comments|phù hợp nhất|mới nhất|tất cả bình luận|đã chỉnh sửa|edited|\d+\s*(?:bình luận|lượt chia sẻ|comments?|shares?|likes?|phản hồi|replies))$/i;

function isLikelyContentImage(img: Element): boolean {
  const src = img.getAttribute("src") || img.getAttribute("data-src") || "";
  if (!src || src.startsWith("data:image/svg")) return false;
  if (/emoji\.php|rsrc\.php\/v\d+\/.*\.(?:png|svg)|static\.xx\.fbcdn\.net\/images\/emoji/i.test(src)) {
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
    .filter((l) => l && !FB_UI_NOISE_RE.test(l))
    .join("\n")
    .trim();
}

function extractImagesFromElement(el: Element, baseUrl: string): string[] {
  const urls: string[] = [];
  for (const img of Array.from(el.querySelectorAll("img"))) {
    if (!isLikelyContentImage(img)) continue;
    const raw = img.getAttribute("data-src") || img.getAttribute("src") || "";
    const resolved = raw.startsWith("data:image/") ? raw : safeExternalUrl(raw, baseUrl);
    if (resolved && !urls.includes(resolved)) urls.push(resolved);
  }
  return urls;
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
    if (text && text.length >= 2 && text.length <= 80 && !FB_UI_NOISE_RE.test(text)) {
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
    // Skip nested comments when extracting OP body
    if (block.closest('[role="article"]') !== article) continue;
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

function buildFacebookOpItem(
  primary: Element,
  url: string,
  mainAuthor: string,
  opText: string
): StructuredWebItem | null {
  const opImages = extractImagesFromElement(primary, url);
  const opTime =
    primary.querySelector("abbr, time, a[aria-label*='giờ'], a[aria-label*='phút'], a[aria-label*='ngày']")
      ?.textContent?.trim() || undefined;
  if (!opText && opImages.length === 0) return null;
  const imgHtml = opImages
    .map((src) => `<figure><img src="${src}" alt="Facebook post image" /></figure>`)
    .join("\n");
  return {
    id: "fb-op",
    role: "op",
    depth: 0,
    author: mainAuthor || undefined,
    isOp: true,
    timestamp: opTime,
    html: `${plainTextToHtml(opText)}\n${imgHtml}`.trim(),
    mediaUrls: opImages,
  };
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
  const imgs = extractImagesFromElement(node, url);
  if (!body && imgs.length === 0) return null;
  if (body === opText) return null;

  const label = (node.getAttribute("aria-label") || "").toLowerCase();
  const isReply =
    /reply|phản hồi|trả lời/.test(label) || Boolean(node.parentElement?.closest('[role="article"]'));
  const isOp = Boolean(mainAuthor && author && author.toLowerCase() === mainAuthor.toLowerCase());

  return {
    id: `fb-c-${index + 1}`,
    role: isReply ? "reply" : "comment",
    depth: isReply ? 1 : 0,
    author: author || undefined,
    authorBadge: isOp ? "OP" : undefined,
    isOp,
    html: `${plainTextToHtml(body)}${imgs.map((s) => `<figure><img src="${s}" alt="Comment image" /></figure>`).join("")}`,
    mediaUrls: imgs.length > 0 ? imgs : undefined,
  };
}

function extractFacebookArticles(
  articles: Element[],
  url: string,
  maxComments: number
): { items: StructuredWebItem[]; mainAuthor: string } {
  const items: StructuredWebItem[] = [];
  if (articles.length === 0) return { items, mainAuthor: "" };

  // First top-level article is the OP; nested or subsequent articles are comments
  const primary = articles[0];
  const mainAuthor = extractArticleAuthor(primary);
  const opText = extractArticleBody(primary);
  const opItem = buildFacebookOpItem(primary, url, mainAuthor, opText);
  if (opItem) items.push(opItem);

  const commentNodes = articles.slice(1);
  for (let i = 0; i < commentNodes.length && items.length - 1 < maxComments; i++) {
    const comment = buildFacebookCommentItem(commentNodes[i], i, url, opText, mainAuthor);
    if (comment) items.push(comment);
  }
  return { items, mainAuthor };
}

function resolveFacebookTitle(
  ogTitle: string,
  docTitle: string,
  mainAuthor: string,
  firstItemHtml: string
): string {
  const firstLine = firstItemHtml
    .replace(/<[^>]+>/g, " ")
    .replace(/\s+/g, " ")
    .trim()
    .slice(0, 90);
  return (
    (ogTitle && !/^facebook$/i.test(ogTitle) ? ogTitle : "") ||
    (docTitle && !/^(?:\(\d+\)\s*)?facebook$/i.test(docTitle)
      ? docTitle.replace(/\s*\|\s*Facebook$/i, "").trim()
      : "") ||
    (mainAuthor ? `${mainAuthor}: ${firstLine}` : firstLine) ||
    "Facebook Post"
  );
}

function extractFacebookFromHtml(
  html: string,
  url: string,
  maxComments: number
): ExtractedWebPayload | null {
  const { document } = parseHTML(html);
  const { ogTitle, ogDesc, ogImage, docTitle } = extractFacebookMeta(document, url);

  // Remove chrome/navigation/forms before reading articles
  for (const el of Array.from(
    document.querySelectorAll('script, style, noscript, nav, [role="navigation"], [role="banner"], form')
  )) {
    el.remove();
  }

  const groupHeading = document.querySelector("h1")?.textContent?.trim() || "";
  const groupName =
    groupHeading && groupHeading.length <= 120 && !/^facebook$/i.test(groupHeading)
      ? groupHeading
      : "";

  const articles = Array.from(document.querySelectorAll('[role="article"], article'));
  const { items, mainAuthor } = extractFacebookArticles(articles, url, maxComments);

  // Fallback to og:description when server fetched a public preview shell
  if (items.length === 0 && (ogDesc.length >= 25 || ogTitle.length >= 25)) {
    const body = ogDesc || ogTitle;
    const imgHtml = ogImage ? `<figure><img src="${ogImage}" alt="Facebook preview" /></figure>` : "";
    items.push({
      id: "fb-op",
      role: "op",
      depth: 0,
      author: mainAuthor || undefined,
      isOp: true,
      html: `${plainTextToHtml(body)}\n${imgHtml}`.trim(),
      mediaUrls: ogImage ? [ogImage] : undefined,
    });
  }

  if (items.length === 0) return null;

  return {
    kind: "social",
    platform: "facebook",
    title: resolveFacebookTitle(ogTitle, docTitle, mainAuthor, items[0].html),
    author: mainAuthor,
    siteName: groupName ? `Facebook · ${groupName}` : "Facebook",
    domain: extractDomain(url) || "facebook.com",
    canonicalUrl: url,
    coverImage: items[0].mediaUrls?.[0] || ogImage || undefined,
    groupName: groupName || undefined,
    items,
    stats: {
      comments: Math.max(0, items.length - 1),
    },
    suggestedTags: ["facebook", "social"],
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
    return Boolean(htmlHint && /facebook\.com|fbcdn\.net|data-ad-preview="message"/i.test(htmlHint.slice(0, 8000)));
  },
  extractFromHtml: async (html, url, ctx) =>
    extractFacebookFromHtml(html, url, ctx.maxComments),
};
