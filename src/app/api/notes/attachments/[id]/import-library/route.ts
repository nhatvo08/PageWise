import { NextResponse } from "next/server";
import { withApiHandler } from "@/shared/api/route-handler";
import { promoteAttachmentToLibrary } from "@/features/notes/server";

export const POST = withApiHandler(
  async (
    _req: Request,
    context: { params: Promise<{ id: string }> }
  ) => {
    const { id } = await context.params;
    const result = await promoteAttachmentToLibrary(id);
    return NextResponse.json(result);
  }
);
