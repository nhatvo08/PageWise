import { NextResponse } from "next/server";
import { withApiHandler } from "@/shared/api/route-handler";
import {
  attachCourseSourceSchema,
  attachOrIngestCourseSource,
} from "@/features/courses/server";

export const POST = withApiHandler(
  async (req: Request, context: { params: Promise<{ id: string }> }) => {
    const { id } = await context.params;
    const body = await req.json();
    const parsed = attachCourseSourceSchema.parse(body);
    const result = await attachOrIngestCourseSource(id, parsed);
    return NextResponse.json(result, { status: 201 });
  }
);
