import { NextResponse } from "next/server";
import {
  getStudySessionById,
  updateStudySession,
} from "@/features/study-session/server";
import { withApiHandler } from "@/shared/api/route-handler";

export const GET = withApiHandler(
  async (_req: Request, context: { params: Promise<{ id: string }> }) => {
    const { id } = await context.params;
    const session = getStudySessionById(id);
    return NextResponse.json({ session });
  }
);

export const PATCH = withApiHandler(
  async (req: Request, context: { params: Promise<{ id: string }> }) => {
    const { id } = await context.params;
    const body = await req.json();
    const session = await updateStudySession(id, body);
    return NextResponse.json({ session });
  }
);
