import { NextResponse } from "next/server";
import { ApiError, withApiHandler } from "@/shared/api/route-handler";
import {
  createAssistantSchema,
  createChatAssistant,
  deleteChatAssistant,
  listChatAssistants,
  updateAssistantSchema,
  updateChatAssistant,
} from "@/features/standalone-chat/server";

export const GET = withApiHandler(async (req: Request) => {
  const { searchParams } = new URL(req.url);
  const locale = searchParams.get("locale") === "en" ? "en" : "vi";
  const assistants = listChatAssistants(locale);
  return NextResponse.json({ assistants });
});

export const POST = withApiHandler(async (req: Request) => {
  const body = await req.json();
  const parsed = createAssistantSchema.parse(body);
  const assistant = createChatAssistant(parsed);
  return NextResponse.json({ assistant }, { status: 201 });
});

export const PATCH = withApiHandler(async (req: Request) => {
  const body = await req.json();
  const parsed = updateAssistantSchema.parse(body);
  const assistant = updateChatAssistant(parsed);
  return NextResponse.json({ assistant });
});

export const DELETE = withApiHandler(async (req: Request) => {
  const { searchParams } = new URL(req.url);
  const id = searchParams.get("id");
  if (!id) throw new ApiError(400, "id required");
  deleteChatAssistant(id);
  return NextResponse.json({ ok: true });
});
