import { NextResponse } from "next/server";
import { ApiError, withApiHandler } from "@/shared/api/route-handler";
import {
  createManualQuiz,
  deleteQuiz,
  generateOfflineQuiz,
  generateQuiz,
  generateQuizSchema,
  listQuizzes,
  manualQuizSchema,
  offlineQuizSchema,
  selfGradeSchema,
  submitSelfGradeAttempt,
  updateManualQuizSchema,
  updateQuizQuestions,
  upgradeOfflineQuizWithAi,
  upgradeQuizSchema,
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

  if (body?.mode === "offline") {
    const parsed = offlineQuizSchema.parse(body);
    const quiz = generateOfflineQuiz(parsed);
    return NextResponse.json({ quiz }, { status: 201 });
  }

  if (body?.mode === "manual") {
    const parsed = manualQuizSchema.parse(body);
    const quiz = createManualQuiz(parsed);
    return NextResponse.json({ quiz }, { status: 201 });
  }

  if (body?.mode === "upgrade") {
    const parsed = upgradeQuizSchema.parse(body);
    const quiz = await upgradeOfflineQuizWithAi(parsed);
    return NextResponse.json({ quiz }, { status: 200 });
  }

  const parsed = generateQuizSchema.parse(body);
  const quiz = await generateQuiz(parsed);
  return NextResponse.json({ quiz }, { status: 201 });
});

export const PATCH = withApiHandler(async (req: Request) => {
  const body = await req.json();

  if (body?.action === "submit_self_grade") {
    const parsed = selfGradeSchema.parse(body);
    const attempt = submitSelfGradeAttempt(parsed);
    return NextResponse.json({ attempt });
  }

  if (body?.action === "update_manual") {
    const parsed = updateManualQuizSchema.parse(body);
    const quiz = updateQuizQuestions(parsed);
    return NextResponse.json({ quiz });
  }

  throw new ApiError(400, "Unsupported PATCH action");
});

export const DELETE = withApiHandler(async (req: Request) => {
  const { searchParams } = new URL(req.url);
  const quizId = searchParams.get("quizId");
  if (!quizId) {
    throw new ApiError(400, "quizId required");
  }
  const result = deleteQuiz(quizId);
  return NextResponse.json(result);
});
