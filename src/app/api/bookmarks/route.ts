import { NextResponse } from "next/server";
import { ApiError, withApiHandler } from "@/shared/api/route-handler";
import {
  createBookmark,
  createBookmarkSchema,
  listBookmarksByDocument,
} from "@/features/bookmarks/server";

export const GET = withApiHandler(async (req: Request) => {
  const { searchParams } = new URL(req.url);
  const documentId = searchParams.get("documentId")?.trim();
  if (!documentId) {
    throw new ApiError(400, "documentId is required");
  }

  const bookmarks = listBookmarksByDocument(documentId);
  return NextResponse.json({ bookmarks });
});

export const POST = withApiHandler(async (req: Request) => {
  const body = await req.json();
  const parsed = createBookmarkSchema.parse(body);
  const bookmark = createBookmark(parsed);
  return NextResponse.json({ bookmark }, { status: 201 });
});
