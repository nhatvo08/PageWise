import { NextResponse } from "next/server";
import { withApiHandler } from "@/shared/api/route-handler";
import {
  visionRequestSchema,
  runVisionAnalysis,
} from "@/features/vision/server";

export const POST = withApiHandler(async (req: Request) => {
  const body = await req.json();
  const parsed = visionRequestSchema.parse(body);
  const result = await runVisionAnalysis(parsed, req.signal);
  return NextResponse.json(result);
});
