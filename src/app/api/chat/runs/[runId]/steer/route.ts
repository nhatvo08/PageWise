import { NextResponse } from "next/server";
import { z } from "zod";
import { withApiHandler } from "@/shared/api/route-handler";
import { submitRunSteering } from "@/features/chat/server";

const steerBodySchema = z.object({
  sessionId: z.string().trim().min(1).max(120).optional(),
  text: z.string().trim().min(1).max(4000),
});

export const POST = withApiHandler(
  async (
    req: Request,
    context: { params: Promise<{ runId: string }> }
  ) => {
    const { runId } = await context.params;
    const body = steerBodySchema.parse(await req.json());
    const result = submitRunSteering({
      runId,
      sessionId: body.sessionId,
      text: body.text,
    });
    return NextResponse.json(result);
  }
);
