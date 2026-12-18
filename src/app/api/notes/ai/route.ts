import { NextResponse } from "next/server";
import { withApiHandler } from "@/shared/api/route-handler";
import { noteAiSchema, runNoteAiAction } from "@/features/notes/server";

export const POST = withApiHandler(async (req: Request) => {
  const body = await req.json();
  const parsed = noteAiSchema.parse(body);
  const { status, body: payload } = await runNoteAiAction(parsed, req.signal);
  return NextResponse.json(payload, { status });
});
