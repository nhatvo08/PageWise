import { NextResponse } from "next/server";
import { z } from "zod";
import { ApiError, withApiHandler } from "@/shared/api/route-handler";
import {
  clientToolResultSchema,
  completeClientToolCheckpoint,
} from "@/features/chat/server";
import { resolveClientSandboxExecution } from "@/features/sandbox/server";

const extendedClientToolSchema = clientToolResultSchema.extend({
  durationMs: z.number().int().min(0).max(600_000).optional(),
  outputFiles: z
    .array(
      z.object({
        fileName: z.string().min(1).max(160),
        relativePath: z.string().max(240).optional(),
        base64: z.string().max(6_000_000),
      })
    )
    .max(8)
    .optional()
    .default([]),
});

export const POST = withApiHandler(
  async (
    req: Request,
    context: { params: Promise<{ runId: string }> }
  ) => {
    const { runId } = await context.params;
    if (!runId) throw new ApiError(400, "runId is required");
    const parsed = extendedClientToolSchema.parse(await req.json());

    // First try resolving an active live-bridged AI stream waiter so the LLM receives
    // stdout/stderr/charts/files within the SAME turn!
    const liveResolved = resolveClientSandboxExecution(runId, {
      toolCallId: parsed.toolCallId,
      stdout: parsed.stdout,
      stderr: parsed.stderr,
      outcome: parsed.outcome,
      images: parsed.images,
      outputFiles: parsed.outputFiles,
      durationMs: parsed.durationMs,
    });

    const completed = completeClientToolCheckpoint({ runId, result: parsed });
    if (liveResolved) {
      return NextResponse.json({
        ok: true,
        liveResolved: true,
        ...(completed ? { part: completed.part, generatedFiles: completed.generatedFiles } : {}),
      });
    }
    if (!completed) {
      throw new ApiError(404, "Run checkpoint not found");
    }
    return NextResponse.json(completed);
  }
);
