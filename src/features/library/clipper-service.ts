import { z } from "zod";
import { ingestDocument, replaceDocumentContent, saveParsedDocument } from "@/lib/adapters";
import {
  extractWebFromHtml,
  extractWebFromStructuredClip,
  type ClientAssetInput,
} from "@/lib/adapters/web";
import {
  buildTranscriptMarkdown,
  extractYouTubeVideoId,
  fetchYouTubeTranscript,
} from "@/lib/adapters/media";
import { findDocumentBySourceUrl } from "./web-service";
import { createNote } from "@/features/notes/server";
import { ApiError } from "@/shared/api/route-handler";
import { isHttpUrl } from "@/lib/security/url-guard";
import { resolveSetting } from "@/features/settings/server";

const assetSchema = z.object({
  originalUrl: z.string().max(2048),
  dataUrl: z.string().max(4_500_000),
});

const mediaItemSchema = z.object({
  src: z.string().max(2048),
  originalUrl: z.string().max(2048).optional(),
  alt: z.string().max(500).optional(),
  caption: z.string().max(500).optional(),
  width: z.number().int().positive().optional(),
  height: z.number().int().positive().optional(),
});

const videoItemSchema = z.object({
  kind: z.enum(["native", "embed"]),
  src: z.string().max(2048).optional(),
  embedUrl: z.string().max(2048).optional(),
  provider: z.string().max(60).optional(),
  poster: z.string().max(2048).optional(),
  title: z.string().max(300).optional(),
  aspectRatio: z.enum(["16:9", "9:16", "4:3", "1:1"]).optional(),
  durationSeconds: z.number().nonnegative().optional(),
  originalUrl: z.string().max(2048).optional(),
});

const sharedLinkSchema = z.object({
  url: z.string().max(2048),
  title: z.string().max(300).optional(),
  description: z.string().max(600).optional(),
  domain: z.string().max(160).optional(),
  image: z.string().max(2048).optional(),
});

const quotedPostSchema = z.object({
  author: z.string().max(160).optional(),
  authorHandle: z.string().max(120).optional(),
  text: z.string().max(10_000),
  url: z.string().max(2048).optional(),
  timestamp: z.string().max(120).optional(),
  image: z.string().max(2048).optional(),
});

const structuredItemSchema = z.object({
  id: z.string().max(120).optional(),
  parentId: z.string().max(120).optional(),
  role: z.enum(["article", "op", "accepted_answer", "answer", "comment", "reply"]).optional(),
  depth: z.number().int().min(0).max(4).optional(),
  author: z.string().max(160).optional(),
  authorHandle: z.string().max(120).optional(),
  authorBadge: z.string().max(80).optional(),
  isOp: z.boolean().optional(),
  timestamp: z.string().max(120).optional(),
  score: z.number().finite().optional(),
  html: z.string().max(500_000).optional(),
  text: z.string().max(200_000).optional(),
  mediaUrls: z.array(z.string().max(2048)).max(60).optional(),
  mediaItems: z.array(mediaItemSchema).max(60).optional(),
  videos: z.array(videoItemSchema).max(12).optional(),
  sharedLink: sharedLinkSchema.optional(),
  quotedPost: quotedPostSchema.optional(),
  hashtags: z.array(z.string().max(60)).max(20).optional(),
});

const structuredClipSchema = z.object({
  kind: z.enum(["article", "forum", "qa", "social", "docs", "media"]).optional(),
  platform: z
    .enum([
      "facebook", "x", "instagram", "tiktok", "linkedin", "threads",
      "youtube", "vimeo", "bilibili", "reddit", "hackernews",
      "stackoverflow", "discourse", "xenforo", "vbulletin", "github",
      "arxiv", "wikipedia", "notion", "substack", "medium", "devto", "generic",
    ])
    .optional(),
  title: z.string().max(300).optional(),
  author: z.string().max(160).optional(),
  siteName: z.string().max(160).optional(),
  groupName: z.string().max(160).optional(),
  publishedAt: z.string().max(120).optional(),
  coverImage: z.string().max(2048).optional(),
  stats: z
    .object({
      likes: z.number().int().min(0).optional(),
      comments: z.number().int().min(0).optional(),
      shares: z.number().int().min(0).optional(),
    })
    .optional(),
  items: z.array(structuredItemSchema).min(1).max(300),
});

