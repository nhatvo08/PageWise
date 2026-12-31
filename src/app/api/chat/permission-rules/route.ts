import { NextResponse } from "next/server";
import { z } from "zod";
import { ApiError, withApiHandler } from "@/shared/api/route-handler";
import {
  deletePermissionRule,
  listPermissionRules,
  upsertPermissionRule,
} from "@/features/chat/server";
import { parsePermissionRuleExpression } from "@/core";

const upsertRuleSchema = z.object({
  id: z.string().max(120).optional(),
  scope: z.enum(["global", "project", "session"]).default("global"),
  projectId: z.string().max(120).nullable().optional(),
  sessionId: z.string().max(120).nullable().optional(),
  expression: z.string().min(1).max(400).optional(),
  toolPattern: z.string().min(1).max(120).optional(),
  argPattern: z.string().max(300).nullable().optional(),
  decision: z.enum(["allow", "ask", "deny"]).default("allow"),
  note: z.string().max(300).optional(),
});

export const GET = withApiHandler(async (req: Request) => {
  const url = new URL(req.url);
  const scope = url.searchParams.get("scope") as "global" | "project" | "session" | null;
  const projectId = url.searchParams.get("projectId");
  const sessionId = url.searchParams.get("sessionId");
  const rules = listPermissionRules({
    ...(scope === "global" || scope === "project" || scope === "session" ? { scope } : {}),
    ...(projectId ? { projectId } : {}),
    ...(sessionId ? { sessionId } : {}),
  });
  return NextResponse.json({ rules });
});

export const POST = withApiHandler(async (req: Request) => {
  const parsed = upsertRuleSchema.parse(await req.json());
  const fromExpr = parsed.expression
    ? parsePermissionRuleExpression(parsed.expression)
    : null;
  const toolPattern = (parsed.toolPattern ?? fromExpr?.toolPattern ?? "").trim();
  const argPattern = parsed.argPattern ?? fromExpr?.argPattern ?? "";
  if (!toolPattern) {
    throw new ApiError(400, "toolPattern or expression is required");
  }
  const rule = upsertPermissionRule({
    id: parsed.id,
    scope: parsed.scope,
    projectId: parsed.projectId ?? null,
    sessionId: parsed.sessionId ?? null,
    toolPattern,
    argPattern,
    decision: parsed.decision,
    note: parsed.note,
  });
  return NextResponse.json({ ok: true, rule });
});

export const DELETE = withApiHandler(async (req: Request) => {
  const url = new URL(req.url);
  const id = url.searchParams.get("id");
  if (!id) throw new ApiError(400, "id query parameter is required");
  const deleted = deletePermissionRule(id);
  if (!deleted) throw new ApiError(404, "Permission rule not found");
  return NextResponse.json({ ok: true, id });
});
