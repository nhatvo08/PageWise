import { NextResponse } from "next/server";
import { withApiHandler } from "@/shared/api/route-handler";
import {
  switchCourseActiveBranch,
  switchCourseBranchSchema,
} from "@/features/courses/server";

export const POST = withApiHandler(
  async (
    req: Request,
    context: { params: Promise<{ id: string; sessionId: string }> }
  ) => {
    const { id, sessionId } = await context.params;
    const body = await req.json();
    const { messageId } = switchCourseBranchSchema.parse(body);
    const session = switchCourseActiveBranch(id, sessionId, messageId);
    return NextResponse.json({ session });
  }
);
