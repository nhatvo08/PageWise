import type {
  WebDocumentStats,
  WebMediaItem,
  WebQuotedPost,
  WebSharedLinkCard,
  WebVideoItem,
} from "@/core";
import { buildFacebookVideoEmbedUrl, isFacebookReelUrl, isFacebookVideoUrl } from "@/core";
import { extractDomain, safeExternalUrl } from "../types";

export interface FacebookEmbeddedData {
  messageText?: string;
  seoTitle?: string;
  shareableUrl?: string;
  author?: string;
  groupName?: string;
  publishedAt?: string;
  images: WebMediaItem[];
  videos: WebVideoItem[];
  sharedLink?: WebSharedLinkCard;
  quotedPost?: WebQuotedPost;
  stats?: WebDocumentStats;
}

function unescapeJsonString(raw: string): string {
  try {
    return JSON.parse(`"${raw.replace(/\\/g, "\\").replace(/"/g, '\\"')}"`) as string;
  } catch {
    return raw
      .replace(/\\\//g, "/")
      .replace(/\\n/g, "\n")
      .replace(/\\r/g, "")
      .replace(/\\t/g, " ")
      .replace(/\\u([0-9a-fA-F]{4})/g, (_, hex: string) => String.fromCharCode(parseInt(hex, 16)))
      .replace(/&amp;/g, "&");
  }
}

function decodeJsonLiteral(raw: string): string {
  try {
    return JSON.parse(`"${raw}"`) as string;
  } catch {
    return unescapeJsonString(raw);
  }
}

/** Canonical deduplication key for fbcdn image URLs (same photo id across resized variants). */
export function fbMediaIdentity(url: string): string {
  try {
    const u = new URL(url);
    const filename = u.pathname.split("/").pop() || u.pathname;
    const idMatch = /(\d{6,}_n)\b/i.exec(filename);
    if (idMatch?.[1]) return idMatch[1];
    return `${u.hostname}${u.pathname}`;
  } catch {
    return url;
  }
}

function extractTargetFacebookVideoId(pageUrl: string): string | null {
  try {
    const u = new URL(pageUrl);
    const pathMatch = /\/(?:reel|reels|videos)\/(\d{6,25})/i.exec(u.pathname);
    if (pathMatch?.[1]) return pathMatch[1];
    const vParam = u.searchParams.get("v");
    if (vParam && /^\d{6,25}$/.test(vParam)) return vParam;
  } catch {
    // ignore
  }
  return null;
}

function isTinyOrUiFbImage(url: string, width?: number, height?: number): boolean {
  if (!url || url.startsWith("data:image/svg")) return true;
  if (
    /emoji\.php|rsrc\.php\/v\d+\/.*\.(?:png|svg)|static\.xx\.fbcdn\.net\/images\/emoji|\/safe_image\.php\?.*w=(?:[1-6]\d)&/i.test(
      url
    )
  ) {
    return true;
  }
  if (/\/(?:p|s)(?:24|32|36|40|48|50|60|64|72|80|96|100|112|120)x(?:24|32|36|40|48|50|60|64|72|80|96|100|112|120)\//i.test(url)) {
    return true;
  }
  if ((width && width < 140) || (height && height < 140)) return true;
  return false;
}

function computeVideoAspectRatio(
  scope: string,
  pageUrl: string
): WebVideoItem["aspectRatio"] {
  const playbackMatch =
    /"playback_video"\s*:\s*\{[^{}]{0,220}?"aspect_ratio"\s*:\s*(\d+(?:\.\d+)?)/.exec(scope);
  if (playbackMatch?.[1]) {
    const r = Number(playbackMatch[1]);
    if (r > 0) {
      if (r < 0.78) return "9:16";
      if (r < 1.15) return "1:1";
      if (r < 1.5) return "4:3";
      return "16:9";
    }
  }
  const playbackDims =
    /"playback_video"\s*:\s*\{[^{}]{0,220}?"height"\s*:\s*(\d{2,4})[^{}]{0,60}?"width"\s*:\s*(\d{2,4})/.exec(
      scope
    ) ||
    /"playback_video"\s*:\s*\{[^{}]{0,220}?"width"\s*:\s*(\d{2,4})[^{}]{0,60}?"height"\s*:\s*(\d{2,4})/.exec(
      scope
    );
  let dimW = 0;
  let dimH = 0;
  if (playbackDims) {
    const firstIsHeight = playbackDims[0].indexOf('"height"') < playbackDims[0].indexOf('"width"');
    dimH = Number(firstIsHeight ? playbackDims[1] : playbackDims[2]);
    dimW = Number(firstIsHeight ? playbackDims[2] : playbackDims[1]);
  } else {
    dimW = Number(/"original_width"\s*:\s*(\d{2,4})/.exec(scope)?.[1] || 0);
    dimH = Number(/"original_height"\s*:\s*(\d{2,4})/.exec(scope)?.[1] || 0);
  }
  if (dimW > 0 && dimH > 0) {
    const ratio = dimW / dimH;
    if (ratio < 0.78) return "9:16";
    if (ratio < 1.15) return "1:1";
    if (ratio < 1.5) return "4:3";
    return "16:9";
  }
  return isFacebookReelUrl(pageUrl) ? "9:16" : "16:9";
}

function sliceTargetVideoScope(blob: string, targetVideoId: string | null): string {
  if (!targetVideoId) return blob;
  const markers = [
    `"video":{"id":"${targetVideoId}"`,
    `"id":"${targetVideoId}","first_frame_thumbnail"`,
    `"video_id":"${targetVideoId}"`,
    `"id":"${targetVideoId}"`,
  ];
  for (const marker of markers) {
    const idx = blob.indexOf(marker);
    if (idx !== -1) {
      return blob.slice(Math.max(0, idx - 2_000), Math.min(blob.length, idx + 28_000));
    }
  }
  return blob;
}

function extractVideoFromScripts(
  scope: string,
  pageUrl: string,
  shareableUrl?: string
): WebVideoItem[] {
  const videos: WebVideoItem[] = [];
  const seen = new Set<string>();
  const videoKeys = [
    "browser_native_hd_url",
    "playable_url_quality_hd",
    "hd_src_no_ratelimit",
    "hd_src",
    "browser_native_sd_url",
    "playable_url",
    "sd_src_no_ratelimit",
    "sd_src",
  ];

  const firstFrameMatch = /"first_frame_thumbnail"\s*:\s*"((?:[^"\\]|\\.)+)"/.exec(scope);
  const posterMatch =
    firstFrameMatch ||
    /"(?:preferred_thumbnail|thumbnailImage|poster_image)"\s*:\s*\{\s*(?:"image"\s*:\s*\{)?[^{}]{0,220}?"uri"\s*:\s*"((?:[^"\\]|\\.)+)"/.exec(
      scope
    );
  const poster = posterMatch?.[1]
    ? safeExternalUrl(decodeJsonLiteral(posterMatch[1]), pageUrl) || undefined
    : undefined;

  const aspectRatio = computeVideoAspectRatio(scope, pageUrl);
  const durationRaw = Number(
    /"(?:playable_duration_in_ms|length_in_second)"\s*:\s*(\d+(?:\.\d+)?)/.exec(scope)?.[1] || 0
  );
  const durationSeconds =
    durationRaw > 0
      ? durationRaw > 10_000
        ? Math.round(durationRaw / 1000)
        : Math.round(durationRaw)
      : undefined;

  const isEmbedDisabled = /"embeddable"\s*:\s*false\b/.test(scope.slice(0, 6_000));
  const canonicalVideoUrl = shareableUrl || pageUrl;

  for (const key of videoKeys) {
    const re = new RegExp(`"${key}"\\s*:\\s*"((?:[^"\\\\]|\\\\.)+)"`, "g");
    let m: RegExpExecArray | null;
    while ((m = re.exec(scope)) !== null) {
      const candidate = safeExternalUrl(decodeJsonLiteral(m[1]), pageUrl);
      if (!candidate || seen.has(candidate)) continue;
      if (!/fbcdn\.net|facebook\.com|\.mp4/i.test(candidate)) continue;
      seen.add(candidate);
      videos.push({
        kind: "native",
        src: candidate,
        embedUrl: isEmbedDisabled ? undefined : buildFacebookVideoEmbedUrl(canonicalVideoUrl),
        provider: "facebook",
        poster,
        aspectRatio,
        durationSeconds,
        originalUrl: canonicalVideoUrl,
      });
      if (videos.length >= 2) return videos;
      break;
    }
    if (videos.length > 0 && key.includes("hd")) break;
  }

  return videos;
}

