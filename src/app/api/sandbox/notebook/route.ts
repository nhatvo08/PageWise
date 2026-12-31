import { NextResponse } from "next/server";
import { parseSandboxSession } from "../session-query";
import { withApiHandler } from "@/shared/api/route-handler";
import {
  getSandboxNotebook,
  sandboxNotebookSaveSchema,
  saveSandboxNotebook,
} from "@/features/sandbox/server";

export const GET = withApiHandler(async (req: Request) => {
  const sessionId = parseSandboxSession(req);
  return NextResponse.json({ cells: getSandboxNotebook(sessionId) });
});

export const PUT = withApiHandler(async (req: Request) => {
  const parsed = sandboxNotebookSaveSchema.parse(await req.json());
  saveSandboxNotebook(parsed.sessionId, parsed.cells);
  return NextResponse.json({ ok: true });
});
