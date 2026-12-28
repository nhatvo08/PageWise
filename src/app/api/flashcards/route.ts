import { NextResponse } from "next/server";
import { withApiHandler } from "@/shared/api/route-handler";
import {
  aiGenerateFlashcardsSchema,
  batchCreateFlashcards,
  batchCreateFlashcardsSchema,
  createFlashcard,
  createFlashcardSchema,
  createOcclusionFlashcards,
  createOcclusionFlashcardsSchema,
  generateAiFlashcards,
  listFlashcards,
  unburyFlashcards,
  upgradeManualFlashcardsSchema,
  upgradeManualFlashcardsWithAi,
} from "@/features/flashcards/server";

export const GET = withApiHandler(async (req: Request) => {
  const { searchParams } = new URL(req.url);
  const extraNew = Math.max(0, Number(searchParams.get("extraNew") || 0) || 0);
  const extraReview = Math.max(
    0,
    Number(searchParams.get("extraReview") || 0) || 0
  );
  const result = listFlashcards({
    documentId: searchParams.get("documentId"),
    dueOnly: searchParams.get("dueOnly") === "true",
    extraNew,
    extraReview,
    ignoreDailyCaps: searchParams.get("ignoreDailyCaps") === "true",
  });
  return NextResponse.json(result);
});

export const POST = withApiHandler(async (req: Request) => {
  const body = await req.json();

  if (body?.action === "unbury-all") {
    const res = unburyFlashcards(
      typeof body.documentId === "string" ? body.documentId : null
    );
    return NextResponse.json(res);
  }

  if (body?.action === "create-occlusion") {
    const parsed = createOcclusionFlashcardsSchema.parse(body);
    const result = createOcclusionFlashcards(parsed);
    return NextResponse.json(result, { status: 201 });
  }

  if (body?.action === "batch-create") {
    const parsed = batchCreateFlashcardsSchema.parse(body);
    const { flashcards, skippedDuplicates } = batchCreateFlashcards(parsed);
    return NextResponse.json(
      { flashcards, skippedDuplicates },
      { status: 201 }
    );
  }

  if (body?.action === "ai-generate") {
    const parsed = aiGenerateFlashcardsSchema.parse(body);
    const { status, body: payload } = await generateAiFlashcards(parsed);
    return NextResponse.json(payload, { status });
  }

  if (body?.action === "upgrade-manual") {
    const parsed = upgradeManualFlashcardsSchema.parse(body);
    const result = await upgradeManualFlashcardsWithAi(parsed, req.signal);
    return NextResponse.json(result);
  }

  const parsed = createFlashcardSchema.parse(body);
  const flashcard = createFlashcard(parsed);
  return NextResponse.json({ flashcard }, { status: 201 });
});
