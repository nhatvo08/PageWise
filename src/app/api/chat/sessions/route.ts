import { NextResponse } from "next/server";
import { ApiError, withApiHandler } from "@/shared/api/route-handler";
import {
  createStandaloneSession,
  createStandaloneSessionSchema,
  deleteStandaloneSession,
  getActiveRunsForSession,
  getRunningSessionIds,
  getStandaloneSessionById,
  getStandaloneSessionMessages,
  listStandaloneSessions,
  updateStandaloneSession,
  updateStandaloneSessionSchema,
} from "@/features/standalone-chat/server";

export const GET = withApiHandler(async (req: Request) => {
  const { searchParams } = new URL(req.url);
  const sessionId = searchParams.get("sessionId");
  if (sessionId) {
    const session = getStandaloneSessionById(sessionId);
    if (!session) throw new ApiError(404, "Chat session not found");
    const messages = getStandaloneSessionMessages(sessionId);
    const activeRuns = getActiveRunsForSession(sessionId);
    return NextResponse.json({ session, messages, activeRuns });
  }

  const scopeParam = searchParams.get("scope");
  const scope =
    scopeParam === "document" || scopeParam === "all"
      ? scopeParam
      : "standalone";
  const projectId = searchParams.get("projectId");
  const search = searchParams.get("search") || undefined;

  const sessions = listStandaloneSessions({ scope, projectId, search });
  const runningSessionIds = getRunningSessionIds();
  return NextResponse.json({ sessions, runningSessionIds });
});

export const POST = withApiHandler(async (req: Request) => {
  const body = await req.json();
  const parsed = createStandaloneSessionSchema.parse(body);
  const session = createStandaloneSession(parsed);
  return NextResponse.json({ session }, { status: 201 });
});

export const PATCH = withApiHandler(async (req: Request) => {
  const body = await req.json();
  const parsed = updateStandaloneSessionSchema.parse(body);
  const result = updateStandaloneSession(parsed);
  return NextResponse.json(result);
});

export const DELETE = withApiHandler(async (req: Request) => {
  const { searchParams } = new URL(req.url);
  const sessionId = searchParams.get("sessionId");
  if (!sessionId) throw new ApiError(400, "sessionId required");
  deleteStandaloneSession(sessionId);
  return NextResponse.json({ ok: true });
});
