import { NextResponse } from "next/server";
import { withApiHandler } from "@/shared/api/route-handler";
import {
  deleteCourseChatSession,
  getCourseChatSession,
  updateCourseChatSession,
  updateCourseChatSessionSchema,
} from "@/features/courses/server";

export const GET = withApiHandler(
  async (
    _req: Request,
    context: { params: Promise<{ id: string; sessionId: string }> }
  ) => {
    const { id, sessionId } = await context.params;
    return NextResponse.json({ session: getCourseChatSession(id, sessionId) });
  }
);

export const PATCH = withApiHandler(
  async (
    req: Request,
    context: { params: Promise<{ id: string; sessionId: string }> }
  ) => {
    const { id, sessionId } = await context.params;
    const body = await req.json();
    const parsed = updateCourseChatSessionSchema.parse(body);
    return NextResponse.json({
      session: updateCourseChatSession(id, sessionId, parsed),
    });
  }
);

export const DELETE = withApiHandler(
  async (
    _req: Request,
    context: { params: Promise<{ id: string; sessionId: string }> }
  ) => {
    const { id, sessionId } = await context.params;
    return NextResponse.json(deleteCourseChatSession(id, sessionId));
  }
);
