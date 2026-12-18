import { NextResponse } from "next/server";
import { withApiHandler } from "@/shared/api/route-handler";
import { convertStudioItemToSource } from "@/features/courses/server";

export const POST = withApiHandler(
  async (
    _req: Request,
    context: { params: Promise<{ id: string; itemId: string }> }
  ) => {
    const { id, itemId } = await context.params;
    const result = await convertStudioItemToSource(id, itemId);
    return NextResponse.json(result, { status: 201 });
  }
);
