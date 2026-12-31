import { extractWebMeta, isFacebookVideoUrl } from "@/core";
import { resolveSetting } from "@/features/settings/server";
import {
  parseDocumentBuffer,
  replaceDocumentContent,
  saveParsedDocument,
  type ParsedDocument,
} from "@/lib/adapters";
import {
  extractWebFromHtml,
  tryExtractWebViaPublicApi,
  type WebExtractOptions,
} from "@/lib/adapters/web";
import { WebPageAccessError } from "@/lib/adapters/web-page";
import { extractYouTubeVideoId, youtubeHost } from "@/lib/adapters/youtube-url";
import { enCommon } from "@/lib/i18n/locales/en/common";
import { viCommon } from "@/lib/i18n/locales/vi/common";
import { fetchExternalFollowingSafeRedirects } from "@/lib/security/safe-fetch";
import { validateExternalUrlSyntax } from "@/lib/security/url-guard";
import { ApiError } from "@/shared/api/route-handler";
import {
  DIRECT_AUDIO_PATH_RE,
  DIRECT_VIDEO_PATH_RE,
  isFacebookHost,
  prepareDirectRemoteMediaPayload,
  prepareFacebookVideoFallbackPayload,
} from "./import-url-media";
import { importMedia } from "./import-video";
import { documentName, readRemoteDocument, type RemoteDocument } from "./remote-document";
import { renderPage } from "./render-page";
import type { ImportUrlInput } from "./schemas";
import {
  classifyWebDocumentWithAi,
  findDocumentBySourceUrl,
  type DuplicateDocumentMatch,
} from "./web-service";

const MAX_BYTES = 10 * 1024 * 1024;

export interface ImportUrlResult {
  id: string;
  title: string;
  fileType: string;
  totalUnits: number;
  chunkCount: number;
  updated?: boolean;
  previousUnits?: number;
  duplicate?: boolean;
  existing?: DuplicateDocumentMatch;
}

async function persistDirectMedia(
  url: URL,
  kind: "video" | "audio",
  mimeType: string | undefined,
  input: ImportUrlInput,
  locale: "vi" | "en"
): Promise<ImportUrlResult> {
  const { file, parsed } = await prepareDirectRemoteMediaPayload(url, kind, mimeType, locale);
  return persistDocument(file, url, parsed, input, locale);
}

async function persistFacebookVideoFallback(
  url: URL,
  input: ImportUrlInput,
  locale: "vi" | "en"
): Promise<ImportUrlResult> {
  const { file, parsed } = await prepareFacebookVideoFallbackPayload(url, locale);
  return persistDocument(file, url, parsed, input, locale);
}

