import { NextResponse } from "next/server";
import {
  createOrResumeStudySession,
  getStudyLauncherContext,
  studySessionScopeSchema,
} from "@/features/study-session/server";
import { withApiHandler } from "@/shared/api/route-handler";

export const GET = withApiHandler(async (req: Request) => {
  const { searchParams } = new URL(req.url);
  const rawScope = searchParams.get("scopeType") || undefined;
  const parsedScope = rawScope ? studySessionScopeSchema.safeParse(rawScope) : null;
  const scopeId = searchParams.get("scopeId") || undefined;

  const ctx = getStudyLauncherContext(
    parsedScope?.success ? parsedScope.data : undefined,
    scopeId
  );
  return NextResponse.json(ctx);
});

export const POST = withApiHandler(async (req: Request) => {
  const body = await req.json();
  const res = createOrResumeStudySession(body);
  return NextResponse.json(res, { status: res.resumed ? 200 : 201 });
});
