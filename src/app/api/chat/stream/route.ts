import { NextResponse } from "next/server";
import { ApiError, withApiHandler } from "@/shared/api/route-handler";
import {
  createRunStreamResponse,
  getActiveRunsForSession,
  getRunningSessionIds,
  releaseStandaloneSessionTurn,
  reserveStandaloneSessionTurn,
  standaloneStreamRequestSchema,
  stopStandaloneSessionRuns,
  streamStandaloneChatReply,
  waitForSessionRunsToSettle,
} from "@/features/standalone-chat/server";

export const GET = withApiHandler(async (req: Request) => {
  const { searchParams } = new URL(req.url);
  const runId = searchParams.get("runId");
  if (runId) {
    return createRunStreamResponse(runId);
  }
  const sessionId = searchParams.get("sessionId");
  if (sessionId) {
    return NextResponse.json({
      activeRuns: getActiveRunsForSession(sessionId),
    });
  }
  return NextResponse.json({
    runningSessionIds: getRunningSessionIds(),
  });
});

export const POST = withApiHandler(async (req: Request) => {
  const body = await req.json();
  const parsed = standaloneStreamRequestSchema.parse(body);
  // Reserve synchronously so two tabs (or a double-click) cannot start
  // overlapping turns in one conversation. Compare Mode shares one lock
  // between its two provider slots.
  const turnLock = reserveStandaloneSessionTurn(
    parsed.sessionId,
    parsed.compareGroupId,
    parsed.compareSlot
  );
  try {
    return await streamStandaloneChatReply(parsed, turnLock);
  } catch (err) {
    releaseStandaloneSessionTurn(turnLock);
    throw err;
  }
});

export const DELETE = withApiHandler(async (req: Request) => {
  const { searchParams } = new URL(req.url);
  const sessionId = searchParams.get("sessionId");
  if (!sessionId) throw new ApiError(400, "sessionId required");
  const { stoppedCount } = stopStandaloneSessionRuns(sessionId);
  // Wait for the aborted stream to flush its partial assistant message before
  // the client re-reads the conversation.
  await waitForSessionRunsToSettle(sessionId);
  return NextResponse.json({ ok: true, stoppedCount });
});