function extractSubattachmentImages(
  blob: string,
  pageUrl: string,
  excludeKeys: Set<string>,
  skipVideoThumbnails: boolean
): WebMediaItem[] {
  const images: WebMediaItem[] = [];
  const seenKeys = new Set<string>(excludeKeys);

  const photoRe =
    /"(?:photo_image|viewer_image|full_width_image|image)"\s*:\s*\{[^{}]{0,260}?"uri"\s*:\s*"((?:[^"\\]|\\.)+)"(?:[^{}]{0,160}?"width"\s*:\s*(\d+))?(?:[^{}]{0,120}?"height"\s*:\s*(\d+))?/g;
  let m: RegExpExecArray | null;
  while ((m = photoRe.exec(blob)) !== null) {
    const rawUrl = decodeJsonLiteral(m[1]);
    const url = safeExternalUrl(rawUrl, pageUrl);
    if (!url || !/fbcdn\.net|fbsbx\.com/i.test(url)) continue;
    // t15.5256-10 URLs are video-frame thumbnails (often from "Recommended Next Videos" feeds)
    if (skipVideoThumbnails && /\/t15\.5256-10\//i.test(url)) continue;
    const width = m[2] ? Number(m[2]) : undefined;
    const height = m[3] ? Number(m[3]) : undefined;
    if (isTinyOrUiFbImage(url, width, height)) continue;
    const key = fbMediaIdentity(url);
    if (seenKeys.has(key)) continue;
    seenKeys.add(key);

    const windowSlice = blob.slice(Math.max(0, m.index - 220), Math.min(blob.length, m.index + 420));
    const capMatch = /"accessibility_caption"\s*:\s*"((?:[^"\\]|\\.)+)"/.exec(windowSlice);
    const caption = capMatch?.[1] ? decodeJsonLiteral(capMatch[1]).trim() : undefined;

    images.push({
      src: url,
      originalUrl: url,
      width,
      height,
      alt: caption,
      caption: caption && caption.length <= 220 ? caption : undefined,
    });
    if (images.length >= 40) break;
  }

  return images;
}

