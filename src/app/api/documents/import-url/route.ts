import { NextResponse } from "next/server";
import { z } from "zod";
import { ingestDocument } from "@/lib/adapters";
import {
  buildTranscriptMarkdown,
  extractYouTubeVideoId,
  fetchYouTubeTranscript,
} from "@/lib/adapters/media";
import { ApiError, withApiHandler } from "@/shared/api/route-handler";
import { isHttpUrl } from "@/lib/security/url-guard";
import { fetchExternalWithPinnedDns } from "@/lib/security/safe-fetch";

const MAX_HTML_BYTES = 10 * 1024 * 1024; // 10 MB
const MAX_REDIRECTS = 3;

const importUrlSchema = z.object({
  url: z
    .string()
    .url()
    .max(2048)
    .refine(isHttpUrl, { message: "Only HTTP(S) URLs are supported" }),
  folder: z.string().max(120).optional().default(""),
  tags: z.array(z.string().max(60)).max(20).optional().default([]),
});

async function fetchWithSafeRedirects(initialUrl: string): Promise<{
  finalUrl: URL;
  response: Response;
}> {
  let currentUrl = initialUrl;
  for (let hop = 0; hop <= MAX_REDIRECTS; hop++) {
    const { response: res, url: safeUrl } = await fetchExternalWithPinnedDns(
      currentUrl,
      {
        headers: {
          "User-Agent":
            "Mozilla/5.0 (compatible; PageWise/1.0; +https://localhost)",
          Accept: "text/html,application/xhtml+xml,text/plain;q=0.9,*/*;q=0.8",
        },
        signal: AbortSignal.timeout(20_000),
        maxResponseBytes: MAX_HTML_BYTES,
      }
    );

    if (res.status >= 300 && res.status < 400) {
      const location = res.headers.get("location");
      if (!location) {
        throw new ApiError(400, "Redirect response missing Location header");
      }
      currentUrl = new URL(location, safeUrl).toString();
      continue;
    }

    return { finalUrl: safeUrl, response: res };
  }

  throw new ApiError(400, "Too many redirects while fetching URL");
}

async function readResponseWithLimit(
  res: Response,
  maxBytes: number
): Promise<Buffer> {
  const contentLength = Number(res.headers.get("content-length") || "0");
  if (contentLength > maxBytes) {
    throw new ApiError(
      413,
      `Remote page exceeds maximum size of ${Math.round(maxBytes / (1024 * 1024))}MB`
    );
  }

  const reader = res.body?.getReader();
  if (!reader) {
    const text = await res.text();
    const buf = Buffer.from(text, "utf8");
    if (buf.byteLength > maxBytes) {
      throw new ApiError(413, "Remote page exceeds maximum allowed size");
    }
    return buf;
  }

  const chunks: Uint8Array[] = [];
  let total = 0;
  while (true) {
    const { done, value } = await reader.read();
    if (done) break;
    total += value.byteLength;
    if (total > maxBytes) {
      await reader.cancel().catch(() => {});
      throw new ApiError(
        413,
        `Remote page exceeds maximum size of ${Math.round(maxBytes / (1024 * 1024))}MB`
      );
    }
    chunks.push(value);
  }
  return Buffer.concat(chunks);
}

export const POST = withApiHandler(async (req: Request) => {
  const body = await req.json();
  const parsed = importUrlSchema.parse(body);

  // Automatic YouTube transcript ingestion when a YouTube URL is pasted into Import URL
  const ytVideoId = extractYouTubeVideoId(parsed.url);
  if (ytVideoId) {
    try {
      const yt = await fetchYouTubeTranscript(parsed.url);
      const md = buildTranscriptMarkdown({
        title: yt.title,
        author: yt.author,
        sourceUrl: `https://www.youtube.com/watch?v=${yt.videoId}`,
        youtubeVideoId: yt.videoId,
        cues: yt.cues,
      });
      const result = await ingestDocument({
        buffer: Buffer.from(md, "utf8"),
        fileName: `${yt.title.replace(/[^a-zA-Z0-9_-]/g, "_").slice(0, 60) || yt.videoId}.md`,
        fileType: "md",
        sourceUrl: `https://www.youtube.com/watch?v=${yt.videoId}`,
        folder: parsed.folder,
        tags: Array.from(new Set([...parsed.tags, "youtube", "transcript"])),
      });
      return NextResponse.json(result, { status: 201 });
    } catch (err) {
      throw new ApiError(
        400,
        err instanceof Error
          ? err.message
          : "Failed to import YouTube transcript"
      );
    }
  }

  let finalUrl: URL;
  let res: Response;
  try {
    ({ finalUrl, response: res } = await fetchWithSafeRedirects(parsed.url));
  } catch (err) {
    if (err instanceof ApiError) throw err;
    const msg = err instanceof Error ? err.message : "Invalid or blocked URL";
    if (/exceeds? maximum|too large|size limit/i.test(msg)) {
      throw new ApiError(413, msg);
    }
    throw new ApiError(400, msg);
  }

  if (!res.ok) {
    throw new ApiError(400, `Failed to fetch URL (HTTP ${res.status})`);
  }

  const rawContentType = (res.headers.get("content-type") || "")
    .split(";")[0]
    .trim()
    .toLowerCase();
  if (
    rawContentType &&
    !rawContentType.startsWith("text/") &&
    rawContentType !== "application/xhtml+xml" &&
    rawContentType !== "application/xml" &&
    rawContentType !== "application/pdf"
  ) {
    throw new ApiError(
      400,
      `Unsupported content type for URL import: ${rawContentType}`
    );
  }

  const buffer = await readResponseWithLimit(res, MAX_HTML_BYTES);
  const hostName = finalUrl.hostname.replace(/^www\./, "");
  const pathSlug =
    finalUrl.pathname.split("/").filter(Boolean).pop() || hostName;
  const isPdf = rawContentType === "application/pdf";
  const isPlainOrMd =
    rawContentType === "text/markdown" || rawContentType === "text/plain";
  const ext = isPdf ? "pdf" : isPlainOrMd ? "md" : "html";
  const fileName = `${pathSlug.replace(/[^a-zA-Z0-9_-]/g, "_").slice(0, 60)}.${ext}`;

  const result = await ingestDocument({
    buffer,
    fileName,
    fileType: ext,
    sourceUrl: finalUrl.toString(),
    folder: parsed.folder,
    tags: parsed.tags,
  });

  return NextResponse.json(result, { status: 201 });
});
