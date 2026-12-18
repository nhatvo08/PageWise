import { NextResponse } from "next/server";
import { ApiError, withApiHandler } from "@/shared/api/route-handler";
import {
  createChatProject,
  createProjectSchema,
  deleteChatProject,
  listChatProjects,
  updateChatProject,
  updateProjectSchema,
} from "@/features/standalone-chat/server";

export const GET = withApiHandler(async () => {
  const projects = listChatProjects();
  return NextResponse.json({ projects });
});

export const POST = withApiHandler(async (req: Request) => {
  const body = await req.json();
  const parsed = createProjectSchema.parse(body);
  const project = createChatProject(parsed);
  return NextResponse.json({ project }, { status: 201 });
});

export const PATCH = withApiHandler(async (req: Request) => {
  const body = await req.json();
  const parsed = updateProjectSchema.parse(body);
  const project = updateChatProject(parsed);
  return NextResponse.json({ project });
});

export const DELETE = withApiHandler(async (req: Request) => {
  const { searchParams } = new URL(req.url);
  const id = searchParams.get("id");
  if (!id) throw new ApiError(400, "id required");
  deleteChatProject(id);
  return NextResponse.json({ ok: true });
});