function extractPostTextFromScripts(blob: string): string | undefined {
  const patterns = [
    /"comet_sections"[\s\S]{0,1200}?"message"\s*:\s*\{\s*"text"\s*:\s*"((?:[^"\\]|\\.)+)"/g,
    /"message"\s*:\s*\{\s*"text"\s*:\s*"((?:[^"\\]|\\.)+)"/g,
    /"caption"\s*:\s*\{\s*"text"\s*:\s*"((?:[^"\\]|\\.)+)"/g,
  ];
  let best = "";
  for (const re of patterns) {
    let m: RegExpExecArray | null;
    while ((m = re.exec(blob)) !== null) {
      const text = decodeJsonLiteral(m[1]).trim();
      if (text.length > best.length && text.length <= 50_000) {
        best = text;
      }
    }
    if (best.length >= 40) break;
  }
  return best || undefined;
}

function extractSharedLinkAndQuote(
  blob: string,
  pageUrl: string,
  primaryMessage?: string
): { sharedLink?: WebSharedLinkCard; quotedPost?: WebQuotedPost } {
  let sharedLink: WebSharedLinkCard | undefined;
  let quotedPost: WebQuotedPost | undefined;

  const linkMatch =
    /"story_attachment"[\s\S]{0,1500}?"title_with_entities"\s*:\s*\{\s*"text"\s*:\s*"((?:[^"\\]|\\.)+)"[\s\S]{0,600}?"url"\s*:\s*"((?:[^"\\]|\\.)+)"/.exec(
      blob
    );
  if (linkMatch?.[1] && linkMatch?.[2]) {
    const rawUrl = decodeJsonLiteral(linkMatch[2]);
    const url = safeExternalUrl(rawUrl, pageUrl);
    if (url && !/(^|\.)facebook\.com$/i.test(extractDomain(url))) {
      sharedLink = {
        url,
        title: decodeJsonLiteral(linkMatch[1]).trim(),
        domain: extractDomain(url),
      };
    }
  }

  // Only match non-null attached_story objects (ignore `"attached_story":null`!)
  const attachedMatch = /"attached_story"\s*:\s*\{/.exec(blob);
  if (attachedMatch) {
    const slice = blob.slice(attachedMatch.index, attachedMatch.index + 2500);
    const qTextRaw = /"message"\s*:\s*\{\s*"text"\s*:\s*"((?:[^"\\]|\\.)+)"/.exec(slice)?.[1];
    const qAuthor = /"actors"\s*:\s*\[\s*\{[^{}]{0,220}?"name"\s*:\s*"((?:[^"\\]|\\.)+)"/.exec(slice)?.[1];
    if (qTextRaw) {
      const qText = decodeJsonLiteral(qTextRaw).trim().slice(0, 1200);
      const normPrimary = (primaryMessage || "").replace(/\s+/g, " ").trim().toLowerCase();
      const normQuote = qText.replace(/\s+/g, " ").trim().toLowerCase();
      if (qText && normQuote !== normPrimary && (!normPrimary || !normPrimary.includes(normQuote))) {
        quotedPost = {
          author: qAuthor ? decodeJsonLiteral(qAuthor).trim() : undefined,
          text: qText,
        };
      }
    }
  }

  return { sharedLink, quotedPost };
}

