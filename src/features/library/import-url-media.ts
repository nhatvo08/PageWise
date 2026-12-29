import {
  buildFacebookVideoEmbedUrl,
  isFacebookReelUrl,
} from "@/core";
import { buildParsedWebDocument } from "@/lib/adapters/web";
import type { ParsedDocument } from "@/lib/adapters";
import { documentName, type RemoteDocument } from "./remote-document";

const FB_HOST_RE = /(^|\.)(facebook\.com|fb\.com|fb\.watch)$/i;
export const DIRECT_VIDEO_PATH_RE = /\.(?:mp4|webm|m4v|mov|ogv)$/i;
export const DIRECT_AUDIO_PATH_RE = /\.(?:mp3|wav|m4a|ogg|aac|flac)$/i;

export function isFacebookHost(url: URL): boolean {
  return FB_HOST_RE.test(url.hostname);
}

export async function prepareDirectRemoteMediaPayload(
  url: URL,
  kind: "video" | "audio",
  mimeType: string | undefined,
  locale: "vi" | "en"
): Promise<{ file: RemoteDocument; parsed: ParsedDocument }> {
  const domain = url.hostname.replace(/^www\./, "");
  const rawName = decodeURIComponent(url.pathname.split("/").filter(Boolean).pop() || domain);
  const title = rawName.replace(/\.[^.]+$/, "").replace(/[_-]+/g, " ").trim() || rawName;
  const parsed = await buildParsedWebDocument(
    {
      kind: "media",
      platform: "generic",
      title,
      siteName: domain,
      domain,
      canonicalUrl: url.href,
      articleHtml: `<p><a href="${url.href}" target="_blank" rel="noopener noreferrer">${title}</a></p>`,
      videos:
        kind === "video"
          ? [{ kind: "native", src: url.href, provider: "html5", title, aspectRatio: "16:9", originalUrl: url.href }]
          : undefined,
      audios: kind === "audio" ? [{ src: url.href, title, mimeType }] : undefined,
      suggestedTags: [kind, "media"],
    },
    url.href,
    { archiveImages: false, locale, captureSource: "url-static" }
  );
  const file: RemoteDocument = {
    buffer: Buffer.from(`<!doctype html><meta charset="utf-8"><main><p>${title}</p></main>`),
    fileType: "html",
    fileName: documentName(title, "html"),
  };
  return { file, parsed };
}

export async function prepareFacebookVideoFallbackPayload(
  url: URL,
  locale: "vi" | "en"
): Promise<{ file: RemoteDocument; parsed: ParsedDocument }> {
  const isReel = isFacebookReelUrl(url.href);
  const title = isReel
    ? locale === "vi" ? "Video Reel Facebook" : "Facebook Reel"
    : locale === "vi" ? "Video Facebook" : "Facebook Video";
  const parsed = await buildParsedWebDocument(
    {
      kind: "media",
      platform: "facebook",
      title,
      siteName: "Facebook",
      domain: url.hostname.replace(/^www\./, ""),
      canonicalUrl: url.href,
      items: [
        {
          id: "fb-video-embed",
          role: "op",
          depth: 0,
          isOp: true,
          html: `<p><a href="${url.href}" target="_blank" rel="noopener noreferrer">${url.href}</a></p>`,
          videos: [
            {
              kind: "embed",
              embedUrl: buildFacebookVideoEmbedUrl(url.href),
              provider: "facebook",
              title,
              aspectRatio: isReel ? "9:16" : "16:9",
              originalUrl: url.href,
            },
          ],
        },
      ],
      suggestedTags: ["facebook", "video"],
    },
    url.href,
    { archiveImages: false, locale, captureSource: "url-static" }
  );
  const file: RemoteDocument = {
    buffer: Buffer.from(`<!doctype html><meta charset="utf-8"><main><p>${title}</p></main>`),
    fileType: "html",
    fileName: documentName(title, "html"),
  };
  return { file, parsed };
}
