import { NextResponse } from "next/server";
import { flashcardAssistSchema, runFlashcardAssist } from "@/features/flashcards/server";
import { withApiHandler } from "@/shared/api/route-handler";

export const POST = withApiHandler(async (req: Request) => {
  const parsed = flashcardAssistSchema.parse(await req.json());
  const result = await runFlashcardAssist(parsed, req.signal);
  return NextResponse.json(result);
});
