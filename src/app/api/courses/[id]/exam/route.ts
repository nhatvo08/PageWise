import { NextResponse } from "next/server";
import { withApiHandler } from "@/shared/api/route-handler";
import {
  courseExamRequestSchema,
  generateCourseExam,
} from "@/features/courses/server";

export const POST = withApiHandler(
  async (req: Request, context: { params: Promise<{ id: string }> }) => {
    const { id } = await context.params;
    const body = await req.json();
    const parsed = courseExamRequestSchema.parse(body);
    const exam = await generateCourseExam(id, parsed);
    return NextResponse.json({ exam });
  }
);
