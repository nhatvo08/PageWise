import { NextResponse } from "next/server";
import { withApiHandler } from "@/shared/api/route-handler";
import {
  generateCourseAudioOverview,
  generateCourseAudioSchema,
} from "@/features/courses/server";

export const POST = withApiHandler(
  async (req: Request, context: { params: Promise<{ id: string }> }) => {
    const { id } = await context.params;
    const body = await req.json().catch(() => ({}));
    const parsed = generateCourseAudioSchema.parse(body);
    const item = await generateCourseAudioOverview(id, parsed);
    return NextResponse.json({ item }, { status: 201 });
  }
);