export const clipperRequestSchema = z.object({
  mode: z.enum(["article", "note"]).optional().default("article"),
  url: z
    .string()
    .url()
    .max(2048)
    .refine(isHttpUrl, { message: "Only HTTP(S) URLs are supported" })
    .optional(),
  title: z.string().trim().max(300).optional().default(""),
  html: z.string().max(8_000_000).optional(),
  structured: structuredClipSchema.optional(),
  assets: z.array(assetSchema).max(60).optional().default([]),
  archiveImages: z.boolean().optional(),
  duplicateAction: z.enum(["create", "check", "update"]).optional().default("create"),
  selectedText: z.string().max(100_000).optional().default(""),
  noteComment: z.string().max(20_000).optional().default(""),
  folder: z.string().max(120).optional().default(""),
  tags: z.array(z.string().max(60)).max(20).optional().default([]),
});

type ClipperInput = z.infer<typeof clipperRequestSchema>;

interface ClipperResult {
  status: number;
  body: Record<string, unknown>;
}

function handleNoteClip(parsed: ClipperInput): ClipperResult {
  const contentParts: string[] = [];
  if (parsed.url) {
    contentParts.push(`> Source: [${parsed.title || parsed.url}](${parsed.url})`);
  }
  if (parsed.selectedText.trim()) {
    contentParts.push(
      parsed.selectedText
        .trim()
        .split("\n")
        .map((l) => `> ${l}`)
        .join("\n")
    );
  }
  if (parsed.noteComment.trim()) {
    contentParts.push(parsed.noteComment.trim());
  }
  if (contentParts.length === 0) {
    throw new ApiError(400, "Clipped note requires selectedText, noteComment, or url");
  }

  const created = createNote({
    documentId: null,
    folderId: null,
    dailyDate: null,
    title: parsed.title || "Web Clip",
    content: contentParts.join("\n\n"),
    category: "general",
    tags: Array.from(new Set(["web-clip", ...parsed.tags])),
    aliases: [],
    properties: parsed.url ? { source: parsed.url } : {},
    unitIndex: null,
    unitLabel: "",
    isPinned: false,
    sourceType: "import",
  });

  return { status: 201, body: { ok: true, mode: "note", id: created.id, openPath: "/notes" } };
}

async function handleYouTubeClip(parsed: ClipperInput, safeBase: string): Promise<ClipperResult> {
  let yt;
  try {
    yt = await fetchYouTubeTranscript(parsed.url!);
  } catch (err) {
    throw new ApiError(
      400,
      err instanceof Error ? err.message : "Failed to fetch YouTube transcript"
    );
  }
  const md = buildTranscriptMarkdown({
    title: parsed.title || yt.title,
    author: yt.author,
    sourceUrl: `https://www.youtube.com/watch?v=${yt.videoId}`,
    youtubeVideoId: yt.videoId,
    cues: yt.cues,
  });
  const doc = await ingestDocument({
    buffer: Buffer.from(md, "utf8"),
    fileName: `${safeBase}.md`,
    fileType: "md",
    sourceUrl: parsed.url,
    folder: parsed.folder,
    tags: Array.from(new Set([...parsed.tags, "youtube", "web-clip"])),
  });
  return { status: 201, body: { ok: true, mode: "article", id: doc.id, openPath: `/reader/${doc.id}` } };
}

async function persistWebParsed(
  parsed: ClipperInput,
  safeBase: string,
  webParsed: Awaited<ReturnType<typeof extractWebFromStructuredClip>>,
  rawBuffer: Buffer
): Promise<ClipperResult> {
  const suggested = Array.isArray(
    (webParsed.mediaMeta as { suggestedTags?: unknown } | undefined)?.suggestedTags
  )
    ? (webParsed.mediaMeta as { suggestedTags: string[] }).suggestedTags
    : [];
  const tags = Array.from(new Set([...parsed.tags, ...suggested, "web-clip"])).slice(0, 20);
  const existing =
    parsed.duplicateAction === "update" && parsed.url
      ? findDocumentBySourceUrl(parsed.url)
      : null;

  const docInput = {
    buffer: rawBuffer,
    fileName: `${safeBase}.html`,
    fileType: "html" as const,
    sourceUrl: parsed.url,
    folder: parsed.folder,
    tags,
  };
  const saved = existing
    ? await replaceDocumentContent(existing.id, docInput, webParsed)
    : await saveParsedDocument(docInput, webParsed);

  return {
    status: existing ? 200 : 201,
    body: {
      ok: true,
      mode: "article",
      id: saved.id,
      updated: Boolean(existing),
      openPath: `/reader/${saved.id}`,
    },
  };
}

