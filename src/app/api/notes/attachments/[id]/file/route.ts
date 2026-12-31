import fs from "fs";
import { Readable } from "stream";
import { ApiError, withApiHandler } from "@/shared/api/route-handler";
import { resolveNoteAttachmentFile } from "@/features/notes/server";

const INLINE_SAFE_KINDS = new Set(["pdf", "image", "audio", "video"]);

function encodeDispositionFilename(fileName: string): string {
  const ascii = fileName.replace(/[^\x20-\x7E]/g, "_").replace(/["\\]/g, "_");
  const encoded = encodeURIComponent(fileName);
  return `filename="${ascii}"; filename*=UTF-8''${encoded}`;
}

export const GET = withApiHandler(
  async (
    req: Request,
    context: { params: Promise<{ id: string }> }
  ) => {
    const { id } = await context.params;
    const resolved = resolveNoteAttachmentFile(id);
    if (!resolved) {
      throw new ApiError(404, "Attachment file not found");
    }

    const url = new URL(req.url);
    const forceDownload = url.searchParams.get("download") === "1";
    const isSvg = resolved.mimeType.includes("svg");
    const disposition =
      !forceDownload && INLINE_SAFE_KINDS.has(resolved.fileKind) && !isSvg
        ? "inline"
        : "attachment";

    const headers: Record<string, string> = {
      "Content-Type": isSvg && disposition === "inline" ? "application/octet-stream" : resolved.mimeType,
      "Content-Disposition": `${disposition}; ${encodeDispositionFilename(resolved.fileName)}`,
      "X-Content-Type-Options": "nosniff",
      "Cache-Control": "private, max-age=3600",
      "Accept-Ranges": "bytes",
    };

    const rangeHeader = req.headers.get("range");
    if (rangeHeader && (resolved.fileKind === "audio" || resolved.fileKind === "video")) {
      const m = /^bytes=(\d*)-(\d*)$/.exec(rangeHeader.trim());
      if (m) {
        const start = m[1] ? parseInt(m[1], 10) : 0;
        const end = m[2] ? Math.min(parseInt(m[2], 10), resolved.fileSize - 1) : resolved.fileSize - 1;
        if (start >= 0 && start <= end && start < resolved.fileSize) {
          const chunkSize = end - start + 1;
          headers["Content-Range"] = `bytes ${start}-${end}/${resolved.fileSize}`;
          headers["Content-Length"] = String(chunkSize);
          const stream = fs.createReadStream(resolved.filePath, { start, end });
          return new Response(Readable.toWeb(stream) as ReadableStream, {
            status: 206,
            headers,
          });
        }
      }
    }

    headers["Content-Length"] = String(resolved.fileSize);
    const stream = fs.createReadStream(resolved.filePath);
    return new Response(Readable.toWeb(stream) as ReadableStream, {
      status: 200,
      headers,
    });
  }
);
