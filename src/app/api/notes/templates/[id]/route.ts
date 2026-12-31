import { NextResponse } from "next/server";
import { withApiHandler } from "@/shared/api/route-handler";
import { deleteCustomNoteTemplate } from "@/features/notes/server";

export const DELETE = withApiHandler(
  async (_req: Request, { params }: { params: Promise<{ id: string }> }) => {
    const { id } = await params;
    deleteCustomNoteTemplate(id);
    return NextResponse.json({ ok: true });
  }
);
