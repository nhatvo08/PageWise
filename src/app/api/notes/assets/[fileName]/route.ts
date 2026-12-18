import fs from "fs";
import { NextResponse } from "next/server";
import { withApiHandler } from "@/shared/api/route-handler";
import { resolveNoteImageAsset } from "@/features/notes/server";

export const GET = withApiHandler(
  async (
    _req: Request,
    { params }: { params: Promise<{ fileName: string }> }
  ) => {
    const { fileName } = await params;
    const resolved = resolveNoteImageAsset(fileName);
    if (!resolved) {
      return NextResponse.json({ error: "Image not found" }, { status: 404 });
    }

    const bytes = fs.readFileSync(resolved.filePath);
    return new NextResponse(new Uint8Array(bytes), {
      status: 200,
      headers: {
        "Content-Type": resolved.contentType,
        "Cache-Control": "public, max-age=31536000, immutable",
        "X-Content-Type-Options": "nosniff",
      },
    });
  }
);
