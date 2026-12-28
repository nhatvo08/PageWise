import { NextResponse } from "next/server";
import { z } from "zod";
import { withApiHandler } from "@/shared/api/route-handler";
import {
  getSandboxNotebook,
  sandboxNotebookSaveSchema,
  saveSandboxNotebook,
} from "@/features/sandbox/server";

const sessionSchema = z.object({
  sessionId: z.string().trim().min(1).max(120),
});

export const GET = withApiHandler(async (req: Request) => {
  const url = new URL(req.url);
  const { sessionId } = sessionSchema.parse({
    sessionId: url.searchParams.get("sessionId") ?? "",
  });
  return NextResponse.json({ cells: getSandboxNotebook(sessionId) });
});

export const PUT = withApiHandler(async (req: Request) => {
  const parsed = sandboxNotebookSaveSchema.parse(await req.json());
  saveSandboxNotebook(parsed.sessionId, parsed.cells);
  return NextResponse.json({ ok: true });
});
