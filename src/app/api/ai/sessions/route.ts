import { NextResponse } from "next/server";
import {
  createChatSessionSchema,
  createDocumentChatSession,
  deleteDocumentChatSession,
  listChatSessionsOrMessages,
  updateChatSessionSchema,
  updateDocumentChatSession,
} from "@/features/chat/server";
import { ApiError, withApiHandler } from "@/shared/api/route-handler";

export const GET = withApiHandler(async (req: Request) => {
  const { searchParams } = new URL(req.url);
  const result = listChatSessionsOrMessages(
    searchParams.get("documentId"),
    searchParams.get("sessionId")
  );
  return NextResponse.json(result);
});

export const POST = withApiHandler(async (req: Request) => {
  const parsed = createChatSessionSchema.parse(await req.json());
  return NextResponse.json(createDocumentChatSession(parsed), { status: 201 });
});

export const PATCH = withApiHandler(async (req: Request) => {
  const parsed = updateChatSessionSchema.parse(await req.json());
  return NextResponse.json(updateDocumentChatSession(parsed));
});

export const DELETE = withApiHandler(async (req: Request) => {
  const { searchParams } = new URL(req.url);
  const sessionId = searchParams.get("sessionId");
  if (!sessionId) throw new ApiError(400, "sessionId required");
  deleteDocumentChatSession(sessionId);
  return NextResponse.json({ ok: true });
});
