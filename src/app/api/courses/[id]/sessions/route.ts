import { NextResponse } from "next/server";
import { withApiHandler } from "@/shared/api/route-handler";
import {
  createCourseChatSession,
  createCourseChatSessionSchema,
  listCourseChatSessions,
} from "@/features/courses/server";

export const GET = withApiHandler(
  async (_req: Request, context: { params: Promise<{ id: string }> }) => {
    const { id } = await context.params;
    return NextResponse.json({ sessions: listCourseChatSessions(id) });
  }
);

export const POST = withApiHandler(
  async (req: Request, context: { params: Promise<{ id: string }> }) => {
    const { id } = await context.params;
    const body = await req.json().catch(() => ({}));
    const parsed = createCourseChatSessionSchema.parse(body);
    const session = createCourseChatSession(id, parsed);
    return NextResponse.json({ session }, { status: 201 });
  }
);
