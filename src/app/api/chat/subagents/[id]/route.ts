import { NextResponse } from "next/server";
import { z } from "zod";
import { ApiError, withApiHandler } from "@/shared/api/route-handler";
import {
  abortBackgroundSubagent,
  applySubagentDiffsToSession,
  discardSubagentDiffs,
  getSubagentRun,
} from "@/features/chat/server";

const subagentActionSchema = z.discriminatedUnion("action", [
  z.object({
    action: z.literal("apply_diff"),
    sessionId: z.string().min(1),
    projectId: z.string().nullable().optional(),
    paths: z.array(z.string().min(1).max(240)).max(40).optional(),
  }),
  z.object({
    action: z.literal("discard_diff"),
  }),
  z.object({
    action: z.literal("abort"),
  }),
]);

export const GET = withApiHandler(
  async (_req: Request, context: { params: Promise<{ id: string }> }) => {
    const { id } = await context.params;
    if (!id) throw new ApiError(400, "Subagent ID is required");
    const run = getSubagentRun(id);
    if (!run) throw new ApiError(404, "Subagent run not found");
    return NextResponse.json({ run });
  }
);

export const POST = withApiHandler(
  async (req: Request, context: { params: Promise<{ id: string }> }) => {
    const { id } = await context.params;
    if (!id) throw new ApiError(400, "Subagent ID is required");
    const parsed = subagentActionSchema.parse(await req.json());

    if (parsed.action === "abort") {
      const ok = abortBackgroundSubagent(id);
      return NextResponse.json({ ok, run: getSubagentRun(id) });
    }
    if (parsed.action === "discard_diff") {
      const ok = discardSubagentDiffs(id);
      if (!ok) throw new ApiError(404, "Subagent run not found");
      return NextResponse.json({ ok: true, run: getSubagentRun(id) });
    }

    const res = applySubagentDiffsToSession({
      subagentId: id,
      sessionId: parsed.sessionId,
      projectId: parsed.projectId ?? null,
      paths: parsed.paths,
    });
    if (!res.ok) {
      throw new ApiError(400, res.error || "Failed to apply subagent diffs");
    }
    return NextResponse.json({
      ...res,
      run: getSubagentRun(id),
    });
  }
);