/**
 * Safely scans embedded Facebook Relay/Comet JSON scripts for high-res videos,
 * multi-photo attachments, post message text, stats, shared links, and quoted posts.
 * For Reels and Videos, anchors strictly on the target video ID to avoid scraping
 * captions or thumbnails from recommended "Up Next" feed entries.
 */
export function extractFacebookEmbeddedJson(html: string, pageUrl: string): FacebookEmbeddedData {
  const targetVideoId = extractTargetFacebookVideoId(pageUrl);
  const isVideoPage = Boolean(targetVideoId) || isFacebookVideoUrl(pageUrl);

  const prioritizedChunks: string[] = [];
  const secondaryChunks: string[] = [];
  const scriptRe = /<script\b[^>]*>([\s\S]*?)<\/script>/gi;
  let total = 0;
  let m: RegExpExecArray | null;
  while ((m = scriptRe.exec(html)) !== null) {
    const body = m[1];
    if (
      !body ||
      !/playable_url|browser_native|subattachments|photo_image|comet_sections|reaction_count|attached_story|short_form_video_context|"message"\s*:\s*\{\s*"text"/i.test(
        body
      )
    ) {
      continue;
    }
    if (targetVideoId && body.includes(targetVideoId)) {
      prioritizedChunks.push(body);
    } else {
      secondaryChunks.push(body);
    }
    total += body.length;
    if (total >= 2_500_000) break;
  }

  const allChunks = [...prioritizedChunks, ...secondaryChunks];
  if (allChunks.length === 0) {
    return { images: [], videos: [] };
  }
  const fullBlob = allChunks.join("\n");
  const primaryBlob = prioritizedChunks.length > 0 ? prioritizedChunks.join("\n") : fullBlob;
  const videoScope = sliceTargetVideoScope(primaryBlob, targetVideoId);

  const shareableRaw = /"shareable_url"\s*:\s*"((?:[^"\\]|\\.)+)"/.exec(videoScope)?.[1];
  const shareableUrl = shareableRaw
    ? safeExternalUrl(decodeJsonLiteral(shareableRaw), pageUrl) || undefined
    : undefined;

  const seoTitleRaw =
    /"seo_llm_content"\s*:\s*\{[^{}]{0,200}?"title"\s*:\s*"((?:[^"\\]|\\.)+)"/.exec(videoScope)?.[1];
  const seoTitle = seoTitleRaw ? decodeJsonLiteral(seoTitleRaw).trim() : undefined;

  let videos = extractVideoFromScripts(videoScope, pageUrl, shareableUrl);
  if (videos.length === 0 && videoScope !== fullBlob) {
    videos = extractVideoFromScripts(fullBlob, pageUrl, shareableUrl);
  }

  const posterKeys = new Set(
    videos.map((v) => (v.poster ? fbMediaIdentity(v.poster) : "")).filter(Boolean)
  );
  // On dedicated Video/Reel pages, never dump unrelated suggested-video thumbnails into photo gallery
  const images =
    isVideoPage && videos.length > 0
      ? []
      : extractSubattachmentImages(fullBlob, pageUrl, posterKeys, videos.length > 0);

  // On Reel/Video pages, only extract message text from the target video's own scope (avoid "Next Reels")
  const messageText = isVideoPage
    ? extractPostTextFromScripts(videoScope)
    : extractPostTextFromScripts(fullBlob);

  const ownerRaw =
    /"video_owner"\s*:\s*\{[^{}]{0,260}?"name"\s*:\s*"((?:[^"\\]|\\.)+)"/.exec(videoScope)?.[1] ||
    /"actors"\s*:\s*\[\s*\{[^{}]{0,260}?"name"\s*:\s*"((?:[^"\\]|\\.)+)"/.exec(videoScope)?.[1] ||
    /"actors"\s*:\s*\[\s*\{[^{}]{0,260}?"name"\s*:\s*"((?:[^"\\]|\\.)+)"/.exec(fullBlob)?.[1];
  const author = ownerRaw ? decodeJsonLiteral(ownerRaw).trim() : undefined;

  const groupRaw =
    /"(?:target_group|group)"\s*:\s*\{[^{}]{0,260}?"name"\s*:\s*"((?:[^"\\]|\\.)+)"/.exec(videoScope)?.[1] ||
    /"(?:target_group|group)"\s*:\s*\{[^{}]{0,260}?"name"\s*:\s*"((?:[^"\\]|\\.)+)"/.exec(fullBlob)?.[1];
  const groupName = groupRaw ? decodeJsonLiteral(groupRaw).trim() : undefined;

  const createdSec = Number(
    /"creation_time"\s*:\s*(\d{9,11})\b/.exec(videoScope)?.[1] ||
      /"creation_time"\s*:\s*(\d{9,11})\b/.exec(fullBlob)?.[1] ||
      0
  );
  const publishedAt = createdSec > 1_000_000_000 ? new Date(createdSec * 1000).toISOString() : undefined;

  const statsScope = isVideoPage ? videoScope : fullBlob;
  const stats = parseFacebookStats(statsScope);

  const { sharedLink, quotedPost } = isVideoPage
    ? {}
    : extractSharedLinkAndQuote(fullBlob, pageUrl, messageText);

  return {
    messageText,
    seoTitle,
    shareableUrl,
    author,
    groupName,
    publishedAt,
    images,
    videos,
    sharedLink,
    quotedPost,
    stats,
  };
}

function parseFacebookStats(statsScope: string) {
  const likes = Number(/"reaction_count"\s*:\s*\{\s*"count"\s*:\s*(\d+)/.exec(statsScope)?.[1] || 0) || undefined;
  const comments = Number(/"total_comment_count"\s*:\s*(\d+)/.exec(statsScope)?.[1] || 0) || undefined;
  const shares = Number(/"share_count"\s*:\s*\{\s*"count"\s*:\s*(\d+)/.exec(statsScope)?.[1] || 0) || undefined;
  const stats =
    likes !== undefined || comments !== undefined || shares !== undefined
      ? { likes, comments, shares }
      : undefined;
  return stats;
}
