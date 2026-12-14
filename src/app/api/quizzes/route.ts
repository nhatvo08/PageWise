import { NextResponse } from "next/server";
import { ApiError, withApiHandler } from "@/shared/api/route-handler";
import {
  generateQuiz,
  generateQuizSchema,
  listQuizzes,
  type QuizQuestion,
} from "@/features/quiz/server";

export type { QuizQuestion };

export const GET = withApiHandler(async (req: Request) => {
  const { searchParams } = new URL(req.url);
  const documentId = searchParams.get("documentId");
  if (!documentId) {
    throw new ApiError(400, "documentId required");
  }
  const quizzes = listQuizzes(documentId);
  return NextResponse.json({ quizzes });
});

export const POST = withApiHandler(async (req: Request) => {
  const body = await req.json();
  const parsed = generateQuizSchema.parse(body);
  const quiz = await generateQuiz(parsed);
  return NextResponse.json({ quiz }, { status: 201 });
});
