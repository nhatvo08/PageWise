import { NextResponse } from "next/server";
import { withApiHandler } from "@/shared/api/route-handler";
import {
  attachmentAiActionSchema,
  runAttachmentAiAction,
} from "@/features/notes/server";

export const POST = withApiHandler(
  async (
    req: Request,
    context: { params: Promise<{ id: string }> }
  ) => {
    const { id } = await context.params;
    const body = await req.json();
    const parsed = attachmentAiActionSchema.parse(body);
    const result = await runAttachmentAiAction(id, parsed, req.signal);
    return NextResponse.json(result);
  }
);
