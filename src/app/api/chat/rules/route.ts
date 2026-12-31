import { NextResponse } from "next/server";
import { z } from "zod";
import { ApiError, withApiHandler } from "@/shared/api/route-handler";
import {
  deleteInstructionRule,
  listInstructionRules,
  resolveHierarchicalRules,
  upsertInstructionRule,
} from "@/features/chat/server";

const upsertRuleSchema = z.object({
  id: z.string().max(120).optional(),
  scope: z.enum(["global", "project", "session"]).default("global"),
  projectId: z.string().max(120).nullable().optional(),
  sessionId: z.string().max(120).nullable().optional(),
  title: z.string().trim().min(1).max(140),
  contentMarkdown: z.string().trim().min(1).max(8_000),
  enabled: z.boolean().optional().default(true),
  priority: z.number().int().min(0).max(1000).optional().default(100),
});

export const GET = withApiHandler(async (req: Request) => {
  const url = new URL(req.url);
  const mode = url.searchParams.get("mode");
  const projectId = url.searchParams.get("projectId");
  const sessionId = url.searchParams.get("sessionId");
  const scope = url.searchParams.get("scope") as "global" | "project" | "session" | null;

  if (mode === "resolved") {
    const rules = resolveHierarchicalRules({ projectId, sessionId });
    return NextResponse.json({ rules });
  }
  const rules = listInstructionRules({
    ...(scope === "global" || scope === "project" || scope === "session" ? { scope } : {}),
    ...(projectId ? { projectId } : {}),
    ...(sessionId ? { sessionId } : {}),
  });
  return NextResponse.json({ rules });
});

export const POST = withApiHandler(async (req: Request) => {
  const parsed = upsertRuleSchema.parse(await req.json());
  const rule = upsertInstructionRule(parsed);
  return NextResponse.json({ ok: true, rule });
});

export const DELETE = withApiHandler(async (req: Request) => {
  const url = new URL(req.url);
  const id = url.searchParams.get("id");
  if (!id) throw new ApiError(400, "id query parameter is required");
  const deleted = deleteInstructionRule(id);
  if (!deleted) throw new ApiError(404, "Instruction rule not found");
  return NextResponse.json({ ok: true, id });
});
