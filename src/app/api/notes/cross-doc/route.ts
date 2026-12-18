import { NextResponse } from "next/server";
import { withApiHandler } from "@/shared/api/route-handler";
import {
  crossDocAiSchema,
  runCrossDocAiAction,
} from "@/features/notes/server";

export const POST = withApiHandler(async (req: Request) => {
  const body = await req.json();
  const parsed = crossDocAiSchema.parse(body);
  const { status, body: payload } = await runCrossDocAiAction(parsed);
  return NextResponse.json(payload, { status });
});
