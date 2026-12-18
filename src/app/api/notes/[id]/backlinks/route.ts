import { NextResponse } from "next/server";
import { withApiHandler } from "@/shared/api/route-handler";
import { getNoteBacklinksAndOutgoing } from "@/features/notes/server";

export const GET = withApiHandler(
  async (_req: Request, { params }: { params: Promise<{ id: string }> }) => {
    const { id } = await params;
    const result = getNoteBacklinksAndOutgoing(id);
    return NextResponse.json(result);
  }
);
