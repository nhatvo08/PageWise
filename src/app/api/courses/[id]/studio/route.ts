import { NextResponse } from "next/server";
import { withApiHandler } from "@/shared/api/route-handler";
import {
  createCourseStudioNote,
  createCourseStudioNoteSchema,
  listCourseStudioItems,
} from "@/features/courses/server";

export const GET = withApiHandler(
  async (_req: Request, context: { params: Promise<{ id: string }> }) => {
    const { id } = await context.params;
    return NextResponse.json({ items: listCourseStudioItems(id) });
  }
);

export const POST = withApiHandler(
  async (req: Request, context: { params: Promise<{ id: string }> }) => {
    const { id } = await context.params;
    const body = await req.json();
    const parsed = createCourseStudioNoteSchema.parse(body);
    const item = createCourseStudioNote(id, parsed);
    return NextResponse.json({ item }, { status: 201 });
  }
);
