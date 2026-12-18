import fs from "fs";
import { Readable } from "stream";
import { withApiHandler } from "@/shared/api/route-handler";
import { resolveCourseAudioFile } from "@/features/courses/server";

export const GET = withApiHandler(
  async (
    req: Request,
    context: { params: Promise<{ id: string; itemId: string }> }
  ) => {
    const { id, itemId } = await context.params;
    const { fullPath, fileName, mimeType, size } = resolveCourseAudioFile(
      id,
      itemId
    );

    const url = new URL(req.url);
    const download = url.searchParams.get("download") === "1";
    const rangeHeader = req.headers.get("range");

    const baseHeaders: Record<string, string> = {
      "Content-Type": mimeType,
      "Accept-Ranges": "bytes",
      "Cache-Control": "private, max-age=3600",
    };
    if (download) {
      baseHeaders["Content-Disposition"] = `attachment; filename="${fileName}"`;
    }

    if (rangeHeader) {
      const match = /^bytes=(\d*)-(\d*)$/.exec(rangeHeader.trim());
      if (match) {
        const unsatisfiable = () =>
          new Response(null, {
            status: 416,
            headers: {
              "Content-Range": `bytes */${size}`,
            },
          });

        if (!match[1] && !match[2]) {
          return unsatisfiable();
        }

        let start: number;
        let end: number;
        if (!match[1] && match[2]) {
          const suffix = Number(match[2]);
          if (!Number.isInteger(suffix) || suffix <= 0 || size === 0) {
            return unsatisfiable();
          }
          start = Math.max(0, size - suffix);
          end = size - 1;
        } else {
          start = Number(match[1]);
          end = match[2] ? Math.min(size - 1, Number(match[2])) : size - 1;
        }

        if (
          !Number.isInteger(start) ||
          !Number.isInteger(end) ||
          start < 0 ||
          start >= size ||
          start > end
        ) {
          return unsatisfiable();
        }

        const chunkSize = end - start + 1;
        const stream = fs.createReadStream(fullPath, { start, end });
        const webStream = Readable.toWeb(stream) as ReadableStream;
        return new Response(webStream, {
          status: 206,
          headers: {
            ...baseHeaders,
            "Content-Range": `bytes ${start}-${end}/${size}`,
            "Content-Length": String(chunkSize),
          },
        });
      }
    }

    const stream = fs.createReadStream(fullPath);
    const webStream = Readable.toWeb(stream) as ReadableStream;
    return new Response(webStream, {
      status: 200,
      headers: {
        ...baseHeaders,
        "Content-Length": String(size),
      },
    });
  }
);
