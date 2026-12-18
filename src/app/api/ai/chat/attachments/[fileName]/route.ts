import fs from "fs";
import { NextResponse } from "next/server";
import { ApiError, withApiHandler } from "@/shared/api/route-handler";
import { resolveChatAttachmentFile } from "@/features/chat/server";

export const GET = withApiHandler(
  async (_req: Request, ctx: { params: Promise<{ fileName: string }> }) => {
    const { fileName } = await ctx.params;
    const resolved = resolveChatAttachmentFile(fileName);
    if (!resolved) {
      throw new ApiError(404, "Attachment not found");
    }
    const bytes = fs.readFileSync(resolved.filePath);
    return new NextResponse(bytes, {
      status: 200,
      headers: {
        "Content-Type": resolved.mediaType,
        "Content-Disposition": "inline",
        "X-Content-Type-Options": "nosniff",
        "Cache-Control": "private, max-age=31536000, immutable",
      },
    });
  }
);
