import { NextResponse } from "next/server";
import { withApiHandler } from "@/shared/api/route-handler";
import {
  aiGenerateFlashcardsSchema,
  batchCreateFlashcards,
  batchCreateFlashcardsSchema,
  createFlashcard,
  createFlashcardSchema,
  generateAiFlashcards,
  listFlashcards,
} from "@/features/flashcards/server";

export const GET = withApiHandler(async (req: Request) => {
  const { searchParams } = new URL(req.url);
  const result = listFlashcards({
    documentId: searchParams.get("documentId"),
    dueOnly: searchParams.get("dueOnly") === "true",
  });
  return NextResponse.json(result);
});

export const POST = withApiHandler(async (req: Request) => {
  const body = await req.json();

  if (body?.action === "batch-create") {
    const parsed = batchCreateFlashcardsSchema.parse(body);
    const flashcards = batchCreateFlashcards(parsed);
    return NextResponse.json({ flashcards }, { status: 201 });
  }

  if (body?.action === "ai-generate") {
    const parsed = aiGenerateFlashcardsSchema.parse(body);
    const { status, body: payload } = await generateAiFlashcards(parsed);
    return NextResponse.json(payload, { status });
  }

  const parsed = createFlashcardSchema.parse(body);
  const flashcard = createFlashcard(parsed);
  return NextResponse.json({ flashcard }, { status: 201 });
});
