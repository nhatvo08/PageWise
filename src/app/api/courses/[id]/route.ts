import { NextResponse } from "next/server";
import { withApiHandler } from "@/shared/api/route-handler";
import {
  deleteCourse,
  getCourseDetail,
  updateCourse,
  updateCourseSchema,
} from "@/features/courses/server";

export const GET = withApiHandler(
  async (_req: Request, context: { params: Promise<{ id: string }> }) => {
    const { id } = await context.params;
    const course = getCourseDetail(id);
    return NextResponse.json({ course });
  }
);

export const PATCH = withApiHandler(
  async (req: Request, context: { params: Promise<{ id: string }> }) => {
    const { id } = await context.params;
    const body = await req.json();
    const parsed = updateCourseSchema.parse(body);
    const course = updateCourse(id, parsed);
    return NextResponse.json({ course });
  }
);

export const DELETE = withApiHandler(
  async (_req: Request, context: { params: Promise<{ id: string }> }) => {
    const { id } = await context.params;
    const result = deleteCourse(id);
    return NextResponse.json(result);
  }
);
