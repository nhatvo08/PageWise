import { NextResponse } from "next/server";
import { z } from "zod";
import { withApiHandler } from "@/shared/api/route-handler";
import {
  clearSandboxRuns,
  listSandboxRuns,
  recordSandboxRun,
  sandboxRecordRunSchema,
} from "@/features/sandbox/server";

const sessionSchema = z.object({
  sessionId: z.string().trim().min(1).max(120),
});

export const GET = withApiHandler(async (req: Request) => {
  const url = new URL(req.url);
  const { sessionId } = sessionSchema.parse({
    sessionId: url.searchParams.get("sessionId") ?? "",
  });
  return NextResponse.json({ runs: listSandboxRuns(sessionId) });
});

export const POST = withApiHandler(async (req: Request) => {
  const parsed = sandboxRecordRunSchema.parse(await req.json());
  const run = recordSandboxRun(parsed);
  return NextResponse.json({ run });
});

export const DELETE = withApiHandler(async (req: Request) => {
  const url = new URL(req.url);
  const { sessionId } = sessionSchema.parse({
    sessionId: url.searchParams.get("sessionId") ?? "",
  });
  clearSandboxRuns(sessionId);
  return NextResponse.json({ ok: true });
});
