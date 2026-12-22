import fs from "fs";
import { NextResponse } from "next/server";
import { ApiError, withApiHandler } from "@/shared/api/route-handler";
import { resolveGeneratedFile } from "@/features/chat/server";

export const GET = withApiHandler(
  async (
    req: Request,
    context: { params: Promise<{ fileName: string }> }
  ) => {
    const { fileName } = await context.params;
    const resolved = resolveGeneratedFile(fileName);
    if (!resolved) {
      throw new ApiError(404, "Generated file not found");
    }
    const { searchParams } = new URL(req.url);
    const downloadName =
      searchParams.get("downloadName")?.trim().slice(0, 140) || fileName;
    const buffer = fs.readFileSync(resolved.filePath);
    return new NextResponse(buffer, {
      status: 200,
      headers: {
        "Content-Type": resolved.mediaType,
        "Content-Disposition": `attachment; filename*=UTF-8''${encodeURIComponent(downloadName)}`,
        "Cache-Control": "private, max-age=3600",
        "X-Content-Type-Options": "nosniff",
      },
    });
  }
);
