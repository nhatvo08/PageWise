import { parseDocumentBuffer, saveParsedDocument, type ParsedDocument } from "@/lib/adapters";
import { WebPageAccessError } from "@/lib/adapters/web-page";
import { extractYouTubeVideoId, youtubeHost } from "@/lib/adapters/youtube-url";
import { importMedia } from "./import-video";
import { enCommon } from "@/lib/i18n/locales/en/common";
import { viCommon } from "@/lib/i18n/locales/vi/common";
import { fetchExternalFollowingSafeRedirects } from "@/lib/security/safe-fetch";
import { validateExternalUrlSyntax } from "@/lib/security/url-guard";
import { ApiError } from "@/shared/api/route-handler";
import { documentName, readRemoteDocument, type RemoteDocument } from "./remote-document";
import { renderPage } from "./render-page";
import type { ImportUrlInput } from "./schemas";

const MAX_BYTES = 10 * 1024 * 1024;

function needsJavaScript(parsed: ParsedDocument, messages: typeof viCommon | typeof enCommon) {
  if (parsed.fileType === "pdf" && parsed.totalUnits > 0) return false; // Scans can need OCR.
  const sample = parsed.chunks.slice(0, 4).map(chunk => chunk.content).join("\n").trim();
  if (parsed.fileType !== "html") return !sample;
  const title = parsed.title.trim();
  const short = parsed.chunks.length <= 4 && sample.length < 1000;
  const wall = /^(just a moment|attention required|access denied|security check|verify you are human|sign in|log in|đăng nhập|truy cập bị từ chối|403 forbidden|404 not found)(?:[.!…\s|:-]|$)/i;
  const challenge = /checking your browser|verify (?:that )?you(?:'re| are) (?:a )?human|enable javascript and cookies|xác minh bạn là con người/i;
  if (short && (wall.test(title) || wall.test(sample) || challenge.test(sample))) {
    throw new ApiError(422, messages.importUrlDenied);
  }
  return !sample || (short && /(?:^|\n)(?:loading|đang tải|please wait)(?: (?:content|article|page|nội dung))?[\s.…!]*$|(?:enable|requires?) javascript|javascript (?:is )?(?:disabled|required)|bật javascript/i.test(sample));
}

export async function importLibraryUrl(
  input: ImportUrlInput,
  locale: "vi" | "en" = "en",
  signal?: AbortSignal
) {
  const messages = locale === "vi" ? viCommon : enCommon;
  let url: URL;
  try {
    url = validateExternalUrlSyntax(input.url);
  } catch {
    throw new ApiError(400, messages.importUrlInvalid);
  }

  const fromVideo = async () => {
    const { id, title, fileType, totalUnits, chunkCount } = await importMedia({
      ...input, youtubeUrl: url.href, transcriptText: input.pastedText, windowSeconds: 75,
    }, locale, signal);
    return { id, title, fileType, totalUnits, chunkCount };
  };
  // Existing API clients may use pastedText to save their own untimed Markdown.
  const video = extractYouTubeVideoId(url.href);
  if (video && (!input.pastedText || input.videoMode || /^\s*\[?\d+:\d\d/m.test(input.pastedText))) return fromVideo();
  if (!video && youtubeHost(url)) throw new ApiError(400, messages.videoInvalid);
  if (input.pastedText) {
    const title = input.pastedText.split(/\r?\n/, 1)[0].replace(/^#+\s*/, "");
    const file: RemoteDocument = { buffer: Buffer.from(input.pastedText), fileType: "md", fileName: documentName(title, "md") };
    return importFile(file, url, input, locale, signal);
  }
  const timeout = AbortSignal.timeout(25_000);
  const result = await fetchExternalFollowingSafeRedirects(url.href, {
    headers: {
      "User-Agent": "PageWise/1.0",
      "Accept-Language": locale === "vi" ? "vi,en;q=0.8" : "en,vi;q=0.8",
      "Accept-Encoding": "gzip, deflate, br",
      Accept: "text/html,application/xhtml+xml,application/pdf,text/plain;q=0.9,*/*;q=0.8",
    },
    signal: signal ? AbortSignal.any([signal, timeout]) : timeout,
    maxResponseBytes: MAX_BYTES,
  }, 6).catch((error: unknown) => {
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
  url = result.url;
  const { response } = result;
  if (!response.ok || response.status === 206) {
    const message = [401, 403, 407, 429, 451].includes(response.status)
      ? messages.importUrlDenied : messages.importUrlFetchError;
    throw new ApiError(400, message + " (HTTP " + response.status + ")");
  }
  const bytes = Buffer.from(await response.arrayBuffer());
  if (bytes.length > MAX_BYTES) throw new ApiError(413, messages.importUrlLarge);
  if (!bytes.length) throw new ApiError(422, messages.importUrlEmpty);
  if (extractYouTubeVideoId(url.href)) return fromVideo();
  if (youtubeHost(url)) throw new ApiError(400, messages.videoInvalid);
  const remote = readRemoteDocument(url, response.headers, bytes);
  if (!remote) throw new ApiError(415, messages.importUrlUnsupported);
  return importFile(remote, url, input, locale, signal, response.headers);
}

function parseFile(file: RemoteDocument, url: URL, messages: typeof viCommon | typeof enCommon) {
  return parseDocumentBuffer(file.buffer, file.fileName, file.fileType, url.href)
    .catch((error: unknown) => {
      throw new ApiError(422, error instanceof WebPageAccessError
        ? messages.importUrlDenied : messages.importUrlUnsupported);
    });
}

async function importFile(
  file: RemoteDocument, url: URL, { folder, tags, renderMode }: ImportUrlInput,
  locale: "vi" | "en", signal?: AbortSignal, headers?: Headers
) {
  const messages = locale === "vi" ? viCommon : enCommon;
  let parsed = await parseFile(file, url, messages);
  // Reject sign-in and challenge pages before considering any script execution.
  const empty = needsJavaScript(parsed, messages);
  const dynamic = headers && file.fileType === "html" && renderMode !== "static";
  const shell = parsed.chunks.length === 1 && parsed.chunks[0].content.trim() === parsed.title.trim();
  const hasScript = dynamic && /<script\b/i.test(file.buffer.toString("utf8"));
  if (dynamic && (renderMode === "javascript" || (hasScript && (empty || shell)))) {
    const buffer = await renderPage(url, file.buffer, headers, locale, signal);
    parsed = await parseFile({ ...file, buffer }, url, messages);
    if (needsJavaScript(parsed, messages) || (shell && parsed.chunks.length === 1
      && parsed.chunks[0].content.trim() === parsed.title.trim())) {
      throw new ApiError(422, messages.importUrlRenderError);
    }
    // Persist only the cleaned article, never a live DOM or application state.
    const article = parsed.sections.map(section => section.content).join("\n");
    file = { ...file, buffer: Buffer.from("<!doctype html><meta charset=utf-8><main>" + article + "</main>") };
    if (file.buffer.length > MAX_BYTES) throw new ApiError(413, messages.importUrlLarge);
  } else if (empty) {
    throw new ApiError(422, messages.importUrlEmpty);
  }
  if (signal?.aborted) throw new ApiError(408, messages.importUrlTimeout);
  return saveParsedDocument({ ...file, sourceUrl: url.href, folder, tags }, parsed);
}
