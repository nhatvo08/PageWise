import { NextResponse } from "next/server";
import { z } from "zod";
import { ApiError, withApiHandler } from "@/shared/api/route-handler";
import {
  canRunStatefulResume,
  executeApprovedCheckpointTool,
  getRunCheckpoint,
  resolveRunApprovalDecision,
  resumeStatefulChatRun,
} from "@/features/chat/server";

const resumeDecisionSchema = z.object({
  decision: z.enum(["approve", "reject", "approve_always"]),
  approvalId: z.string().min(1).max(120).optional(),
  reason: z.string().max(400).optional(),
  executeTool: z.boolean().optional().default(true),
  streamContinuation: z.boolean().optional().default(false),
  savePatternRule: z
    .object({
      scope: z.enum(["global", "project", "session"]),
      toolPattern: z.string().min(1).max(120),
      argPattern: z.string().max(300).optional(),
    })
    .optional(),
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
      savePatternRule: parsed.savePatternRule,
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

    if (
      parsed.streamContinuation &&
      parsed.decision !== "reject" &&
      executionResult?.autoResumePrompt &&
      canRunStatefulResume(resolved.checkpoint)
    ) {
      const streamRes = resumeStatefulChatRun({
        checkpoint: resolved.checkpoint,
        continuationNote: executionResult.autoResumePrompt,
        abortSignal: req.signal,
      });
      if (streamRes) return streamRes;
    }

    return NextResponse.json({
      ok: true,
      checkpoint: resolved.checkpoint,
      policy: resolved.policy,
      statefulResumeAvailable: canRunStatefulResume(resolved.checkpoint),
      ...(executionResult
        ? {
            executionResult,
            autoResumePrompt: executionResult.autoResumePrompt,
          }
        : {}),
    });
  }
);
