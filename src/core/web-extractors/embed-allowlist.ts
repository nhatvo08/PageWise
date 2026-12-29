/**
 * Pure client-safe official video embed allowlist and Facebook video URL helpers.
 * Zero Node/DB/feature imports allowed inside src/core/.
 */

const ALLOWED_EMBED_HOST_PATTERNS: ReadonlyArray<RegExp> = [
  /^(?:www\.)?facebook\.com$/i,
  /^web\.facebook\.com$/i,
  /^(?:www\.)?youtube-nocookie\.com$/i,
  /^(?:www\.)?youtube\.com$/i,
  /^player\.vimeo\.com$/i,
  /^(?:www\.)?tiktok\.com$/i,
  /^(?:www\.)?instagram\.com$/i,
  /^player\.bilibili\.com$/i,
  /^geo\.dailymotion\.com$/i,
  /^(?:www\.)?dailymotion\.com$/i,
  /^(?:www\.)?loom\.com$/i,
  /^streamable\.com$/i,
  /^player\.twitch\.tv$/i,
  /^rumble\.com$/i,
];

/**
 * Validates that an iframe embed URL belongs strictly to an official,
 * allowlisted media provider over HTTPS with no embedded credentials.
 */
export function isAllowedVideoEmbedUrl(rawUrl: string | undefined | null): boolean {
  if (!rawUrl || typeof rawUrl !== "string") return false;
  try {
    const u = new URL(rawUrl.trim());
    if (u.protocol !== "https:" || u.username || u.password) return false;
    const host = u.hostname.toLowerCase();
    if (!ALLOWED_EMBED_HOST_PATTERNS.some((re) => re.test(host))) return false;
    if (host.includes("facebook.com")) return /^\/plugins\/(?:video|post)\.php$/i.test(u.pathname);
    if (host.includes("youtube")) return /^\/embed\/[\w-]{6,20}$/i.test(u.pathname);
    if (host === "player.vimeo.com") return /^\/video\/\d+/i.test(u.pathname);
    if (host.includes("tiktok.com")) return /^\/embed\/v2\/\d+/i.test(u.pathname);
    if (host.includes("instagram.com")) return /^\/(?:p|reel|tv)\/[\w-]+\/embed\/?$/i.test(u.pathname);
    if (host === "player.bilibili.com") return /^\/player\.html$/i.test(u.pathname);
    if (host.includes("dailymotion.com")) return /^\/(?:player\.html|embed\/video\/[\w-]+)/i.test(u.pathname);
    if (host.includes("loom.com")) return /^\/embed\/[\w-]+/i.test(u.pathname);
    if (host === "streamable.com") return /^\/e\/[\w-]+/i.test(u.pathname);
    if (host === "player.twitch.tv") return u.pathname === "/";
    if (host === "rumble.com") return /^\/embed\/[\w-]+/i.test(u.pathname);
    return false;
  } catch {
    return false;
  }
}

export function isFacebookVideoUrl(rawUrl: string): boolean {
  try {
    const u = new URL(rawUrl);
    const host = u.hostname.toLowerCase();
    if (/(^|\.)fb\.watch$/i.test(host)) return true;
    if (!/(^|\.)(facebook\.com|fb\.com)$/i.test(host)) return false;
    const p = u.pathname.toLowerCase();
    return (
      /^\/(?:watch|reel|reels|share\/[vr]|[^/]+\/videos|videos)\b/.test(p) ||
      p === "/watch" ||
      p === "/watch/" ||
      Boolean(u.searchParams.get("v"))
    );
  } catch {
    return false;
  }
}

export function isFacebookReelUrl(rawUrl: string): boolean {
  try {
    const u = new URL(rawUrl);
    return /^\/(?:reel|reels|share\/r)\b/i.test(u.pathname);
  } catch {
    return false;
  }
}

export function buildFacebookVideoEmbedUrl(rawUrl: string): string {
  let cleanHref = rawUrl;
  try {
    const u = new URL(rawUrl);
    for (const key of ["rdid", "share_url", "mibextid", "fbclid", "__cft__[0]", "__tn__"]) {
      u.searchParams.delete(key);
    }
    cleanHref = u.href;
  } catch {
    // keep rawUrl
  }
  return `https://www.facebook.com/plugins/video.php?href=${encodeURIComponent(cleanHref)}&show_text=false&t=0`;
}
