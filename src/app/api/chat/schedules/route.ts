import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { ApiError, withApiHandler } from "@/shared/api/route-handler";
import {
  createScheduledWorkflow,
  deleteScheduledWorkflow,
  ensureInAppSchedulerStarted,
  listScheduledWorkflows,
  updateScheduledWorkflow,
} from "@/features/chat-extensions/server";

export const GET = withApiHandler(async () => {
  ensureInAppSchedulerStarted();
  return NextResponse.json({ schedules: listScheduledWorkflows() });
});

export const POST = withApiHandler(async (req: NextRequest) => {
  ensureInAppSchedulerStarted();
  const body = await req.json();
  const schedule = createScheduledWorkflow(body);
  return NextResponse.json({ schedule }, { status: 201 });
});

export const PATCH = withApiHandler(async (req: NextRequest) => {
  const body = await req.json();
  const schedule = updateScheduledWorkflow(body);
  return NextResponse.json({ schedule });
});

const deleteSchema = z.object({ id: z.string().trim().min(1).max(120) });

export const DELETE = withApiHandler(async (req: NextRequest) => {
  const { searchParams } = new URL(req.url);
  const queryId = searchParams.get("id");
  const id = queryId ?? deleteSchema.parse(await req.json()).id;
  if (!id) throw new ApiError(400, "Schedule id is required");
  const result = deleteScheduledWorkflow(id);
  return NextResponse.json(result);
});
