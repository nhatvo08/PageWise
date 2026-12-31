import {
  buildFacebookVideoEmbedUrl,
  isAllowedVideoEmbedUrl,
  isFacebookReelUrl,
  isFacebookVideoUrl,
  type WebAudioItem,
  type WebVideoItem,
} from "@/core";
import { safeExternalUrl } from "./types";

function aspectFromDimensions(w?: number, h?: number): WebVideoItem["aspectRatio"] {
  if (!w || !h || w <= 0 || h <= 0) return "16:9";
  const ratio = w / h;
  if (ratio < 0.78) return "9:16";
  if (ratio < 1.15) return "1:1";
  if (ratio < 1.5) return "4:3";
  return "16:9";
}

type EmbedOptions = { poster?: string; title?: string; width?: number; height?: number };

export function buildSafeEmbedFromUrl(
  rawUrl: string,
  extra?: EmbedOptions
): WebVideoItem | null {
  const safe = safeExternalUrl(rawUrl);
  if (!safe) return null;
  try {
    const u = new URL(safe);
    const host = u.hostname.toLowerCase();
    const path = u.pathname;

    // Already an allowlisted official embed URL
    if (isAllowedVideoEmbedUrl(safe)) {
      return officialEmbed(safe, host, path, extra);
    }

    // YouTube watch / youtu.be / shorts
    if (/(^|\.)(youtube\.com|youtu\.be|youtube-nocookie\.com)$/i.test(host)) {
      return youtubeEmbed(u, host, path, extra);
    }

    // Vimeo
    if (/(^|\.)vimeo\.com$/i.test(host)) {
      const m = /\/(?:video\/)?(\d{5,15})/.exec(path);
      if (m?.[1]) {
        return {
          kind: "embed",
          embedUrl: `https://player.vimeo.com/video/${m[1]}`,
          provider: "vimeo",
          poster: extra?.poster,
          title: extra?.title,
          aspectRatio: aspectFromDimensions(extra?.width, extra?.height),
          originalUrl: safe,
        };
      }
    }

    // TikTok
    if (/(^|\.)tiktok\.com$/i.test(host)) {
      const m = /\/video\/(\d{8,25})/.exec(path);
      if (m?.[1]) {
        return {
          kind: "embed",
          embedUrl: `https://www.tiktok.com/embed/v2/${m[1]}`,
          provider: "tiktok",
          poster: extra?.poster,
          title: extra?.title,
          aspectRatio: "9:16",
          originalUrl: safe,
        };
      }
    }

    // Instagram
    if (/(^|\.)instagram\.com$/i.test(host)) {
      const m = /^\/(p|reel|reels|tv)\/([\w-]{5,30})/i.exec(path);
      if (m?.[1] && m?.[2]) {
        const seg = m[1].toLowerCase() === "reels" ? "reel" : m[1].toLowerCase();
        return {
          kind: "embed",
          embedUrl: `https://www.instagram.com/${seg}/${m[2]}/embed/`,
          provider: "instagram",
          poster: extra?.poster,
          title: extra?.title,
          aspectRatio: seg === "reel" ? "9:16" : "4:3",
          originalUrl: safe,
        };
      }
    }

    // Bilibili
    if (/(^|\.)bilibili\.com$/i.test(host)) {
      const bv = /\/video\/(BV[0-9A-Za-z]+)/i.exec(path)?.[1];
      if (bv) {
        return {
          kind: "embed",
          embedUrl: `https://player.bilibili.com/player.html?bvid=${encodeURIComponent(bv)}&high_quality=1&autoplay=0`,
          provider: "bilibili",
          poster: extra?.poster,
          title: extra?.title,
          aspectRatio: "16:9",
          originalUrl: safe,
        };
      }
    }

    // Loom
    if (/(^|\.)loom\.com$/i.test(host)) {
      const id = /^\/(?:share|embed)\/([\w-]{8,40})/i.exec(path)?.[1];
      if (id) {
        return {
          kind: "embed",
          embedUrl: `https://www.loom.com/embed/${id}`,
          provider: "loom",
          poster: extra?.poster,
          title: extra?.title,
          aspectRatio: "16:9",
          originalUrl: safe,
        };
      }
    }

    // Dailymotion
    if (/(^|\.)(dailymotion\.com|dai\.ly)$/i.test(host)) {
      const id = host.includes("dai.ly")
        ? path.split("/").filter(Boolean)[0]
        : /\/video\/([\w-]+)/i.exec(path)?.[1];
      if (id && /^[\w-]{4,20}$/.test(id)) {
        return {
          kind: "embed",
          embedUrl: `https://geo.dailymotion.com/player.html?video=${encodeURIComponent(id)}`,
          provider: "dailymotion",
          poster: extra?.poster,
          title: extra?.title,
          aspectRatio: "16:9",
          originalUrl: safe,
        };
      }
    }

    // Streamable
    if (/(^|\.)streamable\.com$/i.test(host)) {
      const id = /^\/(?:e\/)?([\w-]{4,16})/i.exec(path)?.[1];
      if (id) {
        return {
          kind: "embed",
          embedUrl: `https://streamable.com/e/${id}`,
          provider: "streamable",
          poster: extra?.poster,
          title: extra?.title,
          aspectRatio: "16:9",
          originalUrl: safe,
        };
      }
    }

    // Facebook video / reel / watch
    if (isFacebookVideoUrl(safe)) {
      return {
        kind: "embed",
        embedUrl: buildFacebookVideoEmbedUrl(safe),
        provider: "facebook",
        poster: extra?.poster,
        title: extra?.title,
        aspectRatio: extra?.width && extra?.height
          ? aspectFromDimensions(extra.width, extra.height)
          : isFacebookReelUrl(safe)
            ? "9:16"
            : "16:9",
        originalUrl: safe,
      };
    }
  } catch {
    return null;
  }
  return null;
}

