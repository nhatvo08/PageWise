import { parseHTML } from "linkedom";
import type { WebExtractorPlugin, WebMediaItem, WebVideoItem } from "@/core";
import {
  escapeHtml,
  extractDomain,
  plainTextToHtml,
  safeExternalUrl,
  type ExtractedWebPayload,
  type StructuredWebItem,
  type WebExtractContext,
} from "../types";
import { buildSafeEmbedFromUrl } from "../video-embed-utils";
import { fetchStackExchangeStructured } from "./stackexchange-api";

const REDDIT_RE = /(^|\.)reddit\.com$/i;
const HN_RE = /^news\.ycombinator\.com$/i;
const SO_RE =
  /(^|\.)(stackoverflow\.com|stackexchange\.com|superuser\.com|serverfault\.com|askubuntu\.com|mathoverflow\.net)$/i;

function unescapeRedditHtml(raw?: string): string {
  if (!raw) return "";
  return raw
    .replace(/&lt;/g, "<")
    .replace(/&gt;/g, ">")
    .replace(/&quot;/g, '"')
    .replace(/&#39;/g, "'")
    .replace(/&amp;/g, "&");
}

async function fetchRedditStructured(
  url: URL,
  ctx: WebExtractContext
): Promise<ExtractedWebPayload | null> {
  if (!/\/comments\/[a-z0-9]+/i.test(url.pathname)) return null;
  const cleanPath = url.pathname.replace(/\/$/, "");
  const jsonUrl = `https://www.reddit.com${cleanPath}.json?raw_json=1&limit=${Math.min(150, ctx.maxComments)}`;
  const data = await ctx.fetchJson<unknown[]>(jsonUrl, {
    "User-Agent": "PageWise/1.0 (Educational Reader)",
  });
  if (!Array.isArray(data) || data.length < 1) return null;

  const postListing = (data[0] as { data?: { children?: Array<{ data?: Record<string, unknown> }> } })
    ?.data?.children?.[0]?.data;
  if (!postListing) return null;

  const title = String(postListing.title || "Reddit Discussion");
  const opAuthor = String(postListing.author || "");
  const subreddit = String(postListing.subreddit_name_prefixed || "");
  const score = typeof postListing.score === "number" ? postListing.score : undefined;
  const createdUtc = typeof postListing.created_utc === "number"
    ? new Date(postListing.created_utc * 1000).toISOString()
    : undefined;

  const { videos, mediaItems, postUrl } = collectRedditMedia(postListing, title, cleanPath);

  const mediaUrls = mediaItems.map((m) => m.src);
  const selftextHtml = unescapeRedditHtml(String(postListing.selftext_html || ""));
  const selftext = String(postListing.selftext || "");
  const linkNote =
    postUrl && !REDDIT_RE.test(extractDomain(postUrl)) && !mediaUrls.includes(postUrl) && videos.length === 0
      ? `<p><a href="${escapeHtml(postUrl)}" target="_blank" rel="noopener noreferrer">${escapeHtml(postUrl)}</a></p>`
      : "";
  const imgHtml = mediaItems
    .map((m) => `<figure><img src="${escapeHtml(m.src)}" alt="${escapeHtml(m.caption || title)}" /></figure>`)
    .join("\n");

  const items: StructuredWebItem[] = [
    {
      id: String(postListing.id || "reddit-op"),
      role: "op",
      depth: 0,
      author: opAuthor ? `u/${opAuthor}` : undefined,
      isOp: true,
      timestamp: createdUtc,
      score,
      html: `${selftextHtml || plainTextToHtml(selftext)}\n${linkNote}\n${imgHtml}`.trim() || `<p>${escapeHtml(title)}</p>`,
      mediaUrls: mediaUrls.length > 0 ? mediaUrls : undefined,
      mediaItems: mediaItems.length > 0 ? mediaItems : undefined,
      videos: videos.length > 0 ? videos : undefined,
    },
  ];

  const flattenComments = (
    children: Array<{ kind?: string; data?: Record<string, unknown> }>,
    depth: number,
    parentId?: string
  ) => {
    for (const child of children) {
      if (items.length - 1 >= ctx.maxComments) return;
      if (child.kind !== "t1" || !child.data) continue;
      const c = child.data;
      const body = String(c.body || "");
      if (!body || body === "[deleted]" || body === "[removed]") continue;
      const author = String(c.author || "");
      const isOp = Boolean(opAuthor && author === opAuthor);
      const id = String(c.id || `c-${items.length}`);
      const cHtml = unescapeRedditHtml(String(c.body_html || "")) || plainTextToHtml(body);
      items.push({
        id,
        parentId,
        role: depth > 0 ? "reply" : "comment",
        depth: Math.min(3, depth),
        author: author ? `u/${author}` : undefined,
        authorBadge: isOp ? "OP" : undefined,
        isOp,
        timestamp:
          typeof c.created_utc === "number"
            ? new Date(c.created_utc * 1000).toISOString()
            : undefined,
        score: typeof c.score === "number" ? c.score : undefined,
        html: cHtml,
      });
      const replies = (c.replies as { data?: { children?: Array<{ kind?: string; data?: Record<string, unknown> }> } } | undefined)
        ?.data?.children;
      if (Array.isArray(replies) && depth < 3) {
        flattenComments(replies, depth + 1, id);
      }
    }
  };

  const commentChildren = (data[1] as { data?: { children?: Array<{ kind?: string; data?: Record<string, unknown> }> } } | undefined)
    ?.data?.children;
  if (Array.isArray(commentChildren)) {
    flattenComments(commentChildren, 0, items[0].id);
  }

  return {
    kind: "forum",
    platform: "reddit",
    title,
    author: opAuthor ? `u/${opAuthor}` : "",
    siteName: subreddit ? `Reddit · ${subreddit}` : "Reddit",
    domain: "reddit.com",
    canonicalUrl: `https://www.reddit.com${cleanPath}`,
    coverImage: mediaUrls[0],
    publishedAt: createdUtc,
    groupName: subreddit || undefined,
    items,
    stats: {
      likes: score,
      comments: typeof postListing.num_comments === "number" ? postListing.num_comments : items.length - 1,
    },
    suggestedTags: Array.from(
      new Set(["reddit", "forum", subreddit.replace(/^r\//i, "").toLowerCase()].filter(Boolean))
    ),
  };
}

interface AlgoliaHnItem {
  id: number;
  title?: string;
  author?: string;
  text?: string;
  url?: string;
  points?: number;
  created_at?: string;
  children?: AlgoliaHnItem[];
}

async function fetchHackerNewsStructured(
  url: URL,
  ctx: WebExtractContext
): Promise<ExtractedWebPayload | null> {
  const id = url.searchParams.get("id");
  if (!id || !/^\d+$/.test(id)) return null;
  const item = await ctx.fetchJson<AlgoliaHnItem>(`https://hn.algolia.com/api/v1/items/${id}`);
  if (!item || !item.id) return null;

  const linkHtml = item.url
    ? `<p>Link: <a href="${escapeHtml(item.url)}" target="_blank" rel="noopener noreferrer">${escapeHtml(item.url)}</a></p>`
    : "";
  const opHtml = `${linkHtml}${item.text || ""}`.trim() || `<p>${escapeHtml(item.title || "Hacker News")}</p>`;
  const items: StructuredWebItem[] = [
    {
      id: String(item.id),
      role: "op",
      depth: 0,
      author: item.author || undefined,
      isOp: true,
      timestamp: item.created_at,
      score: item.points,
      html: opHtml,
    },
  ];

  const walk = (children: AlgoliaHnItem[] | undefined, depth: number, parentId: string) => {
    if (!Array.isArray(children)) return;
    for (const c of children) {
      if (items.length - 1 >= ctx.maxComments) return;
      if (!c.text) continue;
      const isOp = Boolean(item.author && c.author === item.author);
      items.push({
        id: String(c.id),
        parentId,
        role: depth > 0 ? "reply" : "comment",
        depth: Math.min(3, depth),
        author: c.author || undefined,
        authorBadge: isOp ? "OP" : undefined,
        isOp,
        timestamp: c.created_at,
        score: c.points ?? undefined,
        html: c.text,
      });
      if (depth < 3) walk(c.children, depth + 1, String(c.id));
    }
  };
  walk(item.children, 0, String(item.id));

  return {
    kind: "forum",
    platform: "hackernews",
    title: item.title || `Hacker News #${id}`,
    author: item.author || "",
    siteName: "Hacker News",
    domain: "news.ycombinator.com",
    canonicalUrl: `https://news.ycombinator.com/item?id=${id}`,
    publishedAt: item.created_at,
    items,
    stats: {
      likes: item.points,
      comments: Math.max(0, items.length - 1),
    },
    suggestedTags: ["hackernews", "forum"],
  };
}

interface DiscourseTopicJson {
  title?: string;
  posts_count?: number;
  created_at?: string;
  post_stream?: {
    posts?: Array<{
      id: number;
      post_number: number;
      username?: string;
      name?: string;
      cooked?: string;
      created_at?: string;
      score?: number;
      actions_summary?: Array<{ id: number; count?: number }>;
      reply_to_post_number?: number | null;
    }>;
  };
}

async function fetchDiscourseStructured(
  url: URL,
  ctx: WebExtractContext
): Promise<ExtractedWebPayload | null> {
  const m = /\/t\/(?:[^/]+\/)?(\d+)/.exec(url.pathname);
  if (!m) return null;
  const jsonUrl = `${url.origin}/t/${m[1]}.json`;
  const data = await ctx.fetchJson<DiscourseTopicJson>(jsonUrl);
  const posts = data?.post_stream?.posts;
  if (!data || !Array.isArray(posts) || posts.length === 0) return null;

  const opUsername = posts[0].username || "";
  const items: StructuredWebItem[] = posts.slice(0, ctx.maxComments + 1).map((p, idx) => {
    const isFirst = idx === 0 || p.post_number === 1;
    const likes = p.actions_summary?.find((a) => a.id === 2)?.count;
    const isOp = isFirst || Boolean(opUsername && p.username === opUsername);
    return {
      id: String(p.id),
      role: isFirst ? "op" : p.reply_to_post_number ? "reply" : "comment",
      depth: isFirst ? 0 : p.reply_to_post_number ? 1 : 0,
      author: p.name || p.username || undefined,
      authorHandle: p.username ? `@${p.username}` : undefined,
      authorBadge: isOp && !isFirst ? "OP" : undefined,
      isOp,
      timestamp: p.created_at,
      score: likes,
      html: p.cooked || "",
    };
  });

  const domain = extractDomain(url.href);
  return {
    kind: "forum",
    platform: "discourse",
    title: data.title || "Discourse Topic",
    author: posts[0].name || posts[0].username || "",
    siteName: domain,
    domain,
    canonicalUrl: `${url.origin}/t/${m[1]}`,
    publishedAt: data.created_at,
    items,
    stats: {
      comments: Math.max(0, (data.posts_count || items.length) - 1),
    },
    suggestedTags: ["discourse", "forum"],
  };
}

function extractStackOverflowFromHtml(
  html: string,
  url: string,
  maxComments: number
): ExtractedWebPayload | null {
  const { document } = parseHTML(html);
  const questionEl = document.querySelector("#question, .question");
  if (!questionEl) return null;

  const title =
    document.querySelector("#question-header h1, h1[itemprop='name']")?.textContent?.trim() ||
    document.querySelector("title")?.textContent?.trim() ||
    "Stack Overflow Question";
  const qBody = questionEl.querySelector(".js-post-body, .s-prose")?.innerHTML?.trim() || "";
  if (!qBody) return null;

  const qAuthor =
    questionEl.querySelector(".user-details a, [itemprop='author'] [itemprop='name']")?.textContent?.trim() || "";
  const qScore = Number(
    questionEl.querySelector(".js-vote-count, [itemprop='upvoteCount']")?.textContent?.trim() || "0"
  );
  const tags = Array.from(document.querySelectorAll(".post-tag, a[rel='tag']"))
    .map((t) => t.textContent?.trim().toLowerCase() || "")
    .filter(Boolean)
    .slice(0, 5);

  const items: StructuredWebItem[] = [
    {
      id: "so-question",
      role: "op",
      depth: 0,
      author: qAuthor || undefined,
      isOp: true,
      score: Number.isFinite(qScore) ? qScore : undefined,
      html: qBody,
    },
  ];

  const answers = Array.from(document.querySelectorAll("#answers .answer, .answer"));
  for (let i = 0; i < answers.length && items.length - 1 < maxComments; i++) {
    const ans = answers[i];
    const body = ans.querySelector(".js-post-body, .s-prose")?.innerHTML?.trim() || "";
    if (!body) continue;
    const accepted =
      ans.classList.contains("accepted-answer") ||
      ans.getAttribute("itemprop") === "acceptedAnswer";
    const author = ans.querySelector(".user-details a")?.textContent?.trim() || undefined;
    const scoreRaw = Number(ans.querySelector(".js-vote-count")?.textContent?.trim() || "0");
    items.push({
      id: ans.getAttribute("data-answerid") || `so-ans-${i + 1}`,
      role: accepted ? "accepted_answer" : "answer",
      depth: 0,
      author,
      authorBadge: accepted ? "Accepted" : undefined,
      score: Number.isFinite(scoreRaw) ? scoreRaw : undefined,
      html: body,
    });
  }

  const domain = extractDomain(url);
  return {
    kind: "qa",
    platform: "stackoverflow",
    title,
    author: qAuthor,
    siteName: domain.includes("stackoverflow") ? "Stack Overflow" : domain,
    domain,
    canonicalUrl: url,
    items,
    stats: {
      likes: Number.isFinite(qScore) ? qScore : undefined,
      comments: Math.max(0, items.length - 1),
    },
    suggestedTags: Array.from(new Set(["qa", "stackoverflow", ...tags])).slice(0, 6),
  };
}

export const globalForumApiExtractorPlugin: WebExtractorPlugin<
  WebExtractContext,
  ExtractedWebPayload
> = {
  id: "web.forum.global-api",
  platforms: ["reddit", "hackernews", "stackoverflow", "discourse"],
  order: 15,
  matches: (url, htmlHint) => {
    try {
      const u = new URL(url);
      if (REDDIT_RE.test(u.hostname) || HN_RE.test(u.hostname) || SO_RE.test(u.hostname)) {
        return true;
      }
      if (/\/t\/(?:[^/]+\/)?\d+/.test(u.pathname)) return true;
    } catch {
      // ignore
    }
    return Boolean(
      htmlHint &&
        /meta[^>]+name=["']generator["'][^>]+content=["'][^"']*Discourse|id=["']question-header["']/i.test(
          htmlHint.slice(0, 12000)
        )
    );
  },
  fetchStructured: async (url, ctx) => {
    if (REDDIT_RE.test(url.hostname)) return fetchRedditStructured(url, ctx);
    if (HN_RE.test(url.hostname)) return fetchHackerNewsStructured(url, ctx);
    if (SO_RE.test(url.hostname)) return fetchStackExchangeStructured(url, ctx);
    if (/\/t\/(?:[^/]+\/)?\d+/.test(url.pathname)) return fetchDiscourseStructured(url, ctx);
    return null;
  },
  extractFromHtml: async (html, url, ctx) => {
    try {
      const u = new URL(url);
      if (SO_RE.test(u.hostname) || /id=["']question-header["']/i.test(html.slice(0, 15000))) {
        return extractStackOverflowFromHtml(html, url, ctx.maxComments);
      }
      if (/meta[^>]+name=["']generator["'][^>]+content=["'][^"']*Discourse/i.test(html.slice(0, 12000))) {
        return fetchDiscourseStructured(u, ctx);
      }
    } catch {
      // ignore
    }
    return null;
  },
};

function collectRedditMedia(postListing: Record<string, unknown>, title: string, cleanPath: string) {
  const mediaItems: WebMediaItem[] = [];
  const seenImg = new Set<string>();
  const addMedia = (raw: string | undefined, caption?: string, width?: number, height?: number) => {
    const clean = safeExternalUrl(raw ? raw.replace(/&amp;/g, "&") : "");
    if (!clean || seenImg.has(clean)) return;
    seenImg.add(clean);
    mediaItems.push({ src: clean, originalUrl: clean, caption, width, height });
  };

  // Multi-image Reddit gallery (is_gallery + gallery_data + media_metadata)
  const galleryItems = (
    postListing.gallery_data as { items?: Array<{ media_id?: string; caption?: string }> } | undefined
  )?.items;
  const mediaMetadata = postListing.media_metadata as
    | Record<string, { s?: { u?: string; gif?: string; x?: number; y?: number } }>
    | undefined;
  if (Array.isArray(galleryItems) && mediaMetadata) {
    for (const gi of galleryItems) {
      const meta = gi.media_id ? mediaMetadata[gi.media_id] : undefined;
      const src = meta?.s?.u || meta?.s?.gif;
      if (src) addMedia(src, gi.caption?.trim() || undefined, meta?.s?.x, meta?.s?.y);
    }
  }

  const postUrl = safeExternalUrl(String(postListing.url || ""));
  if (mediaItems.length === 0 && postUrl && /\.(?:png|jpe?g|webp|gif)(?:\?|$)/i.test(postUrl)) {
    addMedia(postUrl);
  }
  const previewUrl = safeExternalUrl(
    (postListing.preview as { images?: Array<{ source?: { url?: string } }> } | undefined)?.images?.[0]
      ?.source?.url
  );
  if (mediaItems.length === 0 && previewUrl) addMedia(previewUrl);

  // Reddit native video (v.redd.it) or embedded external video link
  const videos: WebVideoItem[] = [];
  const redditVideo = (
    (postListing.secure_media as { reddit_video?: Record<string, unknown> } | undefined)?.reddit_video ||
    (postListing.media as { reddit_video?: Record<string, unknown> } | undefined)?.reddit_video
  );
  if (redditVideo && typeof redditVideo.fallback_url === "string") {
    const vSrc = safeExternalUrl(redditVideo.fallback_url.replace(/&amp;/g, "&"));
    if (vSrc) {
      const vw = typeof redditVideo.width === "number" ? redditVideo.width : undefined;
      const vh = typeof redditVideo.height === "number" ? redditVideo.height : undefined;
      videos.push({
        kind: "native",
        src: vSrc,
        provider: "reddit",
        poster: previewUrl || undefined,
        title,
        aspectRatio: vw && vh && vw / vh < 0.8 ? "9:16" : "16:9",
        durationSeconds: typeof redditVideo.duration === "number" ? redditVideo.duration : undefined,
        originalUrl: `https://www.reddit.com${cleanPath}`,
      });
    }
  } else if (postUrl && !REDDIT_RE.test(extractDomain(postUrl))) {
    const embed = buildSafeEmbedFromUrl(postUrl, { poster: previewUrl || undefined, title });
    if (embed) videos.push(embed);
  }
  return { videos, mediaItems, postUrl };
}
