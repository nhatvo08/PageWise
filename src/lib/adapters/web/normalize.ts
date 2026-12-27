import { parseHTML } from "linkedom";
import sanitizeHtml from "sanitize-html";
import type { WebDocumentMeta, WebSectionMeta } from "@/core";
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

export const WEB_SANITIZE_OPTS: sanitizeHtml.IOptions = {
  allowedTags: [
    "h1", "h2", "h3", "h4", "h5", "h6",
    "p", "br", "hr", "blockquote", "pre", "code",
    "ul", "ol", "li", "strong", "b", "em", "i", "u", "s", "sub", "sup",
    "table", "caption", "thead", "tbody", "tfoot", "tr", "th", "td",
    "dl", "dt", "dd", "details", "summary", "kbd", "mark",
    "a", "img", "figure", "figcaption", "span", "div", "article", "section", "main",
  ],
  allowedAttributes: {
    a: ["href", "title", "target", "rel"],
    img: ["src", "alt", "title"],
    ol: ["start"],
    th: ["colspan", "rowspan"],
    td: ["colspan", "rowspan"],
  },
  allowedClasses: {
    code: ["mermaid", /^language-[a-z0-9_+-]+$/i],
    pre: ["mermaid", /^language-[a-z0-9_+-]+$/i],
    div: ["mermaid"],
  },
  allowedSchemes: ["http", "https", "mailto"],
  allowedSchemesByTag: {
    img: ["http", "https", "data"],
  },
  transformTags: {
    img: (tagName, attribs) => {
      if (attribs.src && /^data:image\/svg\+xml/i.test(attribs.src.trim())) {
        const rest = { ...attribs };
        delete rest.src;
        return { tagName, attribs: rest };
      }
      return { tagName, attribs };
    },
  },
};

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

export async function buildParsedWebDocument(
  payload: ExtractedWebPayload,
  sourceUrl: string | undefined,
  options: WebExtractOptions = {}
): Promise<ParsedDocument> {
  const locale = options.locale ?? "vi";
  const maxComments = options.maxComments ?? 100;
  const archiveEnabled = options.archiveImages ?? true;

  // 1. Collect all candidate image URLs across coverImage, items, and articleHtml
  const allImgUrls: string[] = [];
  if (payload.coverImage) allImgUrls.push(payload.coverImage);
  if (payload.articleHtml) allImgUrls.push(...extractImgSrcsFromHtml(payload.articleHtml));
  for (const item of payload.items || []) {
    allImgUrls.push(...extractImgSrcsFromHtml(item.html));
    for (const m of item.mediaUrls || []) allImgUrls.push(m);
  }

  const archived = await archiveWebImages({
    urls: allImgUrls,
    clientAssets: options.clientAssets,
    enabled: archiveEnabled,
    refererUrl: sourceUrl || payload.canonicalUrl,
    signal: options.signal,
  });

  const mapUrl = (raw?: string) => {
    if (!raw) return undefined;
    return archived.urlMap.get(raw) || archived.urlMap.get(raw.replace(/&amp;/g, "&")) || raw;
  };

  let sections: RenderedSection[] = [];
  let toc: TocItem[] = [];
  const sectionMeta: WebSectionMeta[] = [];

  if (payload.items && payload.items.length > 0) {
    // Structured Discussion / Forum / Q&A / Social flow
    const opItems = payload.items.filter((i) => i.role === "op");
    const nonOpItems = payload.items.filter((i) => i.role !== "op").slice(0, maxComments);
    const ordered = [...opItems, ...nonOpItems];

    let commentCounter = 0;
    ordered.forEach((item, idx) => {
      const unitIndex = idx + 1;
      if (item.role !== "op") commentCounter++;
      const rewrittenHtml = rewriteHtmlMediaUrls(item.html, archived.urlMap);
      const cleanHtml = sanitizeWithMediaPlaceholders(rewrittenHtml);
      const mappedMedia = (item.mediaUrls || [])
        .map((m) => mapUrl(m))
        .filter((m): m is string => Boolean(m));

      const unitLabel = roleLabel(item.role, locale, item.role === "op" ? 1 : commentCounter);
      const heading =
        item.heading?.trim() ||
        (item.role === "op"
          ? payload.title
          : [item.author, item.score !== undefined ? `${item.score >= 0 ? "+" : ""}${item.score}` : ""]
              .filter(Boolean)
              .join(" · ") || unitLabel);

      const plainBody = normalizeWhitespace(stripHtmlToText(cleanHtml));
      const ragHeader = [
        `[${unitLabel}${item.author ? ` - ${item.author}` : ""}${
          item.score !== undefined ? ` | score: ${item.score}` : ""
        }${item.timestamp ? ` | ${item.timestamp}` : ""}]`,
        plainBody,
      ]
        .filter(Boolean)
        .join("\n");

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
        collapsedByDefault: item.collapsedByDefault,
      });

      if (
        item.role === "op" ||
        item.role === "accepted_answer" ||
        item.role === "answer" ||
        (item.depth ?? 0) === 0
      ) {
        if (toc.length < 30) {
          toc.push({
            id: `web-unit-${unitIndex}`,
            title: heading.slice(0, 90),
            unitIndex,
            level: item.role === "op" ? 1 : item.role === "accepted_answer" ? 1 : 2,
            source: "structure",
          });
        }
      }
    });
  } else {
    // Article / Docs flow
    const rewrittenHtml = rewriteHtmlMediaUrls(payload.articleHtml || "", archived.urlMap);
    const cleanHtml = sanitizeWithMediaPlaceholders(rewrittenHtml);
    const { document: cleanDoc } = parseHTML(`<div id="root">${cleanHtml}</div>`);
    const root = cleanDoc.getElementById("root");
    const flowBlocks: FlowBlock[] = [];

    if (root) {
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
    }

    const split = smartSplitFlowBlocks({
      blocks: flowBlocks,
      fallbackTitle: payload.title,
      unitLabelPrefix: locale === "vi" ? "Mục" : "Section",
      idPrefix: "html-sec",
    });

    sections =
      split.sections.length > 0
        ? split.sections
        : [
            {
              unitIndex: 1,
              unitLabel: locale === "vi" ? "Mục 1" : "Section 1",
              heading: payload.title,
              content: cleanHtml,
              plainText: normalizeWhitespace(stripHtmlToText(cleanHtml)),
            },
          ];
    toc = split.toc;
  }

  const combinedText = sections.map((s) => s.plainText).join(" ").trim();
  const wordCount = combinedText ? combinedText.split(/\s+/).length : 0;
  const excerpt =
    payload.excerpt?.trim().slice(0, 260) ||
    stripHtmlToText(sections[0]?.content || "").slice(0, 220);

  const firstArchivedImg = archived.assets[0]
    ? `__PW_MEDIA__/${archived.assets[0].relativePath}`
    : undefined;
  const coverImage = mapUrl(payload.coverImage) || firstArchivedImg;

  const webMeta: WebDocumentMeta = {
    version: 1,
    kind: payload.kind,
    platform: payload.platform,
    siteName: payload.siteName || payload.domain,
    domain: payload.domain,
    canonicalUrl: payload.canonicalUrl
      ? normalizeCanonicalUrl(payload.canonicalUrl)
      : sourceUrl
        ? normalizeCanonicalUrl(sourceUrl)
        : undefined,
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
  };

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