export interface DocumentMediaHarvest {
  videos: WebVideoItem[];
  audios: WebAudioItem[];
  ogImages: string[];
  ldImages: string[];
}

function addUniqueVideo(out: WebVideoItem[], seen: Set<string>, item: WebVideoItem | null) {
  if (!item) return;
  const key = item.src || item.embedUrl;
  if (!key || seen.has(key)) return;
  seen.add(key);
  out.push(item);
}

function collectJsonLdMedia(
  document: Document,
  pageUrl: string,
  videos: WebVideoItem[],
  seenVideos: Set<string>,
  ldImages: string[]
) {
  const pushImg = (v: unknown) => {
    if (typeof v === "string") {
      const u = safeExternalUrl(v, pageUrl);
      if (u && !ldImages.includes(u)) ldImages.push(u);
    } else if (Array.isArray(v)) {
      for (const item of v) pushImg(item);
    } else if (v && typeof v === "object" && "url" in v) {
      pushImg((v as { url?: unknown }).url);
    }
  };

  for (const script of Array.from(document.querySelectorAll('script[type="application/ld+json"]'))) {
    try {
      const parsed: unknown = JSON.parse(script.textContent || "");
      const entries = Array.isArray(parsed) ? parsed : [parsed];
      for (const raw of entries) {
        if (!raw || typeof raw !== "object") continue;
        const entry = raw as Record<string, unknown>;
        const graph = Array.isArray(entry["@graph"]) ? entry["@graph"] : [];
        for (const cand of [entry, entry.mainEntity, ...graph]) {
          if (!cand || typeof cand !== "object") continue;
          const node = cand as Record<string, unknown>;
          pushImg(node.image);
          const typeVal = String(node["@type"] || "");
          if (/VideoObject/i.test(typeVal)) {
            const contentUrl = safeExternalUrl(typeof node.contentUrl === "string" ? node.contentUrl : "", pageUrl);
            const embedUrlRaw = typeof node.embedUrl === "string" ? node.embedUrl : "";
            const thumb = Array.isArray(node.thumbnailUrl)
              ? safeExternalUrl(String(node.thumbnailUrl[0] || ""), pageUrl)
              : safeExternalUrl(typeof node.thumbnailUrl === "string" ? node.thumbnailUrl : "", pageUrl);
            const title = typeof node.name === "string" ? node.name.trim() : undefined;
            if (contentUrl && /\.(?:mp4|webm|m4v|mov)(?:\?|$)/i.test(contentUrl)) {
              const fallback = embedUrlRaw ? buildSafeEmbedFromUrl(embedUrlRaw)?.embedUrl : undefined;
              addUniqueVideo(videos, seenVideos, {
                kind: "native",
                src: contentUrl,
                embedUrl: fallback,
                poster: thumb || undefined,
                title,
                aspectRatio: "16:9",
                originalUrl: pageUrl,
              });
            } else if (embedUrlRaw) {
              addUniqueVideo(
                videos,
                seenVideos,
                buildSafeEmbedFromUrl(embedUrlRaw, { poster: thumb || undefined, title })
              );
            }
          }
        }
      }
    } catch {
      // ignore malformed JSON-LD
    }
  }
}

