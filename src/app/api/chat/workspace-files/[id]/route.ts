import fs from "fs";
import { NextResponse } from "next/server";
import { ApiError, withApiHandler } from "@/shared/api/route-handler";
import {
  getWorkspaceFileRowById,
  resolveWorkspaceStoredFile,
} from "@/features/chat/server";

export const GET = withApiHandler(
  async (
    _req: Request,
    context: { params: Promise<{ id: string }> }
  ) => {
    const { id } = await context.params;
    const row = getWorkspaceFileRowById(id);
    if (!row) {
      throw new ApiError(404, "Workspace file not found");
    }
    const fullPath = resolveWorkspaceStoredFile(row.storedFileName);
    if (!fullPath) {
      throw new ApiError(404, "Workspace file missing on disk");
    }
    const buffer = fs.readFileSync(fullPath);
    const isInline =
      row.kind === "image" || row.kind === "pdf" || row.kind === "audio";
    const safeName = encodeURIComponent(row.originalName || "file");
    return new NextResponse(buffer, {
      status: 200,
      headers: {
        "Content-Type": row.mediaType || "application/octet-stream",
        "Content-Disposition": `${isInline ? "inline" : "attachment"}; filename*=UTF-8''${safeName}`,
        "Cache-Control": "private, max-age=3600",
        "X-Content-Type-Options": "nosniff",
      },
    });
  }
);
