import { NextResponse } from "next/server";
import { ApiError, withApiHandler } from "@/shared/api/route-handler";
import {
  clientToolResultSchema,
  completeClientToolCheckpoint,
} from "@/features/chat/server";

export const POST = withApiHandler(
  async (
    req: Request,
    context: { params: Promise<{ runId: string }> }
  ) => {
    const { runId } = await context.params;
    if (!runId) throw new ApiError(400, "runId is required");
    const parsed = clientToolResultSchema.parse(await req.json());
    const completed = completeClientToolCheckpoint({ runId, result: parsed });
    if (!completed) {
      throw new ApiError(404, "Run checkpoint not found");
    }
    return NextResponse.json(completed);
  }
);
