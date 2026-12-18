import { NextResponse } from "next/server";
import { withApiHandler } from "@/shared/api/route-handler";
import {
  deleteCourseStudioItem,
  getCourseStudioItem,
  updateCourseStudioItem,
  updateCourseStudioItemSchema,
} from "@/features/courses/server";

export const GET = withApiHandler(
  async (
    _req: Request,
    context: { params: Promise<{ id: string; itemId: string }> }
  ) => {
    const { id, itemId } = await context.params;
    return NextResponse.json({ item: getCourseStudioItem(id, itemId) });
  }
);

export const PATCH = withApiHandler(
  async (
    req: Request,
    context: { params: Promise<{ id: string; itemId: string }> }
  ) => {
    const { id, itemId } = await context.params;
    const body = await req.json();
    const parsed = updateCourseStudioItemSchema.parse(body);
    return NextResponse.json({
      item: updateCourseStudioItem(id, itemId, parsed),
    });
  }
);

export const DELETE = withApiHandler(
  async (
    _req: Request,
    context: { params: Promise<{ id: string; itemId: string }> }
  ) => {
    const { id, itemId } = await context.params;
    return NextResponse.json(deleteCourseStudioItem(id, itemId));
  }
);
