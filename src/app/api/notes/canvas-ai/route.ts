import { NextResponse } from "next/server";
import { withApiHandler } from "@/shared/api/route-handler";
import { canvasAiSchema, runCanvasAiAction } from "@/features/notes/server";

export const POST = withApiHandler(async (req: Request) => {
  const body = await req.json();
  const parsed = canvasAiSchema.parse(body);
  const { status, body: payload } = await runCanvasAiAction(parsed, req.signal);
  return NextResponse.json(payload, { status });
});
