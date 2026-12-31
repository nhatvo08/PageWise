import { NextResponse } from "next/server";
import { z } from "zod";
import { ApiError, withApiHandler } from "@/shared/api/route-handler";
import {
  listTurnCheckpoints,
  rewindSessionToCheckpoint,
} from "@/features/chat/server";

const rewindSchema = z.object({
  checkpointId: z.string().min(1).max(120),
  projectId: z.string().max(120).nullable().optional(),
  restoreScope: z
    .object({
      conversation: z.boolean().default(true),
      sandbox: z.boolean().default(true),
      artifacts: z.boolean().default(true),
      notes: z.boolean().default(true),
    })
    .default({ conversation: true, sandbox: true, artifacts: true, notes: true }),
});

export const GET = withApiHandler(
  async (
    _req: Request,
    context: { params: Promise<{ sessionId: string }> }
  ) => {
    const { sessionId } = await context.params;
    if (!sessionId) throw new ApiError(400, "sessionId is required");
    const checkpoints = listTurnCheckpoints(sessionId);
    return NextResponse.json({ checkpoints });
  }
);

export const POST = withApiHandler(
  async (
    req: Request,
    context: { params: Promise<{ sessionId: string }> }
  ) => {
    const { sessionId } = await context.params;
    if (!sessionId) throw new ApiError(400, "sessionId is required");
    const parsed = rewindSchema.parse(await req.json());

    try {
      const result = rewindSessionToCheckpoint({
        sessionId,
        projectId: parsed.projectId ?? null,
        checkpointId: parsed.checkpointId,
        restoreScope: parsed.restoreScope,
      });
      return NextResponse.json(result);
    } catch (err) {
      throw new ApiError(
        404,
        err instanceof Error ? err.message : "Turn checkpoint not found"
      );
    }
  }
);
