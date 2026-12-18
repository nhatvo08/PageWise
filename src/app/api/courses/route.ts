import { NextResponse } from "next/server";
import { withApiHandler } from "@/shared/api/route-handler";
import {
  createCourse,
  createCourseSchema,
  listCourses,
} from "@/features/courses/server";

export const GET = withApiHandler(async () => {
  const courses = listCourses();
  return NextResponse.json({ courses });
});

export const POST = withApiHandler(async (req: Request) => {
  const body = await req.json();
  const parsed = createCourseSchema.parse(body);
  const course = createCourse(parsed);
  return NextResponse.json({ course }, { status: 201 });
});
