import { NextResponse } from "next/server";
import { ApiError, withApiHandler } from "@/shared/api/route-handler";
import { saveNoteImageAsset } from "@/features/notes/server";
import { parseFormDataWithLimit } from "@/lib/security/request-body";

export const POST = withApiHandler(async (req: Request) => {
  const form = await parseFormDataWithLimit(
    req,
    10 * 1024 * 1024 + 1024 * 1024
  );

  const file = form.get("file");
  if (!(file instanceof File)) {
    throw new ApiError(400, "Missing image file");
  }
  if (file.size === 0) {
    throw new ApiError(400, "Empty image file");
  }
  if (file.size > 10 * 1024 * 1024) {
    throw new ApiError(400, "Image exceeds 10 MB limit");
  }

  const buffer = Buffer.from(await file.arrayBuffer());
  const asset = saveNoteImageAsset(buffer, file.name || "image");
  return NextResponse.json({ asset }, { status: 201 });
});
