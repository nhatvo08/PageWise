import { parseHTML } from "linkedom";
import sanitizeHtml from "sanitize-html";
import type { WebDocumentMeta, WebMediaItem, WebSectionMeta, WebVideoItem } from "@/core";
import {
  cleanHeadingTitle,
  collectHtmlBlocks,
  isBoldStandaloneParagraph,
  matchHeadingPattern,
  readBlockText,
  smartSplitFlowBlocks,
  type FlowBlock,
} from "../section-detector";
import {
  chunkSections,
  normalizeWhitespace,
  type ParsedDocument,
  type RenderedSection,
  type TocItem,
} from "../types";
import {
  archiveWebImages,
  extractImgSrcsFromHtml,
  rewriteHtmlMediaUrls,
} from "./media-archiver";
import {
  escapeHtml,
  normalizeCanonicalUrl,
  stripHtmlToText,
  type ExtractedWebPayload,
  type WebExtractOptions,
} from "./types";
import { createDocumentSanitizeOptions } from "../sanitize-html-options";

const WEB_SANITIZE_OPTS = createDocumentSanitizeOptions({
  extraTags: ["caption", "tfoot", "dl", "dt", "dd", "details", "summary", "kbd", "mark", "article", "main"],
  extraAttributes: {
    a: ["href", "title", "target", "rel"],
    ol: ["start"],
    mark: ["class"],
  },
});

