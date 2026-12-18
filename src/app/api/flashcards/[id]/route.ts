import { NextResponse } from "next/server";
import { withApiHandler } from "@/shared/api/route-handler";
import {
  deleteFlashcard,
  patchFlashcardSchema,
  updateOrReviewFlashcard,
} from "@/features/flashcards/server";

export const PATCH = withApiHandler(
  async (req: Request, context: { params: Promise<{ id: string }> }) => {
    const { id } = await context.params;
    const body = await req.json();
    const parsed = patchFlashcardSchema.parse(body);
    const result = updateOrReviewFlashcard(id, parsed);
    return NextResponse.json(result);
  }
);

export const DELETE = withApiHandler(
  async (_req: Request, context: { params: Promise<{ id: string }> }) => {
    const { id } = await context.params;
    const result = deleteFlashcard(id);
    return NextResponse.json(result);
  }
);
