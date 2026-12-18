import { NextResponse } from "next/server";
import {
  markActionCardSaved,
  markActionCardSavedSchema,
} from "@/features/chat/server";
import { withApiHandler } from "@/shared/api/route-handler";

export const POST = withApiHandler(async (req: Request) => {
  const input = markActionCardSavedSchema.parse(await req.json());
  return NextResponse.json(markActionCardSaved(input));
});
