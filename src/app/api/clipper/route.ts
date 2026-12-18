import { withApiHandler } from "@/shared/api/route-handler";
import { NextResponse } from "next/server";
import { z } from "zod";
import { ingestDocument } from "@/lib/adapters";
import {
  buildTranscriptMarkdown,
  extractYouTubeVideoId,
  fetchYouTubeTranscript,
} from "@/lib/adapters/media";
import { createNote } from "@/features/notes/server";
import { ApiError, formatErrorResponse } from "@/shared/api/route-handler";
import { isHttpUrl } from "@/lib/security/url-guard";
import {
  buildClipperCorsHeaders,
  verifyClipperToken,
} from "@/lib/security/request-guard";

const clipperSchema = z.object({
  mode: z.enum(["article", "note"]).optional().default("article"),
  url: z
    .string()
    .url()
    .max(2048)
    .refine(isHttpUrl, { message: "Only HTTP(S) URLs are supported" })
    .optional(),
  title: z.string().trim().max(300).optional().default(""),
  html: z.string().max(8_000_000).optional(),
  selectedText: z.string().max(100_000).optional().default(""),
  noteComment: z.string().max(20_000).optional().default(""),
  folder: z.string().max(120).optional().default(""),
  tags: z.array(z.string().max(60)).max(20).optional().default([]),
});

function buildCorsHeaders(req: Request): Record<string, string> {
  return buildClipperCorsHeaders(req.headers.get("origin"));
}

export async function OPTIONS(req: Request) {
  return new NextResponse(null, { status: 204, headers: buildCorsHeaders(req) });
}

export const POST = withApiHandler(async (req: Request) => {
  const corsHeaders = buildCorsHeaders(req);
  try {
    const clipperToken = process.env.PAGEWISE_CLIPPER_TOKEN || "";
    if (
      clipperToken &&
      !verifyClipperToken(req.headers.get("x-pagewise-clipper-token"), clipperToken)
    ) {
      throw new ApiError(401, "Invalid or missing clipper token");
    }
    const body = await req.json();
    const parsed = clipperSchema.parse(body);

    if (parsed.mode === "note") {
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

      return NextResponse.json(
        { ok: true, mode: "note", id: created.id, openPath: `/notes` },
        { status: 201, headers: corsHeaders }
      );
    }

    // mode === "article"
    const safeBase =
      (parsed.title || "web_clip")
        .replace(/[^a-zA-Z0-9_-]+/g, "_")
        .slice(0, 60) || "web_clip";

    if (parsed.url && extractYouTubeVideoId(parsed.url) && !parsed.selectedText.trim()) {
      let yt;
      try {
        yt = await fetchYouTubeTranscript(parsed.url);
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
      return NextResponse.json(
        { ok: true, mode: "article", id: doc.id, openPath: `/reader/${doc.id}` },
        { status: 201, headers: corsHeaders }
      );
    }

    if (parsed.html && parsed.html.trim().length > 40) {
      const doc = await ingestDocument({
        buffer: Buffer.from(parsed.html, "utf8"),
        fileName: `${safeBase}.html`,
        fileType: "html",
        sourceUrl: parsed.url,
        folder: parsed.folder,
        tags: Array.from(new Set([...parsed.tags, "web-clip"])),
      });
      return NextResponse.json(
        { ok: true, mode: "article", id: doc.id, openPath: `/reader/${doc.id}` },
        { status: 201, headers: corsHeaders }
      );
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
      return NextResponse.json(
        { ok: true, mode: "article", id: doc.id, openPath: `/reader/${doc.id}` },
        { status: 201, headers: corsHeaders }
      );
    }

    throw new ApiError(400, "No page HTML or selected text provided to clip");
  } catch (err) {
    const res = formatErrorResponse(err);
    for (const [k, v] of Object.entries(corsHeaders)) {
      res.headers.set(k, v);
    }
    return res;
  }
});
