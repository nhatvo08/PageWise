import { NextResponse } from "next/server";
import { withApiHandler } from "@/shared/api/route-handler";
import { gradeQuizAttempt, gradeQuizSchema } from "@/features/quiz/server";

export const POST = withApiHandler(async (req: Request) => {
  const body = await req.json();
  const parsed = gradeQuizSchema.parse(body);
  const attempt = await gradeQuizAttempt(parsed);
  return NextResponse.json({ attempt });
});