export async function processClipperRequest(
  parsed: ClipperInput,
  locale: "vi" | "en"
): Promise<ClipperResult> {
  if (parsed.mode === "note") return handleNoteClip(parsed);

  if (parsed.url && parsed.duplicateAction === "check") {
    const existing = findDocumentBySourceUrl(parsed.url);
    if (existing) {
      return {
        status: 200,
        body: { ok: true, mode: "article", duplicate: true, existing, openPath: `/reader/${existing.id}` },
      };
    }
  }

  const safeBase =
    (parsed.title || "web_clip").replace(/[^a-zA-Z0-9_-]+/g, "_").slice(0, 60) || "web_clip";

  if (parsed.url && extractYouTubeVideoId(parsed.url) && !parsed.selectedText.trim() && !parsed.structured) {
    return handleYouTubeClip(parsed, safeBase);
  }

  const clientAssets: ClientAssetInput[] = parsed.assets.map((a) => ({
    originalUrl: a.originalUrl,
    dataUrl: a.dataUrl,
  }));
  const archiveImages =
    parsed.archiveImages ?? resolveSetting("webArchiveImages").value !== "false";
  const maxComments = Number(resolveSetting("webMaxComments").value) || 100;

  if (parsed.structured) {
    const webParsed = await extractWebFromStructuredClip(parsed.structured, parsed.url, {
      archiveImages,
      maxComments,
      locale,
      clientAssets,
    });
    if (parsed.title && (!webParsed.title || webParsed.title === "Web Clip")) {
      webParsed.title = parsed.title;
    }
    const htmlBuf = Buffer.from(
      `<!doctype html><meta charset="utf-8"><main>${webParsed.sections.map((s) => s.content).join("\n")}</main>`,
      "utf8"
    );
    return persistWebParsed(parsed, safeBase, webParsed, htmlBuf);
  }

  if (parsed.html && parsed.html.trim().length > 40) {
    const smartParsed = await extractWebFromHtml(
      parsed.html,
      parsed.url || "https://clipped.local/",
      { archiveImages, maxComments, locale, captureSource: "clipper", clientAssets }
    );
    if (smartParsed) {
      if (parsed.title) smartParsed.title = parsed.title;
      return persistWebParsed(parsed, safeBase, smartParsed, Buffer.from(parsed.html, "utf8"));
    }
    const doc = await ingestDocument({
      buffer: Buffer.from(parsed.html, "utf8"),
      fileName: `${safeBase}.html`,
      fileType: "html",
      sourceUrl: parsed.url,
      folder: parsed.folder,
      tags: Array.from(new Set([...parsed.tags, "web-clip"])),
    });
    return { status: 201, body: { ok: true, mode: "article", id: doc.id, openPath: `/reader/${doc.id}` } };
  }

  if (parsed.selectedText.trim()) {
    const md = `# ${parsed.title || "Web Clip"}\n\n${
      parsed.url ? `*Source: ${parsed.url}*\n\n` : ""
    }${parsed.selectedText.trim()}${
      parsed.noteComment.trim() ? `\n\n## Notes\n\n${parsed.noteComment.trim()}` : ""
    }`;
    const doc = await ingestDocument({
      buffer: Buffer.from(md, "utf8"),
      fileName: `${safeBase}.md`,
      fileType: "md",
      sourceUrl: parsed.url,
      folder: parsed.folder,
      tags: Array.from(new Set([...parsed.tags, "web-clip"])),
    });
    return { status: 201, body: { ok: true, mode: "article", id: doc.id, openPath: `/reader/${doc.id}` } };
  }

  throw new ApiError(400, "No page HTML, structured content, or selected text provided to clip");
}
