import type { WebArchetype, WebPlatformId } from "@/core";

export interface PlatformVisualMeta {
  label: string;
  color: string;
}

const WEB_PLATFORM_VISUAL: Record<WebPlatformId, PlatformVisualMeta> = {
  facebook: { label: "Facebook", color: "#1877f2" },
  x: { label: "X / Twitter", color: "#111827" },
  instagram: { label: "Instagram", color: "#e1306c" },
  tiktok: { label: "TikTok", color: "#0f172a" },
  linkedin: { label: "LinkedIn", color: "#0a66c2" },
  threads: { label: "Threads", color: "#1f2937" },
  youtube: { label: "YouTube", color: "#dc2626" },
  vimeo: { label: "Vimeo", color: "#1ab7ea" },
  bilibili: { label: "Bilibili", color: "#fb7299" },
  reddit: { label: "Reddit", color: "#ff4500" },
  hackernews: { label: "Hacker News", color: "#f97316" },
  stackoverflow: { label: "Stack Overflow", color: "#f48024" },
  discourse: { label: "Discourse", color: "#6366f1" },
  xenforo: { label: "Forum", color: "#0284c7" },
  vbulletin: { label: "Forum", color: "#0369a1" },
  github: { label: "GitHub", color: "#24292f" },
  arxiv: { label: "arXiv", color: "#b91c1c" },
  wikipedia: { label: "Wikipedia", color: "#4b5563" },
  notion: { label: "Notion", color: "#111827" },
  substack: { label: "Substack", color: "#ff6719" },
  medium: { label: "Medium", color: "#1f2937" },
  devto: { label: "DEV", color: "#111827" },
  generic: { label: "Web", color: "#d97706" },
};

export function webKindTranslationKey(kind: WebArchetype) {
  switch (kind) {
    case "forum":
      return "webKindForum" as const;
    case "qa":
      return "webKindQa" as const;
    case "social":
      return "webKindSocial" as const;
    case "docs":
      return "webKindDocs" as const;
    case "media":
      return "webKindMedia" as const;
    default:
      return "webKindArticle" as const;
  }
}

export function formatPlatformBadge(platform: WebPlatformId, domain?: string): PlatformVisualMeta {
  const base = WEB_PLATFORM_VISUAL[platform] || WEB_PLATFORM_VISUAL.generic;
  if (platform === "xenforo" || platform === "vbulletin") {
    if (domain?.includes("voz.vn")) return { label: "VOZ", color: "#1d4ed8" };
    if (domain?.includes("tinhte.vn")) return { label: "Tinhte", color: "#0ea5e9" };
    if (domain?.includes("otofun")) return { label: "Otofun", color: "#dc2626" };
  }
  return base;
}
