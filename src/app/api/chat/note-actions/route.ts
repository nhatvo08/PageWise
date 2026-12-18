import { NextResponse } from "next/server";
import { approveNoteAction, approveNoteActionSchema } from "@/features/chat/server";
import { withApiHandler } from "@/shared/api/route-handler";

export const POST = withApiHandler(async (req: Request) => {
  const input = approveNoteActionSchema.parse(await req.json());
  return NextResponse.json({ target: approveNoteAction(input) });
});
