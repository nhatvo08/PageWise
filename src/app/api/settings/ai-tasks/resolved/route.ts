import { NextResponse } from "next/server";
import { withApiHandler } from "@/shared/api/route-handler";
import { inspectAiTask, taskRequestSchema } from "@/features/settings/server";

export const GET = withApiHandler(async (request: Request) => {
  const { searchParams } = new URL(request.url);
  const parsed = taskRequestSchema.parse(Object.fromEntries(searchParams.entries()));
  const { taskId, ...ctx } = parsed;
  return NextResponse.json(inspectAiTask(taskId, ctx));
});
