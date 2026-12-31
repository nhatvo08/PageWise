import { NextResponse } from "next/server";
import { z } from "zod";
import { ApiError, withApiHandler } from "@/shared/api/route-handler";
import {
  deleteCustomSubagent,
  listCustomSubagents,
  listSubagentRunsForSession,
  upsertCustomSubagent,
} from "@/features/chat/server";

const customSubagentSchema = z.object({
  id: z.string().max(120).optional(),
  slug: z.string().trim().min(2).max(40),
  name: z.string().trim().min(2).max(80),
  description: z.string().max(300).optional(),
  systemPrompt: z.string().trim().min(8).max(6_000),
  allowSandboxWrite: z.boolean().optional().default(false),
  maxSteps: z.number().int().min(2).max(16).optional().default(8),
});

export const GET = withApiHandler(async (req: Request) => {
  const url = new URL(req.url);
  const sessionId = url.searchParams.get("sessionId");
  const runs = sessionId ? listSubagentRunsForSession(sessionId, 30) : [];
  const customPresets = listCustomSubagents();
  return NextResponse.json({ runs, customPresets });
});

export const POST = withApiHandler(async (req: Request) => {
  const parsed = customSubagentSchema.parse(await req.json());
  const preset = upsertCustomSubagent(parsed);
  return NextResponse.json({ ok: true, preset });
});

export const DELETE = withApiHandler(async (req: Request) => {
  const url = new URL(req.url);
  const id = url.searchParams.get("id");
  if (!id) throw new ApiError(400, "id query parameter is required");
  const deleted = deleteCustomSubagent(id);
  if (!deleted) throw new ApiError(404, "Custom subagent preset not found");
  return NextResponse.json({ ok: true, id });
});
