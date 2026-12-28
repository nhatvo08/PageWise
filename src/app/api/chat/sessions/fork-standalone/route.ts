import { NextRequest, NextResponse } from "next/server";
import { withApiHandler } from "@/shared/api/route-handler";
import {
  forkSessionToStandalone,
  forkToStandaloneSchema,
} from "@/features/standalone-chat/server";

export const POST = withApiHandler(async (req: NextRequest) => {
  const body = forkToStandaloneSchema.parse(await req.json());
  const result = forkSessionToStandalone(body);
  return NextResponse.json(result, { status: 201 });
});
