import { NextResponse } from "next/server";
import { ApiError, withApiHandler } from "@/shared/api/route-handler";
import {
  getRunTraceById,
  listRunTracesForSession,
} from "@/features/chat/server";

export const GET = withApiHandler(async (req: Request) => {
  const url = new URL(req.url);
  const runId = url.searchParams.get("runId");
  const sessionId = url.searchParams.get("sessionId");

  if (runId) {
    const trace = getRunTraceById(runId);
    if (!trace) throw new ApiError(404, "Run trace not found");
    return NextResponse.json({ trace });
  }
  if (!sessionId) {
    throw new ApiError(400, "sessionId or runId query parameter is required");
  }
  const traces = listRunTracesForSession(sessionId, 15);
  return NextResponse.json({ traces });
});
