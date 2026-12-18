import { NextResponse } from "next/server";
import { z } from "zod";
import { ingestDocument } from "@/lib/adapters";
import {
  buildTranscriptMarkdown,
  extractYouTubeVideoId,
  fetchYouTubeTranscript,
  parseTranscriptText,
} from "@/lib/adapters/media";
import { ApiError, withApiHandler } from "@/shared/api/route-handler";
import { isHttpUrl } from "@/lib/security/url-guard";

const importMediaSchema = z
  .object({
    youtubeUrl: z
      .string()
      .url()
      .max(2048)
      .refine(isHttpUrl, { message: "Only HTTP(S) URLs are supported" })
      .optional(),
    title: z.string().trim().max(240).optional().default(""),
    transcriptText: z.string().max(1_000_000).optional(),
    windowSeconds: z.number().int().min(30).max(180).optional().default(75),
    folder: z.string().max(120).optional().default(""),
    tags: z.array(z.string().max(60)).max(20).optional().default([]),
  })
  .refine(
    (v) => Boolean(v.youtubeUrl || (v.transcriptText && v.transcriptText.trim().length > 10)),
    { message: "Provide either youtubeUrl or transcriptText" }
  );

export const POST = withApiHandler(async (req: Request) => {
  const body = await req.json();
  const parsed = importMediaSchema.parse(body);

  if (parsed.transcriptText?.trim()) {
    const cues = parseTranscriptText(parsed.transcriptText);
    if (cues.length === 0) {
      throw new ApiError(
        400,
        "No valid timestamps found in transcript (supported: .srt, .vtt, or [MM:SS] lines)."
      );
    }
    const videoId = parsed.youtubeUrl
      ? extractYouTubeVideoId(parsed.youtubeUrl)
      : null;
    const title = parsed.title || "Lecture Transcript";
    const md = buildTranscriptMarkdown({
      title,
      sourceUrl: parsed.youtubeUrl,
      youtubeVideoId: videoId,
      cues,
      windowSeconds: parsed.windowSeconds,
    });

    const result = await ingestDocument({
      buffer: Buffer.from(md, "utf8"),
      fileName: `${title.replace(/[^a-zA-Z0-9_-]/g, "_").slice(0, 60) || "transcript"}.md`,
      fileType: "md",
      sourceUrl: parsed.youtubeUrl,
      folder: parsed.folder,
      tags: Array.from(new Set([...parsed.tags, "transcript"])),
    });
    return NextResponse.json(
      { ...result, cueCount: cues.length },
      { status: 201 }
    );
  }

  let yt;
  try {
    yt = await fetchYouTubeTranscript(parsed.youtubeUrl!);
  } catch (err) {
    throw new ApiError(
      400,
      err instanceof Error ? err.message : "Failed to import YouTube transcript"
    );
  }
  const title = parsed.title || yt.title;
  const md = buildTranscriptMarkdown({
    title,
    author: yt.author,
    sourceUrl: `https://www.youtube.com/watch?v=${yt.videoId}`,
    youtubeVideoId: yt.videoId,
    cues: yt.cues,
    windowSeconds: parsed.windowSeconds,
  });

  const result = await ingestDocument({
    buffer: Buffer.from(md, "utf8"),
    fileName: `${title.replace(/[^a-zA-Z0-9_-]/g, "_").slice(0, 60) || yt.videoId}.md`,
    fileType: "md",
    sourceUrl: `https://www.youtube.com/watch?v=${yt.videoId}`,
    folder: parsed.folder,
    tags: Array.from(new Set([...parsed.tags, "youtube", "transcript"])),
  });

  return NextResponse.json(
    { ...result, cueCount: yt.cues.length },
    { status: 201 }
  );
});
