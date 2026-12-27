import { eq } from "drizzle-orm";
import { getDb, schema } from "@/db";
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
import { importMedia } from "./import-video";
import { documentName, readRemoteDocument, type RemoteDocument } from "./remote-document";
import { renderPage } from "./render-page";
import type { BatchImportUrlInput, ImportUrlInput } from "./schemas";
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

function needsJavaScript(parsed: ParsedDocument, messages: typeof viCommon | typeof enCommon) {
  if (parsed.fileType === "pdf" && parsed.totalUnits > 0) return false;
  const sample = parsed.chunks.slice(0, 4).map((chunk) => chunk.content).join("\n").trim();
  if (parsed.fileType !== "html") return !sample;
  const title = parsed.title.trim();
  const short = parsed.chunks.length <= 4 && sample.length < 1000;
  const wall =
    /^(just a moment|attention required|access denied|security check|verify you are human|sign in|log in|đăng nhập|truy cập bị từ chối|403 forbidden|404 not found)(?:[.!…\s|:-]|$)/i;
  const challenge =
    /checking your browser|verify (?:that )?you(?:'re| are) (?:a )?human|enable javascript and cookies|xác minh bạn là con người/i;
  if (short && (wall.test(title) || wall.test(sample) || challenge.test(sample))) {
    throw new ApiError(422, messages.importUrlDenied);
  }
  return (
    !sample ||
    (short &&
      /(?:^|\n)(?:loading|đang tải|please wait)(?: (?:content|article|page|nội dung))?[\s.…!]*$|(?:enable|requires?) javascript|javascript (?:is )?(?:disabled|required)|bật javascript/i.test(
        sample
      ))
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

  // Try structured Public JSON/API extractors first (Reddit, HN, Discourse, GitHub Issues/PRs, X oEmbed)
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

  const timeout = AbortSignal.timeout(25_000);
  const result = await fetchExternalFollowingSafeRedirects(
    url.href,
    {
      headers: {
        "User-Agent": "PageWise/1.0",
        "Accept-Language": locale === "vi" ? "vi,en;q=0.8" : "en,vi;q=0.8",
        "Accept-Encoding": "gzip, deflate, br",
        Accept: "text/html,application/xhtml+xml,application/pdf,text/plain;q=0.9,*/*;q=0.8",
      },
      signal: signal ? AbortSignal.any([signal, timeout]) : timeout,
      maxResponseBytes: MAX_BYTES,
    },
    6
  ).catch((error: unknown) => {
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
      ? messages.importUrlDenied
      : messages.importUrlFetchError;
    throw new ApiError(400, `${message} (HTTP ${response.status})`);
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

export async function refreshWebDocument(
  docId: string,
  locale: "vi" | "en",
  signal?: AbortSignal
): Promise<ImportUrlResult> {
  const db = getDb();
  const doc = db
    .select({
      id: schema.documents.id,
      sourceUrl: schema.documents.sourceUrl,
      folder: schema.documents.folder,
      tagsJson: schema.documents.tagsJson,
    })
    .from(schema.documents)
    .where(eq(schema.documents.id, docId))
    .get();
  if (!doc) throw new ApiError(404, "Document not found");
  if (!doc.sourceUrl) {
    throw new ApiError(
      400,
      locale === "vi" ? "Tài liệu không có liên kết gốc để cập nhật." : "Document has no source URL to refresh."
    );
  }
  const result = await importLibraryUrl(
    {
      url: doc.sourceUrl,
      renderMode: "auto",
      folder: doc.folder,
      tags: [],
      duplicateAction: "update",
      existingDocId: doc.id,
    },
    locale,
    signal
  );
  if ("duplicate" in result && result.duplicate) {
    throw new ApiError(500, "Unexpected duplicate response during refresh");
  }
  return result as ImportUrlResult;
}

export interface BatchImportItemResult {
  url: string;
  status: "created" | "updated" | "duplicate" | "failed";
  id?: string;
  title?: string;
  error?: string;
}

export async function batchImportUrls(
  input: BatchImportUrlInput,
  locale: "vi" | "en",
  signal?: AbortSignal
): Promise<{ items: BatchImportItemResult[] }> {
  const results: BatchImportItemResult[] = [];
  const deduped = Array.from(new Set(input.urls.map((u) => u.trim()).filter(Boolean))).slice(0, 20);

  for (const rawUrl of deduped) {
    if (signal?.aborted) break;
    try {
      const action =
        input.duplicateAction === "skip"
          ? "check"
          : input.duplicateAction === "update"
            ? "update"
            : "create";
      const res = await importLibraryUrl(
        {
          url: rawUrl,
          renderMode: input.renderMode,
          folder: input.folder,
          tags: input.tags,
          duplicateAction: action,
          maxComments: input.maxComments,
          maxForumPages: input.maxForumPages,
          archiveImages: input.archiveImages,
          autoClassify: input.autoClassify,
        },
        locale,
        signal
      );
      if (res.duplicate && res.existing) {
        results.push({
          url: rawUrl,
          status: "duplicate",
          id: res.existing.id,
          title: res.existing.title,
        });
      } else {
        results.push({
          url: rawUrl,
          status: res.updated ? "updated" : "created",
          id: res.id,
          title: res.title,
        });
      }
    } catch (err) {
      results.push({
        url: rawUrl,
        status: "failed",
        error: err instanceof Error ? err.message : "Failed to import",
      });
    }
  }
  return { items: results };
}
