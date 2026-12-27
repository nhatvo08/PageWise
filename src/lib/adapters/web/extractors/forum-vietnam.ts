import { parseHTML } from "linkedom";
import type { WebExtractorPlugin } from "@/core";
import {
  extractDomain,
  safeExternalUrl,
  type ExtractedWebPayload,
  type StructuredWebItem,
  type WebExtractContext,
} from "../types";

const VN_FORUM_HOST_RE =
  /(^|\.)(voz\.vn|tinhte\.vn|otofun\.net|webtretho\.com|hdvietnam\.xyz|vforum\.vn|vn-z\.vn)$/i;

function isXenForoDoc(document: Document, html: string): boolean {
  if (document.querySelector(".message--post, article.message")) return true;
  return /data-template=["'][^"']*thread_view|xf-body|xenforo/i.test(html.slice(0, 12000));
}

function isVBulletinDoc(document: Document): boolean {
  return Boolean(document.querySelector(".postcontainer, .postbit, li.postbitlegacy, div[id^='post_message_']"));
}

function parseReactionScore(el: Element): number | undefined {
  const txt =
    el.querySelector(".reactionsBar-link, .reactionSummary, .likesBar")?.textContent?.trim() || "";
  if (!txt) return undefined;
  const nums = txt.match(/\d+/g);
  if (nums && nums.length > 0) {
    const others = nums.map(Number).reduce((a, b) => a + b, 0);
    return others + (txt.includes(",") ? 2 : 1);
  }
  return 1;
}

function resolveLazyImages(root: Element, baseUrl: string): string[] {
  const mediaUrls: string[] = [];
  for (const img of Array.from(root.querySelectorAll("img"))) {
    const raw =
      img.getAttribute("data-src") ||
      img.getAttribute("data-url") ||
      img.getAttribute("src") ||
      "";
    const resolved = safeExternalUrl(raw, baseUrl);
    if (resolved) {
      img.setAttribute("src", resolved);
      if (!/smilies|emoji|avatar|data\/avatars/i.test(resolved)) {
        mediaUrls.push(resolved);
      }
    }
  }
  return mediaUrls;
}

function extractXenForoPosts(
  document: Document,
  pageUrl: string,
  opAuthor: { name: string },
  startIndex: number
): { items: StructuredWebItem[]; nextPageUrl?: string } {
  const items: StructuredWebItem[] = [];
  const posts = Array.from(document.querySelectorAll("article.message--post, article.message"));

  posts.forEach((post, idx) => {
    const bodyEl =
      post.querySelector(".message-body .bbWrapper") ||
      post.querySelector(".message-userContent .bbWrapper") ||
      post.querySelector(".message-content");
    if (!bodyEl) return;

    const clone = bodyEl.cloneNode(true) as Element;
    for (const noise of Array.from(
      clone.querySelectorAll(
        ".bbCodeBlock-expandLink, .js-selectToQuoteEnd, .message-signature, .reactionsBar, script, style"
      )
    )) {
      noise.remove();
    }
    const mediaUrls = resolveLazyImages(clone, pageUrl);
    const html = clone.innerHTML.trim();
    if (!html) return;

    const author =
      post.getAttribute("data-author")?.trim() ||
      post.querySelector(".message-name a, .message-name .username, .username")?.textContent?.trim() ||
      "";
    const badge =
      post.querySelector(".userBanner, .message-userTitle")?.textContent?.trim().slice(0, 40) || undefined;
    const timestamp =
      post.querySelector("time")?.getAttribute("datetime") ||
      post.querySelector("time")?.textContent?.trim() ||
      undefined;
    const permalink = safeExternalUrl(
      post.querySelector('.message-attribution-main a, a[href*="#post-"]')?.getAttribute("href"),
      pageUrl
    );
    const id = post.getAttribute("data-content") || post.getAttribute("id") || `xf-${startIndex + idx}`;

    const isFirst = startIndex === 0 && idx === 0;
    if (isFirst && author) opAuthor.name = author;
    const isOp = isFirst || Boolean(opAuthor.name && author && author === opAuthor.name);

    items.push({
      id,
      role: isFirst ? "op" : "comment",
      depth: 0,
      author: author || undefined,
      authorBadge: isOp && !isFirst ? "OP" : badge,
      isOp,
      timestamp,
      score: parseReactionScore(post),
      permalink: permalink || undefined,
      html,
      mediaUrls: mediaUrls.length > 0 ? mediaUrls : undefined,
    });
  });

  const nextHref =
    document.querySelector('link[rel="next"]')?.getAttribute("href") ||
    document.querySelector(".pageNav-jump--next")?.getAttribute("href") ||
    "";
  const nextPageUrl = safeExternalUrl(nextHref, pageUrl) || undefined;

  return { items, nextPageUrl };
}

function extractVBulletinPosts(
  document: Document,
  pageUrl: string,
  opAuthor: { name: string },
  startIndex: number
): { items: StructuredWebItem[]; nextPageUrl?: string } {
  const items: StructuredWebItem[] = [];
  const posts = Array.from(
    document.querySelectorAll("li.postcontainer, li.postbitlegacy, div.postbit")
  );

  posts.forEach((post, idx) => {
    const bodyEl =
      post.querySelector(".postcontent, div[id^='post_message_'], .js-post__content-text");
    if (!bodyEl) return;
    const clone = bodyEl.cloneNode(true) as Element;
    for (const noise of Array.from(clone.querySelectorAll("script, style, .signature"))) {
      noise.remove();
    }
    const mediaUrls = resolveLazyImages(clone, pageUrl);
    const html = clone.innerHTML.trim();
    if (!html) return;

    const author =
      post.querySelector(".username strong, .username, .author a")?.textContent?.trim() || "";
    const timestamp =
      post.querySelector(".postdate .date, time")?.textContent?.trim() || undefined;
    const isFirst = startIndex === 0 && idx === 0;
    if (isFirst && author) opAuthor.name = author;
    const isOp = isFirst || Boolean(opAuthor.name && author && author === opAuthor.name);

    items.push({
      id: post.getAttribute("id") || `vb-${startIndex + idx}`,
      role: isFirst ? "op" : "comment",
      depth: 0,
      author: author || undefined,
      authorBadge: isOp && !isFirst ? "OP" : undefined,
      isOp,
      timestamp,
      html,
      mediaUrls: mediaUrls.length > 0 ? mediaUrls : undefined,
    });
  });

  const nextHref =
    document.querySelector('link[rel="next"]')?.getAttribute("href") ||
    document.querySelector('a[rel="next"]')?.getAttribute("href") ||
    "";
  return { items, nextPageUrl: safeExternalUrl(nextHref, pageUrl) || undefined };
}

export const vietnamForumExtractorPlugin: WebExtractorPlugin<
  WebExtractContext,
  ExtractedWebPayload
> = {
  id: "web.forum.vietnam-xenforo",
  platforms: ["xenforo", "vbulletin"],
  order: 20,
  matches: (url, htmlHint) => {
    try {
      if (VN_FORUM_HOST_RE.test(new URL(url).hostname)) return true;
    } catch {
      // ignore
    }
    return Boolean(
      htmlHint &&
        /class=["'][^"']*message--post|data-template=["'][^"']*thread_view|post_message_\d+|postbitlegacy/i.test(
          htmlHint.slice(0, 20000)
        )
    );
  },
  extractFromHtml: async (html, url, ctx) => {
    const { document } = parseHTML(html);
    const xenforo = isXenForoDoc(document, html);
    const vbulletin = !xenforo && isVBulletinDoc(document);
    if (!xenforo && !vbulletin) return null;

    const domain = extractDomain(url);
    const siteName =
      document.querySelector('meta[property="og:site_name"]')?.getAttribute("content")?.trim() ||
      domain;
    const title =
      document.querySelector("h1.p-title-value, h1.threadtitle, h1")?.textContent?.trim() ||
      document.querySelector('meta[property="og:title"]')?.getAttribute("content")?.trim() ||
      document.querySelector("title")?.textContent?.trim() ||
      "Forum Thread";
    const groupName =
      Array.from(document.querySelectorAll(".p-breadcrumbs li a, .breadcrumb a"))
        .map((a) => a.textContent?.trim() || "")
        .filter((t) => t && !/^(forums?|diễn đàn|trang chủ|home)$/i.test(t))
        .pop() || undefined;

    const opAuthor = { name: "" };
    const allItems: StructuredWebItem[] = [];
    let currentDoc = document;
    let currentUrl = url;
    let pagesFetched = 1;
    const maxPages = Math.max(1, Math.min(5, ctx.maxForumPages || 1));

    while (true) {
      const pageRes = xenforo
        ? extractXenForoPosts(currentDoc, currentUrl, opAuthor, allItems.length)
        : extractVBulletinPosts(currentDoc, currentUrl, opAuthor, allItems.length);
      allItems.push(...pageRes.items);

      if (
        pagesFetched >= maxPages ||
        allItems.length >= ctx.maxComments + 1 ||
        !pageRes.nextPageUrl ||
        pageRes.nextPageUrl === currentUrl ||
        ctx.signal?.aborted
      ) {
        break;
      }

      const nextFetched = await ctx.fetchHtml(pageRes.nextPageUrl);
      if (!nextFetched?.html) break;
      currentDoc = parseHTML(nextFetched.html).document;
      currentUrl = nextFetched.finalUrl;
      pagesFetched++;
    }

    if (allItems.length === 0) return null;

    const domainTag = domain.split(".")[0];
    return {
      kind: "forum",
      platform: xenforo ? "xenforo" : "vbulletin",
      title,
      author: opAuthor.name,
      siteName,
      domain,
      canonicalUrl: url,
      coverImage: allItems[0].mediaUrls?.[0],
      groupName,
      items: allItems.slice(0, ctx.maxComments + 1),
      stats: {
        comments: Math.max(0, allItems.length - 1),
        pagesFetched,
      },
      suggestedTags: Array.from(new Set(["forum", domainTag].filter(Boolean))),
    };
  },
};