/**
 * Extracts videos, audio, and metadata images from a parsed DOM BEFORE
 * cleanup/Readability strips <video>, <iframe>, and <script> tags.
 */
export function extractMediaFromDocument(
  document: Document,
  pageUrl: string
): DocumentMediaHarvest {
  const videos: WebVideoItem[] = [];
  const seenVideos = new Set<string>();
  const audios: WebAudioItem[] = [];
  const seenAudios = new Set<string>();
  const ogImages: string[] = [];
  const ldImages: string[] = [];

  collectElementVideos(document, pageUrl, videos, seenVideos);

  // 4. OpenGraph video & multi-image metadata
  for (const meta of Array.from(
    document.querySelectorAll(
      'meta[property="og:image"], meta[property="og:image:secure_url"], meta[name="twitter:image"]'
    )
  )) {
    const u = safeExternalUrl(meta.getAttribute("content"), pageUrl);
    if (u && !ogImages.includes(u)) ogImages.push(u);
  }

  const ogVideoUrl =
    safeExternalUrl(
      document.querySelector('meta[property="og:video:secure_url"]')?.getAttribute("content") ||
        document.querySelector('meta[property="og:video:url"]')?.getAttribute("content") ||
        document.querySelector('meta[property="og:video"]')?.getAttribute("content"),
      pageUrl
    ) || "";
  const ogVideoType =
    document.querySelector('meta[property="og:video:type"]')?.getAttribute("content")?.toLowerCase() || "";
  const ogW = Number(document.querySelector('meta[property="og:video:width"]')?.getAttribute("content") || 0) || undefined;
  const ogH = Number(document.querySelector('meta[property="og:video:height"]')?.getAttribute("content") || 0) || undefined;

  if (ogVideoUrl) {
    if (ogVideoType.includes("mp4") || ogVideoType.includes("webm") || /\.(?:mp4|webm|m4v)(?:\?|$)/i.test(ogVideoUrl)) {
      addUniqueVideo(videos, seenVideos, {
        kind: "native",
        src: ogVideoUrl,
        poster: ogImages[0],
        aspectRatio: aspectFromDimensions(ogW, ogH),
        originalUrl: pageUrl,
      });
    } else {
      addUniqueVideo(
        videos,
        seenVideos,
        buildSafeEmbedFromUrl(ogVideoUrl, { poster: ogImages[0], width: ogW, height: ogH })
      );
    }
  }

  // 5. Native <audio> elements
  for (const audio of Array.from(document.querySelectorAll("audio"))) {
    const sourceEl = audio.querySelector("source[src]");
    const rawSrc = audio.getAttribute("src") || sourceEl?.getAttribute("src") || "";
    const src = safeExternalUrl(rawSrc, pageUrl);
    if (!src || seenAudios.has(src)) continue;
    seenAudios.add(src);
    audios.push({
      src,
      title: audio.getAttribute("title") || audio.getAttribute("aria-label") || undefined,
      mimeType: sourceEl?.getAttribute("type") || undefined,
    });
  }

  // 6. JSON-LD VideoObject & image[]
  collectJsonLdMedia(document, pageUrl, videos, seenVideos, ldImages);

  return {
    videos: videos.slice(0, 12),
    audios: audios.slice(0, 8),
    ogImages: ogImages.slice(0, 20),
    ldImages: ldImages.slice(0, 30),
  };
}

