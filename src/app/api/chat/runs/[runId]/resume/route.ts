import { NextResponse } from "next/server";
import { z } from "zod";
import { ApiError, withApiHandler } from "@/shared/api/route-handler";
import {
  executeApprovedCheckpointTool,
  getRunCheckpoint,
  resolveRunApprovalDecision,
} from "@/features/chat/server";

const resumeDecisionSchema = z.object({
  decision: z.enum(["approve", "reject", "approve_always"]),
  approvalId: z.string().min(1).max(120).optional(),
  reason: z.string().max(400).optional(),
  executeTool: z.boolean().optional().default(true),
});

export const GET = withApiHandler(
  async (
    _req: Request,
    context: { params: Promise<{ runId: string }> }
  ) => {
    const { runId } = await context.params;
    if (!runId) throw new ApiError(400, "runId is required");
    const checkpoint = getRunCheckpoint(runId);
    if (!checkpoint) {
      throw new ApiError(404, "Run checkpoint not found");
    }
    return NextResponse.json({ checkpoint });
  }
);

export const POST = withApiHandler(
  async (
    req: Request,
    context: { params: Promise<{ runId: string }> }
  ) => {
    const { runId } = await context.params;
    if (!runId) throw new ApiError(400, "runId is required");
    const body = await req.json();
    const parsed = resumeDecisionSchema.parse(body);

    const resolved = resolveRunApprovalDecision({
      runId,
      decision: parsed.decision,
      approvalId: parsed.approvalId,
      reason: parsed.reason,
    });
    if (!resolved) {
      throw new ApiError(
        409,
        "Run checkpoint is not awaiting approval or was already resolved."
      );
    }

    const executionResult =
      parsed.decision !== "reject" && parsed.executeTool !== false
        ? await executeApprovedCheckpointTool(resolved.checkpoint)
        : null;

    return NextResponse.json({
      ok: true,
      checkpoint: resolved.checkpoint,
      policy: resolved.policy,
      ...(executionResult
        ? {
            executionResult,
            autoResumePrompt: executionResult.autoResumePrompt,
          }
        : {}),
    });
  }
);
