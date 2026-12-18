import { NextResponse } from "next/server";
import { withApiHandler } from "@/shared/api/route-handler";
import {
  courseExamRequestSchema, examSubmissionSchema,
  listExamSessions, startExamSession, submitExamSession,
} from "@/features/courses/server";

type Context = { params: Promise<{ id: string }> };

export const GET = withApiHandler(async (_req: Request, ctx: Context) => {
  const { id } = await ctx.params;
  return NextResponse.json({ sessions: listExamSessions(id) });
});

export const POST = withApiHandler(async (req: Request, ctx: Context) => {
  const { id } = await ctx.params;
  const input = courseExamRequestSchema.parse(await req.json());
  return NextResponse.json({ session: await startExamSession(id, input) }, { status: 201 });
});

export const PUT = withApiHandler(async (req: Request, ctx: Context) => {
  const { id } = await ctx.params;
  const input = examSubmissionSchema.parse(await req.json());
  return NextResponse.json({ session: submitExamSession(id, input.id, input.answers) });
});
