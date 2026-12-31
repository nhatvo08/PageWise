import { NextResponse } from "next/server";
import { parseSandboxSession } from "../session-query";
import { withApiHandler } from "@/shared/api/route-handler";
import {
  clearSandboxRuns,
  listSandboxRuns,
  recordSandboxRun,
  sandboxRecordRunSchema,
} from "@/features/sandbox/server";

export const GET = withApiHandler(async (req: Request) => {
  const sessionId = parseSandboxSession(req);
  return NextResponse.json({ runs: listSandboxRuns(sessionId) });
});

export const POST = withApiHandler(async (req: Request) => {
  const parsed = sandboxRecordRunSchema.parse(await req.json());
  const run = recordSandboxRun(parsed);
  return NextResponse.json({ run });
});

export const DELETE = withApiHandler(async (req: Request) => {
  const sessionId = parseSandboxSession(req);
  clearSandboxRuns(sessionId);
  return NextResponse.json({ ok: true });
});