function needsJavaScript(parsed: ParsedDocument, messages: typeof viCommon | typeof enCommon) {
  if (parsed.fileType === "pdf" && parsed.totalUnits > 0) return false;
  if (parsed.fileType === "image" || parsed.fileType === "code" || parsed.fileType === "xlsx") return false;
  const webMeta = extractWebMeta(parsed.mediaMeta);
  if (webMeta?.hasVideo || (webMeta?.videos && webMeta.videos.length > 0)) return false;
  const sample = parsed.chunks.slice(0, 4).map((chunk) => chunk.content).join("\n").trim();
  if (parsed.fileType !== "html") return !sample;
  if ((webMeta?.imageCount ?? 0) >= 2) return false;
  const title = parsed.title.trim();
  const short = parsed.chunks.length <= 4 && sample.length < 1000;
  const wall =
    /^(just a moment|attention required|access denied|security check|verify you are human|sign in|log in|log into facebook|đăng nhập|truy cập bị từ chối|403 forbidden|404 not found|hmmm… can't reach this page|this site can't be reached)(?:[.!…\s|:-]|$)/i;
  const challenge =
    /checking your browser|verify (?:that )?you(?:'re| are) (?:a )?human|enable javascript and cookies|xác minh bạn là con người|javascript is not available|you must log in to continue|đăng nhập hoặc đăng ký để xem/i;
  if (short && (wall.test(title) || wall.test(sample) || challenge.test(sample))) {
    throw new ApiError(422, messages.importUrlDenied);
  }
  return (
    !sample ||
    (short &&
      (/(?:^|\n)(?:loading|đang tải|please wait)(?: (?:content|article|page|nội dung))?[\s.…!]*$|(?:enable|requires?) javascript|javascript (?:is )?(?:disabled|required)|bật javascript/i.test(
        sample
      ) ||
        sample.toLowerCase() === title.toLowerCase() && sample.length < 40))
  );
}

function resolveWebOptions(
  input: Partial<ImportUrlInput>,
  locale: "vi" | "en",
  signal?: AbortSignal
): WebExtractOptions {
  return {
    maxComments: input.maxComments ?? (Number(resolveSetting("webMaxComments").value) || 100),
    maxForumPages: input.maxForumPages ?? (Number(resolveSetting("webMaxForumPages").value) || 1),
    archiveImages: input.archiveImages ?? resolveSetting("webArchiveImages").value !== "false",
    locale,
    signal,
  };
}

async function enrichTagsAndFolder(
  parsed: ParsedDocument,
  url: URL,
  input: Pick<ImportUrlInput, "folder" | "tags" | "autoClassify">,
  locale: "vi" | "en"
) {
  const suggested = Array.isArray((parsed.mediaMeta as { suggestedTags?: unknown } | undefined)?.suggestedTags)
    ? ((parsed.mediaMeta as { suggestedTags: string[] }).suggestedTags)
    : [];
  let folder = input.folder?.trim() || "";
  let tags = Array.from(new Set([...(input.tags || []), ...suggested])).slice(0, 20);

  const shouldAiClassify =
    input.autoClassify ?? resolveSetting("webAiAutoTag").value === "true";
  if (shouldAiClassify) {
    const excerpt = parsed.chunks[0]?.content.slice(0, 500) || "";
    const ai = await classifyWebDocumentWithAi({
      title: parsed.title,
      excerpt,
      domain: url.hostname.replace(/^www\./, ""),
      locale,
    });
    if (!folder && ai.folder) folder = ai.folder;
    if (ai.tags.length > 0) {
      tags = Array.from(new Set([...tags, ...ai.tags])).slice(0, 20);
    }
  }
  return { folder, tags };
}

async function persistDocument(
  file: RemoteDocument,
  url: URL,
  parsed: ParsedDocument,
  input: Pick<ImportUrlInput, "folder" | "tags" | "autoClassify" | "duplicateAction" | "existingDocId">,
  locale: "vi" | "en"
): Promise<ImportUrlResult> {
  const { folder, tags } = await enrichTagsAndFolder(parsed, url, input, locale);
  if (input.duplicateAction === "update") {
    const targetId = input.existingDocId || findDocumentBySourceUrl(url.href)?.id;
    if (targetId) {
      return replaceDocumentContent(
        targetId,
        { ...file, sourceUrl: url.href, folder, tags },
        parsed
      );
    }
  }
  return saveParsedDocument({ ...file, sourceUrl: url.href, folder, tags }, parsed);
}

export async function importLibraryUrl(
  input: ImportUrlInput,
  locale: "vi" | "en" = "en",
  signal?: AbortSignal
): Promise<ImportUrlResult> {
  const messages = locale === "vi" ? viCommon : enCommon;
  let url: URL;
  try {
    url = validateExternalUrlSyntax(input.url);
  } catch {
    throw new ApiError(400, messages.importUrlInvalid);
  }

  if (input.duplicateAction === "check") {
    const existing = findDocumentBySourceUrl(url.href);
    if (existing) {
      return {
        id: existing.id,
        title: existing.title,
        fileType: "html",
        totalUnits: existing.totalUnits,
        chunkCount: 0,
        duplicate: true,
        existing,
      };
    }
  }

  const fromVideo = async () => {
    const { id, title, fileType, totalUnits, chunkCount } = await importMedia(
      { ...input, youtubeUrl: url.href, transcriptText: input.pastedText, windowSeconds: 75 },
      locale,
      signal
    );
    return { id, title, fileType, totalUnits, chunkCount };
  };

  const video = extractYouTubeVideoId(url.href);
  if (video && (!input.pastedText || input.videoMode || /^\s*\[?\d+:\d\d/m.test(input.pastedText))) {
    return fromVideo();
  }
  if (!video && youtubeHost(url)) throw new ApiError(400, messages.videoInvalid);

  const webOpts = resolveWebOptions(input, locale, signal);

  // Rich HTML Paste (e.g., copied Facebook post / forum thread / formatted page)
  if (input.pastedHtml) {
    const parsed = await extractWebFromHtml(input.pastedHtml, url.href, {
      ...webOpts,
      captureSource: "paste",
    });
    if (parsed) {
      const file: RemoteDocument = {
        buffer: Buffer.from(input.pastedHtml, "utf8"),
        fileType: "html",
        fileName: documentName(parsed.title, "html"),
      };
      return persistDocument(file, url, parsed, input, locale);
    }
  }

  if (input.pastedText) {
    const title = input.pastedText.split(/\r?\n/, 1)[0].replace(/^#+\s*/, "");
    const file: RemoteDocument = {
      buffer: Buffer.from(input.pastedText),
      fileType: "md",
      fileName: documentName(title, "md"),
    };
    return importFile(file, url, input, locale, signal);
  }

  // Direct remote video/audio URLs (streamed cleanly via player without downloading huge binaries)
  if (DIRECT_VIDEO_PATH_RE.test(url.pathname)) {
    return persistDirectMedia(url, "video", undefined, input, locale);
  }
  if (DIRECT_AUDIO_PATH_RE.test(url.pathname)) {
    return persistDirectMedia(url, "audio", undefined, input, locale);
  }

  // Try structured Public JSON/API extractors first (Reddit, HN, Discourse, GitHub Issues/PRs, X, TikTok, Vimeo)
  const apiParsed = await tryExtractWebViaPublicApi(url, webOpts);
  if (apiParsed) {
    const articleHtml = apiParsed.sections.map((s) => s.content).join("\n");
    const file: RemoteDocument = {
      buffer: Buffer.from(`<!doctype html><meta charset="utf-8"><main>${articleHtml}</main>`),
      fileType: "html",
      fileName: documentName(apiParsed.title, "html"),
    };
    return persistDocument(file, url, apiParsed, input, locale);
  }

  const result = await fetchLibrarySource(url, locale, signal);

  url = result.url;
  const { response } = result;
  if (!response.ok || response.status === 206) {
    if (isFacebookVideoUrl(url.href)) {
      return persistFacebookVideoFallback(url, input, locale);
    }
    throwImportError(url, response.status, messages);
  }
  const respMime = (response.headers.get("content-type") || "").split(";")[0].trim().toLowerCase();
  if (respMime.startsWith("video/")) {
    return persistDirectMedia(url, "video", respMime, input, locale);
  }
  if (respMime.startsWith("audio/")) {
    return persistDirectMedia(url, "audio", respMime, input, locale);
  }
  const bytes = Buffer.from(await response.arrayBuffer());
  if (bytes.length > MAX_BYTES) throw new ApiError(413, messages.importUrlLarge);
  if (!bytes.length) throw new ApiError(422, messages.importUrlEmpty);
  if (extractYouTubeVideoId(url.href)) return fromVideo();
  if (youtubeHost(url)) throw new ApiError(400, messages.videoInvalid);
  const remote = readRemoteDocument(url, response.headers, bytes);
  if (!remote) throw new ApiError(415, messages.importUrlUnsupported);
  try {
    return await importFile(remote, url, input, locale, signal, response.headers);
  } catch (err) {
    if (isFacebookVideoUrl(url.href)) {
      return persistFacebookVideoFallback(url, input, locale);
    }
    if (isFacebookHost(url) && err instanceof ApiError && err.status === 422) {
      throw new ApiError(422, messages.importUrlFacebookLogin, "FACEBOOK_LOGIN_REQUIRED");
    }
    throw err;
  }
}

async function parseRemoteFile(
  file: RemoteDocument,
  url: URL,
  webOpts: WebExtractOptions,
  captureSource: "url-static" | "url-browser",
  messages: typeof viCommon | typeof enCommon
): Promise<ParsedDocument> {
  if (file.fileType === "html") {
    try {
      const smart = await extractWebFromHtml(file.buffer.toString("utf8"), url.href, {
        ...webOpts,
        captureSource,
      });
      if (smart) return smart;
    } catch (error) {
      if (error instanceof WebPageAccessError) {
        throw new ApiError(422, messages.importUrlDenied);
      }
      // fall through to generic htmlAdapter
    }
  }
  return parseDocumentBuffer(file.buffer, file.fileName, file.fileType, url.href).catch(
    (error: unknown) => {
      throw new ApiError(
        422,
        error instanceof WebPageAccessError
          ? messages.importUrlDenied
          : messages.importUrlUnsupported
      );
    }
  );
}

async function importFile(
  file: RemoteDocument,
  url: URL,
  input: ImportUrlInput,
  locale: "vi" | "en",
  signal?: AbortSignal,
  headers?: Headers
): Promise<ImportUrlResult> {
  const messages = locale === "vi" ? viCommon : enCommon;
  const webOpts = resolveWebOptions(input, locale, signal);
  let parsed = await parseRemoteFile(file, url, webOpts, "url-static", messages);

  const empty = needsJavaScript(parsed, messages);
  const dynamic = headers && file.fileType === "html" && input.renderMode !== "static";
  const shell =
    parsed.chunks.length === 1 && parsed.chunks[0].content.trim() === parsed.title.trim();
  const hasScript = dynamic && /<script\b/i.test(file.buffer.toString("utf8"));

  if (dynamic && (input.renderMode === "javascript" || (hasScript && (empty || shell)))) {
    const buffer = await renderPage(url, file.buffer, headers, locale, signal);
    parsed = await parseRemoteFile({ ...file, buffer }, url, webOpts, "url-browser", messages);
    if (
      needsJavaScript(parsed, messages) ||
      (shell &&
        parsed.chunks.length === 1 &&
        parsed.chunks[0].content.trim() === parsed.title.trim())
    ) {
      throw new ApiError(422, messages.importUrlRenderError);
    }
    const article = parsed.sections.map((section) => section.content).join("\n");
    file = {
      ...file,
      buffer: Buffer.from(`<!doctype html><meta charset=utf-8><main>${article}</main>`),
    };
    if (file.buffer.length > MAX_BYTES) throw new ApiError(413, messages.importUrlLarge);
  } else if (empty) {
    throw new ApiError(422, messages.importUrlEmpty);
  }

  if (signal?.aborted) throw new ApiError(408, messages.importUrlTimeout);
  return persistDocument(file, url, parsed, input, locale);
}

function throwImportError(url: URL, status: number, messages: typeof viCommon | typeof enCommon): never {
  const isAuth = [401, 403, 407, 429, 451].includes(status);
  if (isAuth && isFacebookHost(url)) {
    throw new ApiError(422, messages.importUrlFacebookLogin, "FACEBOOK_LOGIN_REQUIRED");
  }
  const message = isAuth ? messages.importUrlDenied : messages.importUrlFetchError;
  throw new ApiError(400, `${message} (HTTP ${status})`);
}

async function fetchLibrarySource(url: URL, locale: "vi" | "en", signal?: AbortSignal) {
  const messages = locale === "vi" ? viCommon : enCommon;
  const browserHeaders: Record<string, string> = {
    "User-Agent":
      "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36",
    "Accept-Language": locale === "vi" ? "vi-VN,vi;q=0.9,en-US;q=0.8,en;q=0.7" : "en-US,en;q=0.9,vi;q=0.8",
    "Accept-Encoding": "gzip, deflate, br",
    Accept:
      "text/html,application/xhtml+xml,application/xml;q=0.9,application/pdf,application/rss+xml,image/avif,image/webp,image/png,image/jpeg,text/plain;q=0.8,*/*;q=0.7",
    "Sec-Fetch-Dest": "document",
    "Sec-Fetch-Mode": "navigate",
    "Sec-Fetch-Site": "none",
    "Sec-Fetch-User": "?1",
    "Upgrade-Insecure-Requests": "1",
  };
  const fetchWithHeaders = (headers: Record<string, string>, sig: AbortSignal) =>
    fetchExternalFollowingSafeRedirects(
      url.href,
      {
        headers,
        signal: sig,
        maxResponseBytes: MAX_BYTES,
      },
      6
    );

  const timeout = AbortSignal.timeout(25_000);
  const fetchSignal = signal ? AbortSignal.any([signal, timeout]) : timeout;
  let result = await fetchWithHeaders(browserHeaders, fetchSignal).catch((error: unknown) => {
    const reason = error instanceof Error ? error.message : "";
    if (/exceeds maximum/i.test(reason) || (error as NodeJS.ErrnoException)?.code === "ERR_BUFFER_TOO_LARGE") {
      throw new ApiError(413, messages.importUrlLarge);
    }
    if (/private|internal network|not allowed|only http/i.test(reason)) {
      throw new ApiError(400, messages.importUrlInvalid);
    }
    if (timeout.aborted || signal?.aborted) throw new ApiError(408, messages.importUrlTimeout);
    throw new ApiError(400, messages.importUrlFetchError);
  });

  // Some APIs/CDNs (e.g. Wikimedia) reject Sec-Fetch-* browser headers; retry once with clean reader headers.
  if (
    !result.response.ok &&
    [400, 403, 406, 429, 503].includes(result.response.status) &&
    !isFacebookHost(result.url) &&
    !fetchSignal.aborted
  ) {
    const fallbackResult = await fetchWithHeaders(
      {
        "User-Agent": "PageWise/1.0 (+https://pagewise.local; Educational Reader)",
        "Accept-Language": locale === "vi" ? "vi-VN,vi;q=0.9,en;q=0.8" : "en-US,en;q=0.9,vi;q=0.8",
        "Accept-Encoding": "gzip, deflate, br",
        Accept:
          "text/html,application/xhtml+xml,application/pdf,application/rss+xml,image/avif,image/webp,image/png,image/jpeg,text/plain;q=0.9,*/*;q=0.8",
      },
      fetchSignal
    ).catch(() => null);
    if (fallbackResult && fallbackResult.response.ok) {
      result = fallbackResult;
    }
  }
  return result;
}
