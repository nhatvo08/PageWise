import { NextResponse } from "next/server";
import { withApiHandler } from "@/shared/api/route-handler";
import { taskTestSchema, testAiTaskConfig } from "@/features/settings/server";

export const POST = withApiHandler(async (request: Request) => {
  const body = await request.json();
  const parsed = taskTestSchema.parse(body);
  return NextResponse.json(await testAiTaskConfig(parsed));
});
