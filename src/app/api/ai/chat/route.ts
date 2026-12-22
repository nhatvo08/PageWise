import { NextResponse } from "next/server";
import { ApiError, withApiHandler } from "@/shared/api/route-handler";
import {
  chatRequestSchema,
  createChatRunStreamResponse,
  releaseSessionTurn,
  reserveSessionTurn,
  stopSessionChatRuns,
  streamChatReply,
  waitForChatSessionRunsToSettle,
} from "@/features/chat/server";

export const GET = withApiHandler(async (req: Request) => {
  const { searchParams } = new URL(req.url);
  const runId = searchParams.get("runId");
  if (!runId) {
    throw new ApiError(400, "runId is required");
  }
  return createChatRunStreamResponse(runId);
});

export const POST = withApiHandler(async (req: Request) => {
  const body = await req.json();
  const parsed = chatRequestSchema.parse(body);
  const useBackground = (parsed.streamFormat ?? "text") === "events";
  const turnLock = reserveSessionTurn(parsed.sessionId);
  try {
    const res = await streamChatReply(parsed, req.signal, {
      turnLock,
      backgroundRun: useBackground,
    });
    if (!useBackground) {
      releaseSessionTurn(turnLock);
    }
    return res;
  } catch (err) {
    releaseSessionTurn(turnLock);
    throw err;
  }
});

export const DELETE = withApiHandler(async (req: Request) => {
  const { searchParams } = new URL(req.url);
  const sessionId = searchParams.get("sessionId");
  if (!sessionId) {
    throw new ApiError(400, "sessionId is required");
  }
  const result = stopSessionChatRuns(sessionId);
  await waitForChatSessionRunsToSettle(sessionId);
  return NextResponse.json(result);
});
