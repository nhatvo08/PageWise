import { NextResponse } from "next/server";
import { withApiHandler } from "@/shared/api/route-handler";
import {
  createChatRunStreamResponse,
  getActiveChatRunsForSession,
  stopSessionChatRuns,
  waitForChatSessionRunsToSettle,
} from "@/features/chat/server";
import { getCourseChatSession } from "@/features/courses/server";

export const GET = withApiHandler(
  async (
    _req: Request,
    context: { params: Promise<{ id: string; sessionId: string }> }
  ) => {
    const { id, sessionId } = await context.params;
    getCourseChatSession(id, sessionId);
    const runs = getActiveChatRunsForSession(sessionId);
    return NextResponse.json({ runs });
  }
);

export const POST = withApiHandler(
  async (
    req: Request,
    context: { params: Promise<{ id: string; sessionId: string }> }
  ) => {
    const { id, sessionId } = await context.params;
    getCourseChatSession(id, sessionId);
    const url = new URL(req.url);
    const runId = url.searchParams.get("runId");
    const runs = getActiveChatRunsForSession(sessionId);
    const targetRunId = runId || runs[0]?.runId;
    if (!targetRunId) {
      return NextResponse.json(
        { error: "No active run for this course chat session" },
        { status: 404 }
      );
    }
    return createChatRunStreamResponse(targetRunId, undefined, sessionId);
  }
);

export const DELETE = withApiHandler(
  async (
    _req: Request,
    context: { params: Promise<{ id: string; sessionId: string }> }
  ) => {
    const { id, sessionId } = await context.params;
    getCourseChatSession(id, sessionId);
    const result = stopSessionChatRuns(sessionId);
    await waitForChatSessionRunsToSettle(sessionId);
    return NextResponse.json({ ok: true, ...result });
  }
);
