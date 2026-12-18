import { NextResponse } from "next/server";
import { withApiHandler } from "@/shared/api/route-handler";
import { dailyNoteSchema, getOrCreateDailyNote } from "@/features/notes/server";

export const POST = withApiHandler(async (req: Request) => {
  const raw = await req.json().catch(() => ({}));
  const parsed = dailyNoteSchema.parse(raw);
  const result = getOrCreateDailyNote(parsed);
  return NextResponse.json(result, { status: result.created ? 201 : 200 });
});