function sanitizeWithMediaPlaceholders(html: string): string {
  // sanitize-html rejects relative "__PW_MEDIA__/" if schemes are restricted; allow it safely via https sentinel
  const token = "https://pw-local-media.invalid/";
  const staged = html.replace(/__PW_MEDIA__\//g, token);
  const clean = sanitizeHtml(staged, WEB_SANITIZE_OPTS);
  return clean.replaceAll(token, "__PW_MEDIA__/");
}

function roleLabel(role: WebSectionMeta["role"], locale: "vi" | "en", index: number): string {
  if (locale === "vi") {
    switch (role) {
      case "op":
        return "Bài gốc";
      case "accepted_answer":
        return "Câu trả lời được chọn";
      case "answer":
        return `Trả lời #${index}`;
      case "reply":
        return `Phản hồi #${index}`;
      case "comment":
        return `Bình luận #${index}`;
      default:
        return `Mục ${index}`;
    }
  }
  switch (role) {
    case "op":
      return "Original Post";
    case "accepted_answer":
      return "Accepted Answer";
    case "answer":
      return `Answer #${index}`;
    case "reply":
      return `Reply #${index}`;
    case "comment":
      return `Comment #${index}`;
    default:
      return `Section ${index}`;
  }
}

function estimateReadingMinutes(wordCount: number): number {
  return Math.max(1, Math.round(wordCount / 220));
}

function collectCandidateImageUrls(payload: ExtractedWebPayload): string[] {
  const allImgUrls: string[] = [];
  const push = (u?: string) => {
    if (u && u.trim()) allImgUrls.push(u.trim());
  };
  push(payload.coverImage);
  if (payload.articleHtml) allImgUrls.push(...extractImgSrcsFromHtml(payload.articleHtml));
  for (const g of payload.gallery || []) push(g.src);
  for (const v of payload.videos || []) push(v.poster);
  for (const item of payload.items || []) {
    allImgUrls.push(...extractImgSrcsFromHtml(item.html));
    for (const m of item.mediaUrls || []) push(m);
    for (const m of item.mediaItems || []) push(m.src);
    for (const v of item.videos || []) push(v.poster);
    push(item.sharedLink?.image);
    push(item.quotedPost?.image);
  }
  return allImgUrls;
}

function mapArchivedUrl(urlMap: Map<string, string>, raw?: string): string | undefined {
  if (!raw) return undefined;
  return urlMap.get(raw) || urlMap.get(raw.replace(/&amp;/g, "&")) || raw;
}

function mapMediaItems(
  items: WebMediaItem[] | undefined,
  fallbackUrls: string[] | undefined,
  urlMap: Map<string, string>
): WebMediaItem[] | undefined {
  const out: WebMediaItem[] = [];
  const seen = new Set<string>();
  const add = (entry: WebMediaItem) => {
    const mapped = mapArchivedUrl(urlMap, entry.src);
    if (!mapped || seen.has(mapped)) return;
    seen.add(mapped);
    out.push({
      ...entry,
      originalUrl: entry.originalUrl || (entry.src.startsWith("http") ? entry.src : undefined),
      src: mapped,
    });
  };
  for (const m of items || []) add(m);
  for (const u of fallbackUrls || []) add({ src: u });
  return out.length > 0 ? out : undefined;
}

function mapVideos(
  videos: WebVideoItem[] | undefined,
  urlMap: Map<string, string>
): WebVideoItem[] | undefined {
  if (!videos || videos.length === 0) return undefined;
  return videos.map((v) => ({
    ...v,
    poster: mapArchivedUrl(urlMap, v.poster),
  }));
}

function buildStructuredWebSections(
  payload: ExtractedWebPayload,
  urlMap: Map<string, string>,
  locale: "vi" | "en",
  maxComments: number
): { sections: RenderedSection[]; toc: TocItem[]; sectionMeta: WebSectionMeta[] } {
  const items = payload.items || [];
  const opItems = items.filter((i) => i.role === "op");
  const nonOpItems = items.filter((i) => i.role !== "op").slice(0, maxComments);
  const ordered = [...opItems, ...nonOpItems];

  const sections: RenderedSection[] = [];
  const toc: TocItem[] = [];
  const sectionMeta: WebSectionMeta[] = [];
  let commentCounter = 0;

  ordered.forEach((item, idx) => {
    const unitIndex = idx + 1;
    if (item.role !== "op") commentCounter++;
    const cleanHtml = sanitizeWithMediaPlaceholders(rewriteHtmlMediaUrls(item.html, urlMap));
    const mappedMediaItems = mapMediaItems(item.mediaItems, item.mediaUrls, urlMap);
    const mappedMedia = mappedMediaItems?.map((m) => m.src) || [];
    const mappedVideos = mapVideos(item.videos, urlMap);
    const mappedSharedLink = item.sharedLink
      ? { ...item.sharedLink, image: mapArchivedUrl(urlMap, item.sharedLink.image) }
      : undefined;
    const mappedQuotedPost = item.quotedPost
      ? { ...item.quotedPost, image: mapArchivedUrl(urlMap, item.quotedPost.image) }
      : undefined;

    const unitLabel = roleLabel(item.role, locale, item.role === "op" ? 1 : commentCounter);
    const scorePart = item.score !== undefined ? `${item.score >= 0 ? "+" : ""}${item.score}` : "";
    const heading =
      item.heading?.trim() ||
      (item.role === "op"
        ? payload.title
        : [item.author, scorePart].filter(Boolean).join(" · ") || unitLabel);

    const plainBody = normalizeWhitespace(stripHtmlToText(cleanHtml));
    const metaTag = `[${unitLabel}${item.author ? ` - ${item.author}` : ""}${
      item.score !== undefined ? ` | score: ${item.score}` : ""
    }${item.timestamp ? ` | ${item.timestamp}` : ""}]`;
    const quotedPlain = mappedQuotedPost?.text ? `\n[Quote] ${mappedQuotedPost.text}` : "";
    const linkPlain = mappedSharedLink?.title ? `\n[Link] ${mappedSharedLink.title}` : "";
    const ragHeader = [metaTag, plainBody, quotedPlain, linkPlain].filter(Boolean).join("\n");

    sections.push({
      unitIndex,
      unitLabel,
      heading,
      content: cleanHtml || `<p>${escapeHtml(plainBody || heading)}</p>`,
      plainText: ragHeader,
    });

    sectionMeta.push({
      unitIndex,
      role: item.role,
      itemId: item.id,
      parentId: item.parentId,
      depth: item.depth ?? 0,
      author: item.author,
      authorHandle: item.authorHandle,
      authorBadge: item.authorBadge,
      isOp: item.isOp ?? item.role === "op",
      timestamp: item.timestamp,
      score: item.score,
      replyCount: item.replyCount,
      permalink: item.permalink,
      mediaUrls: mappedMedia.length > 0 ? mappedMedia : undefined,
      mediaItems: mappedMediaItems,
      videos: mappedVideos,
      audios: item.audios && item.audios.length > 0 ? item.audios : undefined,
      sharedLink: mappedSharedLink,
      quotedPost: mappedQuotedPost,
      hashtags: item.hashtags && item.hashtags.length > 0 ? item.hashtags : undefined,
      collapsedByDefault: item.collapsedByDefault,
    });

    const isTocCandidate =
      item.role === "op" ||
      item.role === "accepted_answer" ||
      item.role === "answer" ||
      (item.depth ?? 0) === 0;
    if (isTocCandidate && toc.length < 30) {
      toc.push({
        id: `web-unit-${unitIndex}`,
        title: heading.slice(0, 90),
        unitIndex,
        level: item.role === "op" || item.role === "accepted_answer" ? 1 : 2,
        source: "structure",
      });
    }
  });

  return { sections, toc, sectionMeta };
}

function collectArticleFlowBlocks(cleanHtml: string): FlowBlock[] {
  const { document: cleanDoc } = parseHTML(`<div id="root">${cleanHtml}</div>`);
  const root = cleanDoc.getElementById("root");
  if (!root) return [];

  const flowBlocks: FlowBlock[] = [];
  for (const el of collectHtmlBlocks(root)) {
    const tag = el.tagName.toLowerCase();
    const text = readBlockText(el).replace(/\s+/g, " ").trim();
    let heading: FlowBlock["heading"];
    if (text) {
      if (/^h[1-6]$/.test(tag)) {
        const pat = matchHeadingPattern(text, { hasStrongVisual: true });
        heading = {
          title: cleanHeadingTitle(text),
          rawLevel: Math.min(4, Number(tag.slice(1))),
          source: "native",
          pattern: pat.matched ? pat : undefined,
        };
      } else if (tag === "p" && text.length <= 125) {
        const isBold = isBoldStandaloneParagraph(el);
        const pat = matchHeadingPattern(text, {
          hasStrongVisual: isBold,
          allowAllCaps: isBold,
        });
        if (pat.matched && (isBold || pat.confidence >= 0.86)) {
          heading = {
            title: cleanHeadingTitle(text),
            rawLevel: pat.rank,
            source: "structure",
            pattern: pat,
          };
        }
      }
    }
    flowBlocks.push({ html: el.outerHTML, text, heading });
  }
  return flowBlocks;
}

function buildArticleWebSections(
  payload: ExtractedWebPayload,
  urlMap: Map<string, string>,
  locale: "vi" | "en"
): { sections: RenderedSection[]; toc: TocItem[] } {
  const rewrittenHtml = rewriteHtmlMediaUrls(payload.articleHtml || "", urlMap);
  const cleanHtml = sanitizeWithMediaPlaceholders(rewrittenHtml);
  const flowBlocks = collectArticleFlowBlocks(cleanHtml);

  const split = smartSplitFlowBlocks({
    blocks: flowBlocks,
    fallbackTitle: payload.title,
    unitLabelPrefix: locale === "vi" ? "Mục" : "Section",
    idPrefix: "html-sec",
  });

  const fallbackBody =
    cleanHtml ||
    (payload.excerpt ? `<p>${escapeHtml(payload.excerpt)}</p>` : `<p>${escapeHtml(payload.title)}</p>`);

  const sections =
    split.sections.length > 0
      ? split.sections
      : [
          {
            unitIndex: 1,
            unitLabel: locale === "vi" ? "Mục 1" : "Section 1",
            heading: payload.title,
            content: fallbackBody,
            plainText: normalizeWhitespace(stripHtmlToText(fallbackBody)) || payload.title,
          },
        ];
  return { sections, toc: split.toc };
}

function buildWebDocumentMeta(opts: {
  payload: ExtractedWebPayload;
  sourceUrl: string | undefined;
  options: WebExtractOptions;
  sections: RenderedSection[];
  sectionMeta: WebSectionMeta[];
  urlMap: Map<string, string>;
  firstAssetRelativePath?: string;
}): WebDocumentMeta {
  const { payload, sourceUrl, options, sections, sectionMeta, urlMap, firstAssetRelativePath } = opts;
  const combinedText = sections.map((s) => s.plainText).join(" ").trim();
  const wordCount = combinedText ? combinedText.split(/\s+/).length : 0;
  const excerpt =
    payload.excerpt?.trim().slice(0, 260) ||
    stripHtmlToText(sections[0]?.content || "").slice(0, 220);

  const firstArchivedImg = firstAssetRelativePath
    ? `__PW_MEDIA__/${firstAssetRelativePath}`
    : undefined;
  const mappedVideos = mapVideos(payload.videos, urlMap);
  const mappedGallery = mapMediaItems(payload.gallery, undefined, urlMap);
  const coverImage =
    mapArchivedUrl(urlMap, payload.coverImage) ||
    mappedVideos?.[0]?.poster ||
    mappedGallery?.[0]?.src ||
    firstArchivedImg;
  const canonicalSource = payload.canonicalUrl || sourceUrl;
  const hasVideo = Boolean(
    (mappedVideos && mappedVideos.length > 0) ||
      sectionMeta.some((s) => Boolean(s.videos && s.videos.length > 0))
  );
  const uniqueImages = new Set<string>();
  for (const g of mappedGallery || []) uniqueImages.add(g.src);
  for (const s of sectionMeta) {
    for (const m of s.mediaUrls || []) uniqueImages.add(m);
  }
  if (uniqueImages.size === 0) {
    for (const s of sections) {
      for (const src of extractImgSrcsFromHtml(s.content)) uniqueImages.add(src);
    }
  }

  return {
    version: 1,
    kind: payload.kind,
    platform: payload.platform,
    siteName: payload.siteName || payload.domain,
    domain: payload.domain,
    canonicalUrl: canonicalSource ? normalizeCanonicalUrl(canonicalSource) : undefined,
    faviconUrl: payload.faviconUrl,
    coverImage,
    excerpt: excerpt || undefined,
    publishedAt: payload.publishedAt,
    fetchedAt: Date.now(),
    readingTimeMinutes: estimateReadingMinutes(wordCount),
    wordCount,
    groupName: payload.groupName,
    captureSource: options.captureSource || "url-static",
    stats: {
      ...payload.stats,
      comments:
        payload.stats?.comments ??
        (sectionMeta.length > 1 ? sectionMeta.length - 1 : undefined),
    },
    sectionMeta: sectionMeta.length > 0 ? sectionMeta : undefined,
    videos: mappedVideos,
    audios: payload.audios && payload.audios.length > 0 ? payload.audios : undefined,
    gallery: mappedGallery,
    hasVideo: hasVideo || undefined,
    imageCount: uniqueImages.size > 0 ? uniqueImages.size : undefined,
  };
}

export async function buildParsedWebDocument(
  payload: ExtractedWebPayload,
  sourceUrl: string | undefined,
  options: WebExtractOptions = {}
): Promise<ParsedDocument> {
  const locale = options.locale ?? "vi";
  const maxComments = options.maxComments ?? 100;
  const archiveEnabled = options.archiveImages ?? true;

  // 1. Collect all candidate image URLs across coverImage, items, and articleHtml
  const allImgUrls = collectCandidateImageUrls(payload);

  const archived = await archiveWebImages({
    urls: allImgUrls,
    clientAssets: options.clientAssets,
    enabled: archiveEnabled,
    refererUrl: sourceUrl || payload.canonicalUrl,
    signal: options.signal,
  });

  let sections: RenderedSection[] = [];
  let toc: TocItem[] = [];
  let sectionMeta: WebSectionMeta[] = [];

  if (payload.items && payload.items.length > 0) {
    // Structured Discussion / Forum / Q&A / Social flow
    const built = buildStructuredWebSections(payload, archived.urlMap, locale, maxComments);
    sections = built.sections;
    toc = built.toc;
    sectionMeta = built.sectionMeta;
  } else {
    // Article / Docs flow
    const built = buildArticleWebSections(payload, archived.urlMap, locale);
    sections = built.sections;
    toc = built.toc;
  }

  const webMeta = buildWebDocumentMeta({
    payload,
    sourceUrl,
    options,
    sections,
    sectionMeta,
    urlMap: archived.urlMap,
    firstAssetRelativePath: archived.assets[0]?.relativePath,
  });

  return {
    title: payload.title.trim() || payload.siteName || "Web Document",
    author: payload.author?.trim() || "",
    fileType: "html",
    totalUnits: sections.length,
    toc,
    sections,
    chunks: chunkSections(sections),
    mediaMeta: {
      web: webMeta,
      suggestedTags: payload.suggestedTags,
    },
    extractedMedia: archived.assets.length > 0 ? archived.assets : undefined,
  };
}
