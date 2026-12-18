import { NextResponse } from "next/server";
import {
  recordSavedNote,
  recordSavedNoteSchema,
} from "@/features/chat/server";
import { withApiHandler } from "@/shared/api/route-handler";

export const POST = withApiHandler(async (req: Request) => {
  const input = recordSavedNoteSchema.parse(await req.json());
  return NextResponse.json(recordSavedNote(input));
});
