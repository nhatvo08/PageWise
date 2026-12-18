import { NextResponse } from "next/server";
import { withApiHandler } from "@/shared/api/route-handler";
import {
  deleteBookmark,
  updateBookmark,
  updateBookmarkSchema,
} from "@/features/bookmarks/server";

export const PATCH = withApiHandler(
  async (req: Request, context: { params: Promise<{ id: string }> }) => {
    const { id } = await context.params;
    const body = await req.json();
    const parsed = updateBookmarkSchema.parse(body);
    const bookmark = updateBookmark(id, parsed);
    return NextResponse.json({ bookmark });
  }
);

export const DELETE = withApiHandler(
  async (_req: Request, context: { params: Promise<{ id: string }> }) => {
    const { id } = await context.params;
    deleteBookmark(id);
    return NextResponse.json({ ok: true });
  }
);
