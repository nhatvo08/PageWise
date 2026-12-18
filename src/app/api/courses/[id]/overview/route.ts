import { NextResponse } from "next/server";
import { withApiHandler } from "@/shared/api/route-handler";
import {
  courseOverviewRequestSchema,
  generateCourseOverview,
} from "@/features/courses/server";

export const POST = withApiHandler(
  async (req: Request, context: { params: Promise<{ id: string }> }) => {
    const { id } = await context.params;
    const body = await req.json().catch(() => ({}));
    const parsed = courseOverviewRequestSchema.parse(body);
    const overview = await generateCourseOverview(id, parsed);
    return NextResponse.json({ overview });
  }
);
