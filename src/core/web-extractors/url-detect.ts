/**
 * Pure client-safe URL intelligence: instant platform & format detection.
 * Zero Node/DB/feature imports allowed inside src/core/.
 */

import type { WebArchetype, WebPlatformId } from "./index";
import { isFacebookReelUrl, isFacebookVideoUrl } from "./embed-allowlist";

export {
  buildFacebookVideoEmbedUrl,
  isAllowedVideoEmbedUrl,
  isFacebookReelUrl,
  isFacebookVideoUrl,
} from "./embed-allowlist";

export type DirectFileKind =
  | "pdf"
  | "office"
  | "image"
  | "video"
  | "audio"
  | "code"
  | "subtitle"
  | "feed";

export interface DetectedUrlInfo {
  valid: boolean;
  normalizedUrl: string;
  domain: string;
  platform: WebPlatformId;
  kind: WebArchetype;
  subtype?: string;
  labelVi: string;
  labelEn: string;
  badgeColor: string;
  hintVi: string;
  hintEn: string;
  isVideo?: boolean;
  isDirectFile?: boolean;
  directFileKind?: DirectFileKind;
  mayRequireLogin?: boolean;
}

function parseCandidateUrl(raw: string): URL | null {
  const cleaned = raw
    .replace(/[\u200B-\u200D\uFEFF]/g, "")
    .replace(/\u00A0/g, " ")
    .trim()
    .replace(/^<(.+)>$/, "$1")
    .trim();
  if (!cleaned || /[\r\n\s\\]/.test(cleaned)) return null;
  if (/^[a-z][a-z\d+.-]*:/i.test(cleaned) && !/^https?:\/\//i.test(cleaned)) return null;
  const candidate = /^https?:\/\//i.test(cleaned)
    ? cleaned
    : `https://${cleaned.replace(/^\/\//, "")}`;
  try {
    const u = new URL(candidate);
    if (!/^https?:$/.test(u.protocol) || u.username || u.password || !u.hostname.includes(".")) return null;
    return u;
  } catch {
    return null;
  }
}

interface DirectRule {
  test: (path: string, domain: string) => boolean;
  kind: WebArchetype;
  directFileKind: DirectFileKind;
  isVideo?: boolean;
  labelVi: string;
  labelEn: string;
  badgeColor: string;
  hintVi: string;
  hintEn: string;
}

const DIRECT_FILE_RULES: readonly DirectRule[] = [
  {
    test: (p, d) => /\.pdf$/i.test(p) || (/arxiv\.org$/i.test(d) && /^\/pdf\//i.test(p)),
    kind: "docs", directFileKind: "pdf", badgeColor: "#dc2626",
    labelVi: "Tài liệu PDF", labelEn: "PDF Document",
    hintVi: "Tải trực tiếp tệp PDF vào trình đọc & tạo chỉ mục tìm kiếm.",
    hintEn: "Downloads the PDF directly into the reader and indexes pages.",
  },
  {
    test: (p) => /\.(?:docx|pptx|epub|xlsx|xls|csv|tsv)$/i.test(p),
    kind: "docs", directFileKind: "office", badgeColor: "#2563eb",
    labelVi: "Tài liệu Office / Ebook", labelEn: "Office / Ebook File",
    hintVi: "Nhập trực tiếp tệp tài liệu để đọc, ghi chú và hỏi đáp AI.",
    hintEn: "Imports the remote document directly for reading and AI study.",
  },
  {
    test: (p) => /\.(?:png|jpe?g|webp|gif|avif|bmp)$/i.test(p),
    kind: "media", directFileKind: "image", badgeColor: "#0d9488",
    labelVi: "Hình ảnh trực tiếp", labelEn: "Direct Image",
    hintVi: "Lưu ảnh vào thư viện để xem rõ nét, phóng to và phân tích AI Vision.",
    hintEn: "Saves the image for zoom viewing and AI Vision analysis.",
  },
  {
    test: (p) => /\.(?:mp4|webm|mov|m4v|ogv)$/i.test(p),
    kind: "media", directFileKind: "video", isVideo: true, badgeColor: "#7c3aed",
    labelVi: "Video trực tiếp", labelEn: "Direct Video",
    hintVi: "Hiển thị trình phát video trực tiếp ngay trong trình đọc học liệu.",
    hintEn: "Opens with an inline video player directly in the reader.",
  },
  {
    test: (p) => /\.(?:mp3|wav|m4a|ogg|aac|flac)$/i.test(p),
    kind: "media", directFileKind: "audio", badgeColor: "#0891b2",
    labelVi: "Âm thanh / Podcast", labelEn: "Direct Audio",
    hintVi: "Hiển thị trình phát âm thanh trực tiếp trong trình đọc.",
    hintEn: "Opens with an inline audio player in the reader.",
  },
  {
    test: (p) => /\.(?:srt|vtt)$/i.test(p),
    kind: "docs", directFileKind: "subtitle", badgeColor: "#4f46e5",
    labelVi: "Phụ đề SRT / VTT", labelEn: "Subtitle File",
    hintVi: "Tự động chuyển thành bản chép lời theo mốc thời gian.",
    hintEn: "Automatically converts subtitles into timestamped study units.",
  },
  {
    test: (p) => /\.(?:rss|atom)$/i.test(p) || /\/(?:rss|feed|atom)(?:\.xml)?\/?$/i.test(p),
    kind: "article", directFileKind: "feed", badgeColor: "#ea580c",
    labelVi: "Nguồn tin RSS / Atom", labelEn: "RSS / Atom Feed",
    hintVi: "Trích xuất danh sách bài viết sạch từ nguồn tin RSS/Atom.",
    hintEn: "Extracts readable articles from this RSS/Atom feed.",
  },
  {
    test: (p) => /\.(?:md|markdown|txt|json|ya?ml|xml|toml|ts|tsx|js|jsx|py|go|rs|java|c|cpp|cs|sql|css|sh)$/i.test(p),
    kind: "docs", directFileKind: "code", badgeColor: "#334155",
    labelVi: "Mã nguồn / Văn bản", labelEn: "Code / Text File",
    hintVi: "Hiển thị mã nguồn hoặc văn bản với tô màu cú pháp rõ ràng.",
    hintEn: "Displays source code or plain text with clean syntax highlighting.",
  },
];

interface SiteRule {
  match: (host: string, path: string, href: string) => boolean;
  build: (host: string, path: string, href: string) => Omit<DetectedUrlInfo, "valid" | "normalizedUrl" | "domain">;
}

const SITE_RULES: readonly SiteRule[] = [
  {
    match: (h) => /(^|\.)(facebook\.com|fb\.com|fb\.watch)$/i.test(h),
    build: (_h, _p, href) => {
      const isReel = isFacebookReelUrl(href);
      const isVid = isFacebookVideoUrl(href);
      return {
        platform: "facebook", kind: isVid ? "media" : "social",
        subtype: isReel ? "reel" : isVid ? "video" : "post",
        isVideo: isVid, mayRequireLogin: true, badgeColor: "#1877f2",
        labelVi: isReel ? "Facebook · Reel" : isVid ? "Facebook · Video" : "Facebook · Bài viết / Ảnh",
        labelEn: isReel ? "Facebook · Reel" : isVid ? "Facebook · Video" : "Facebook · Post / Photos",
        hintVi: isVid
          ? "Tự trích xuất video, ảnh bìa & phát trực tiếp (hoặc nhúng chính thức). Group kín có thể dùng Clipper / Dán HTML."
          : "Tự trích xuất nội dung, album nhiều ảnh, video & bình luận. Nếu bài kín, dùng Rich Paste hoặc Clipper.",
        hintEn: isVid
          ? "Extracts video stream/poster with automatic official Facebook embed fallback. Use Clipper or Rich Paste for private posts."
          : "Extracts post text, multi-photo gallery, embedded video & comments. Use Rich Paste or Clipper for private posts.",
      };
    },
  },
  {
    match: (h) => /(^|\.)(youtube\.com|youtu\.be|youtube-nocookie\.com)$/i.test(h),
    build: (_h, p) => {
      const isShort = /^\/shorts\//i.test(p);
      return {
        platform: "youtube", kind: "media", subtype: isShort ? "shorts" : "video", isVideo: true, badgeColor: "#dc2626",
        labelVi: isShort ? "YouTube · Shorts" : "YouTube · Video học tập",
        labelEn: isShort ? "YouTube · Shorts" : "YouTube · Video Study",
        hintVi: "Tự động lấy phụ đề theo mốc thời gian & mở trình học video tương tác.",
        hintEn: "Fetches timestamped captions and opens the interactive video study player.",
      };
    },
  },
  {
    match: (h) => /(^|\.)(x\.com|twitter\.com)$/i.test(h),
    build: () => ({
      platform: "x", kind: "social", badgeColor: "#111827",
      labelVi: "X (Twitter) · Bài đăng / Chuỗi", labelEn: "X (Twitter) · Post / Thread",
      hintVi: "Tự trích xuất bài viết, toàn bộ ảnh, video, bài trích dẫn (quote) và số liệu.",
      hintEn: "Extracts full post text, multi-photo gallery, video, quote post & stats.",
    }),
  },
  {
    match: (h) => /(^|\.)instagram\.com$/i.test(h),
    build: (_h, p) => {
      const isReel = /^\/(?:reel|reels|tv)\//i.test(p);
      return {
        platform: "instagram", kind: isReel ? "media" : "social", isVideo: isReel, mayRequireLogin: true, badgeColor: "#e1306c",
        labelVi: isReel ? "Instagram · Reel" : "Instagram · Bài viết / Album",
        labelEn: isReel ? "Instagram · Reel" : "Instagram · Post / Carousel",
        hintVi: "Tự trích xuất ảnh/video kèm trình phát nhúng Instagram.",
        hintEn: "Extracts media and captions with official Instagram embed support.",
      };
    },
  },
  {
    match: (h) => /(^|\.)tiktok\.com$/i.test(h),
    build: () => ({
      platform: "tiktok", kind: "media", subtype: "reel", isVideo: true, badgeColor: "#0f172a",
      labelVi: "TikTok · Video ngắn", labelEn: "TikTok · Short Video",
      hintVi: "Tự lấy thông tin qua oEmbed và hiển thị trình phát dọc 9:16 ngay trong trình đọc.",
      hintEn: "Fetches metadata via oEmbed with a vertical 9:16 inline player.",
    }),
  },
  {
    match: (h) => /(^|\.)threads\.(net|com)$/i.test(h),
    build: () => ({
      platform: "threads", kind: "social", badgeColor: "#1f2937",
      labelVi: "Threads · Bài viết", labelEn: "Threads · Post",
      hintVi: "Trích xuất bài viết, nhiều ảnh và phản hồi trên Threads.",
      hintEn: "Extracts post text, multi-image gallery, and replies from Threads.",
    }),
  },
  {
    match: (h) => /(^|\.)linkedin\.com$/i.test(h),
    build: () => ({
      platform: "linkedin", kind: "social", mayRequireLogin: true, badgeColor: "#0a66c2",
      labelVi: "LinkedIn · Bài viết", labelEn: "LinkedIn · Post",
      hintVi: "Trích xuất nội dung bài viết và hình ảnh công khai trên LinkedIn.",
      hintEn: "Extracts public LinkedIn article/post content and images.",
    }),
  },
  {
    match: (h) => /(^|\.)vimeo\.com$/i.test(h),
    build: () => ({
      platform: "vimeo", kind: "media", isVideo: true, badgeColor: "#1ab7ea",
      labelVi: "Vimeo · Video", labelEn: "Vimeo · Video",
      hintVi: "Tự lấy thông tin qua oEmbed và hiển thị trình phát Vimeo 16:9.",
      hintEn: "Fetches metadata via oEmbed with an inline 16:9 Vimeo player.",
    }),
  },
  {
    match: (h) => /(^|\.)bilibili\.com$/i.test(h),
    build: () => ({
      platform: "bilibili", kind: "media", isVideo: true, badgeColor: "#fb7299",
      labelVi: "Bilibili · Video", labelEn: "Bilibili · Video",
      hintVi: "Trích xuất mô tả và nhúng trình phát Bilibili trực tiếp.",
      hintEn: "Extracts metadata and embeds the Bilibili video player.",
    }),
  },
  {
    match: (h) => /(^|\.)reddit\.com$/i.test(h) || /^redd\.it$/i.test(h),
    build: () => ({
      platform: "reddit", kind: "forum", badgeColor: "#ff4500",
      labelVi: "Reddit · Thảo luận / Gallery", labelEn: "Reddit · Thread / Gallery",
      hintVi: "Lấy bài gốc, album nhiều ảnh, video Reddit & cây bình luận qua API.",
      hintEn: "Fetches OP, multi-image galleries, Reddit video & nested comments via API.",
    }),
  },
  {
    match: (h) => /^news\.ycombinator\.com$/i.test(h),
    build: () => ({
      platform: "hackernews", kind: "forum", badgeColor: "#f97316",
      labelVi: "Hacker News · Thảo luận", labelEn: "Hacker News · Discussion",
      hintVi: "Lấy toàn bộ cây bình luận sạch qua Algolia API.",
      hintEn: "Fetches structured discussion threads via Algolia API.",
    }),
  },
  {
    match: (h) => /(^|\.)(stackoverflow\.com|stackexchange\.com|superuser\.com|serverfault\.com|askubuntu\.com)$/i.test(h),
    build: () => ({
      platform: "stackoverflow", kind: "qa", badgeColor: "#f48024",
      labelVi: "Stack Overflow · Hỏi đáp", labelEn: "Stack Overflow · Q&A",
      hintVi: "Tách rõ câu hỏi, câu trả lời được chọn và số điểm bình chọn.",
      hintEn: "Extracts question, accepted answer, code blocks, and votes.",
    }),
  },
  {
    match: (h) => /(^|\.)(voz\.vn|tinhte\.vn|otofun\.net|webtretho\.com|vn-z\.vn)$/i.test(h),
    build: () => ({
      platform: "xenforo", kind: "forum", badgeColor: "#0284c7",
      labelVi: "Diễn đàn · Chủ đề nhiều trang", labelEn: "Forum · Multi-page Thread",
      hintVi: "Tự gom bài gốc, ảnh và bình luận (hỗ trợ nhiều trang trong Tùy chọn nâng cao).",
      hintEn: "Extracts OP, images, and replies across forum pages.",
    }),
  },
  {
    match: (h) => /(^|\.)arxiv\.org$/i.test(h),
    build: () => ({
      platform: "arxiv", kind: "docs", badgeColor: "#b91c1c",
      labelVi: "arXiv · Bài báo khoa học", labelEn: "arXiv · Research Paper",
      hintVi: "Trích xuất tiêu đề, tác giả, tóm tắt học thuật & liên kết tải bản PDF gốc.",
      hintEn: "Extracts title, authors, abstract, subjects, and direct PDF link.",
    }),
  },
  {
    match: (h) => /(^|\.)(github\.com|gist\.github\.com)$/i.test(h),
    build: (_h, p) => {
      const isIssue = /\/(issues|pull)\/\d+/i.test(p);
      return {
        platform: "github", kind: isIssue ? "forum" : "docs", badgeColor: "#24292f",
        labelVi: isIssue ? "GitHub · Issue / PR" : "GitHub · Tài liệu / Mã nguồn",
        labelEn: isIssue ? "GitHub · Issue / PR" : "GitHub · Repo / Code",
        hintVi: isIssue
          ? "Lấy nội dung Issue/PR và toàn bộ thảo luận qua GitHub API."
          : "Trích xuất README, Gist hoặc tệp mã nguồn kèm tô màu cú pháp.",
        hintEn: isIssue
          ? "Fetches issue/PR body and all discussion comments via GitHub API."
          : "Extracts README, Gist, or source code with syntax highlighting.",
      };
    },
  },
  {
    match: (h) => /(^|\.)wikipedia\.org$/i.test(h),
    build: () => ({
      platform: "wikipedia", kind: "docs", badgeColor: "#4b5563",
      labelVi: "Wikipedia · Bách khoa", labelEn: "Wikipedia · Encyclopedia",
      hintVi: "Tự dọn sạch khung điều hướng, giữ nguyên mục lục, bảng và hình minh họa.",
      hintEn: "Strips navigation chrome while keeping TOC, tables, and figures.",
    }),
  },
  {
    match: (h) => /(^|\.)notion\.site$/i.test(h),
    build: () => ({
      platform: "notion", kind: "docs", badgeColor: "#111827",
      labelVi: "Notion · Trang công khai", labelEn: "Notion · Public Page",
      hintVi: "Tự render nội dung trang Notion công khai kèm ảnh và cấu trúc đề mục.",
      hintEn: "Renders public Notion page content with images and headings.",
    }),
  },
  {
    match: (h) => /(^|\.)(substack\.com|medium\.com|dev\.to)$/i.test(h),
    build: (h) => {
      const p: WebPlatformId = h.includes("substack") ? "substack" : h.includes("medium") ? "medium" : "devto";
      return {
        platform: p, kind: "article", badgeColor: p === "substack" ? "#ff6719" : "#1f2937",
        labelVi: p === "substack" ? "Substack · Bản tin" : p === "medium" ? "Medium · Bài viết" : "DEV · Bài kỹ thuật",
        labelEn: p === "substack" ? "Substack · Newsletter" : p === "medium" ? "Medium · Article" : "DEV · Tech Article",
        hintVi: "Trích xuất bài viết sạch, giữ khối mã, ảnh minh họa và video nhúng.",
        hintEn: "Extracts clean prose, code blocks, illustrations, and embedded video.",
      };
    },
  },
  {
    match: (_h, p) => /\/t\/(?:[^/]+\/)?\d+/.test(p),
    build: () => ({
      platform: "discourse", kind: "forum", badgeColor: "#6366f1",
      labelVi: "Diễn đàn · Chủ đề thảo luận", labelEn: "Forum · Discussion Topic",
      hintVi: "Tự nhận diện cấu trúc diễn đàn & trích xuất cây bình luận.",
      hintEn: "Detects forum thread structure and extracts replies cleanly.",
    }),
  },
];

export function detectWebUrlInfo(rawUrl: string): DetectedUrlInfo | null {
  const u = parseCandidateUrl(rawUrl);
  if (!u) return null;

  const host = u.hostname.toLowerCase();
  const domain = host.replace(/^www\./, "");
  const path = u.pathname;
  const base = { valid: true, normalizedUrl: u.href, domain };

  for (const rule of DIRECT_FILE_RULES) {
    if (rule.test(path.toLowerCase(), domain)) {
      return {
        ...base,
        platform: "generic",
        kind: rule.kind,
        isDirectFile: true,
        directFileKind: rule.directFileKind,
        isVideo: rule.isVideo,
        labelVi: rule.labelVi,
        labelEn: rule.labelEn,
        badgeColor: rule.badgeColor,
        hintVi: rule.hintVi,
        hintEn: rule.hintEn,
      };
    }
  }

  for (const rule of SITE_RULES) {
    if (rule.match(host, path, u.href)) {
      return { ...base, ...rule.build(host, path, u.href) };
    }
  }

  const isDocs = /^docs\.|developer\.mozilla\.org|readthedocs\.io/i.test(host) || /\/docs\//i.test(path);
  return {
    ...base,
    platform: "generic",
    kind: isDocs ? "docs" : "article",
    labelVi: isDocs ? "Tài liệu kỹ thuật" : "Trang web · Tự động nhận diện",
    labelEn: isDocs ? "Documentation" : "Web Page · Smart Detect",
    badgeColor: "#d97706",
    hintVi: "Tự động nhận diện bố cục bài viết, bộ sưu tập ảnh, video nhúng & tự bật JS khi cần.",
    hintEn: "Automatically detects article layout, photo galleries, embedded videos & JS rendering.",
  };
}
