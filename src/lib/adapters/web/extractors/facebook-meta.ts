export interface ParsedFacebookOgTitle {
  headline: string;
  authorFromOg: string;
  views?: number;
  likes?: number;
}

function parseCompactCount(raw: string): number | undefined {
  const clean = raw.trim().replace(/\s+/g, "").replace(",", ".");
  const m = /^(\d+(?:\.\d+)?)([kKmMbB])?$/.exec(clean);
  if (!m) return undefined;
  const num = Number(m[1]);
  if (!Number.isFinite(num)) return undefined;
  const suffix = (m[2] || "").toLowerCase();
  if (suffix === "k") return Math.round(num * 1_000);
  if (suffix === "m") return Math.round(num * 1_000_000);
  if (suffix === "b") return Math.round(num * 1_000_000_000);
  return Math.round(num);
}

export function parseFacebookOgTitle(ogTitle: string): ParsedFacebookOgTitle {
  const normalized = ogTitle.replace(/\r?\n+/g, " · ").replace(/\s+/g, " ").trim();
  if (!normalized || /^(?:facebook|log in|đăng nhập)/i.test(normalized)) {
    return { headline: "", authorFromOg: "" };
  }
  const segments = normalized
    .split(/\s*\|\s*/)
    .map((s) => s.trim())
    .filter(Boolean);

  let views: number | undefined;
  let likes: number | undefined;
  if (segments.length >= 2 && /lượt xem|views|cảm xúc|reactions|likes|bình luận/i.test(segments[0])) {
    const statSeg = segments.shift()!;
    const vMatch = /([\d.,]+\s*[kKmMbB]?)\s*(?:lượt xem|views?)/i.exec(statSeg);
    const lMatch = /([\d.,]+\s*[kKmMbB]?)\s*(?:cảm xúc|reactions?|likes?|lượt thích)/i.exec(statSeg);
    if (vMatch?.[1]) views = parseCompactCount(vMatch[1]);
    if (lMatch?.[1]) likes = parseCompactCount(lMatch[1]);
  }

  let authorFromOg = "";
  if (segments.length >= 2) {
    const last = segments[segments.length - 1];
    if (/^facebook$/i.test(last)) {
      segments.pop();
    } else if (last.length <= 64) {
      authorFromOg = segments.pop()!;
    }
  } else if (segments.length === 1 && /^facebook$/i.test(segments[0])) {
    segments.pop();
  }

  return {
    headline: segments.join(" | ").trim(),
    authorFromOg,
    views,
    likes,
  };
}

export function cleanCanonicalFacebookUrl(rawUrl: string): string {
  try {
    const u = new URL(rawUrl);
    for (const key of ["rdid", "share_url", "mibextid", "fbclid", "__cft__[0]", "__tn__"]) {
      u.searchParams.delete(key);
    }
    return u.href;
  } catch {
    return rawUrl;
  }
}
