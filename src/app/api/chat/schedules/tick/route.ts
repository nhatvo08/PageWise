import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { withApiHandler } from "@/shared/api/route-handler";
import {
  ensureInAppSchedulerStarted,
  executeScheduledWorkflow,
  runDueScheduledWorkflows,
} from "@/features/chat-extensions/server";

const tickSchema = z
  .object({
    runNowId: z.string().trim().min(1).max(120).optional(),
  })
  .optional();

export const POST = withApiHandler(async (req: NextRequest) => {
  ensureInAppSchedulerStarted();
  const raw = await req.json().catch(() => undefined);
  const parsed = tickSchema.parse(raw);

  if (parsed?.runNowId) {
    const res = await executeScheduledWorkflow(parsed.runNowId);
    return NextResponse.json({
      ran: [{ workflowId: res.workflow.id, sessionId: res.sessionId }],
      workflow: res.workflow,
    });
  }

  const result = await runDueScheduledWorkflows();
  return NextResponse.json(result);
});