function officialEmbed(safe: string, host: string, path: string, extra?: EmbedOptions): WebVideoItem {
  const provider = host.includes("facebook")
    ? "facebook"
    : host.includes("youtube")
      ? "youtube"
      : host.includes("vimeo")
        ? "vimeo"
        : host.includes("tiktok")
          ? "tiktok"
          : host.includes("instagram")
            ? "instagram"
            : host.includes("bilibili")
              ? "bilibili"
              : host.includes("loom")
                ? "loom"
                : "embed";
  const isVertical =
    provider === "tiktok" ||
    (provider === "instagram" && /\/reel\//i.test(path)) ||
    (provider === "facebook" && /reel|share%2Fr/i.test(safe));
  return {
    kind: "embed",
    embedUrl: safe,
    provider,
    poster: extra?.poster,
    title: extra?.title,
    aspectRatio: extra?.width && extra?.height
      ? aspectFromDimensions(extra.width, extra.height)
      : isVertical
        ? "9:16"
        : "16:9",
    originalUrl: safe,
  };
}

function youtubeEmbed(u: URL, host: string, path: string, extra?: EmbedOptions): WebVideoItem | null {
  let id = "";
  let isShort = false;
  if (host.includes("youtu.be")) {
    id = path.split("/").filter(Boolean)[0] || "";
  } else if (/^\/shorts\/([\w-]{6,20})/i.test(path)) {
    id = /^\/shorts\/([\w-]{6,20})/i.exec(path)?.[1] || "";
    isShort = true;
  } else if (/^\/embed\/([\w-]{6,20})/i.test(path)) {
    id = /^\/embed\/([\w-]{6,20})/i.exec(path)?.[1] || "";
  } else {
    id = u.searchParams.get("v") || "";
  }
  if (/^[\w-]{6,20}$/.test(id)) {
    const embedUrl = `https://www.youtube-nocookie.com/embed/${id}`;
    return {
      kind: "embed",
      embedUrl,
      provider: "youtube",
      poster: extra?.poster || `https://i.ytimg.com/vi/${id}/hqdefault.jpg`,
      title: extra?.title,
      aspectRatio: isShort ? "9:16" : "16:9",
      originalUrl: `https://www.youtube.com/watch?v=${id}`,
    };
  }
  return null;
}

function collectElementVideos(
  document: Document, pageUrl: string, videos: WebVideoItem[], seenVideos: Set<string>
): void {
  // 1. Harvest Playwright-preserved video markers (<div data-pw-video="1">)
  for (const el of Array.from(document.querySelectorAll('[data-pw-video="1"]'))) {
    const src = safeExternalUrl(el.getAttribute("data-src"), pageUrl);
    const embedRaw = el.getAttribute("data-embed-url") || "";
    const poster = safeExternalUrl(el.getAttribute("data-poster"), pageUrl) || undefined;
    const width = Number(el.getAttribute("data-width") || 0) || undefined;
    const height = Number(el.getAttribute("data-height") || 0) || undefined;
    const embedItem = embedRaw ? buildSafeEmbedFromUrl(embedRaw, { poster, width, height }) : null;
    if (src) {
      addUniqueVideo(videos, seenVideos, {
        kind: "native",
        src,
        embedUrl: embedItem?.embedUrl,
        provider: embedItem?.provider || "html5",
        poster,
        aspectRatio: aspectFromDimensions(width, height),
        originalUrl: pageUrl,
      });
    } else if (embedItem) {
      addUniqueVideo(videos, seenVideos, embedItem);
    }
  }

  // 2. Native <video> elements
  for (const video of Array.from(document.querySelectorAll("video"))) {
    const sourceEl = video.querySelector("source[src]");
    const rawSrc =
      video.getAttribute("src") ||
      video.getAttribute("data-src") ||
      sourceEl?.getAttribute("src") ||
      "";
    const src = safeExternalUrl(rawSrc, pageUrl);
    if (!src || src.startsWith("blob:")) continue;
    const poster = safeExternalUrl(video.getAttribute("poster"), pageUrl) || undefined;
    const width = Number(video.getAttribute("width") || 0) || undefined;
    const height = Number(video.getAttribute("height") || 0) || undefined;
    addUniqueVideo(videos, seenVideos, {
      kind: "native",
      src,
      provider: "html5",
      poster,
      title: video.getAttribute("title") || video.getAttribute("aria-label") || undefined,
      aspectRatio: aspectFromDimensions(width, height),
      originalUrl: pageUrl,
    });
  }

  // 3. Allowlisted video <iframe> embeds
  for (const iframe of Array.from(document.querySelectorAll("iframe"))) {
    const raw = iframe.getAttribute("src") || iframe.getAttribute("data-src") || "";
    const resolved = safeExternalUrl(raw, pageUrl);
    if (!resolved) continue;
    const width = Number(iframe.getAttribute("width") || 0) || undefined;
    const height = Number(iframe.getAttribute("height") || 0) || undefined;
    const title = iframe.getAttribute("title") || undefined;
    addUniqueVideo(videos, seenVideos, buildSafeEmbedFromUrl(resolved, { title, width, height }));
  }
}
