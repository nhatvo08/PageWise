import { NextResponse } from "next/server";
import { z } from "zod";
import {
  listSettingsAuditLogs,
  pruneSettingsAuditLogs,
  rollbackSettingsAuditLog,
} from "@/features/settings/server";
import { withApiHandler } from "@/shared/api/route-handler";

const auditMutationSchema = z.discriminatedUnion("action", [
  z.object({
    action: z.literal("rollback"),
    auditId: z.string().trim().min(1).max(80),
  }),
  z.object({
    action: z.literal("prune"),
  }),
]);

export const GET = withApiHandler(async (req: Request) => {
  const url = new URL(req.url);
  const action = url.searchParams.get("action") ?? undefined;
  const search = url.searchParams.get("search") ?? undefined;
  const limitRaw = url.searchParams.get("limit");
  const limit = limitRaw ? Number(limitRaw) : undefined;
  const logs = listSettingsAuditLogs({ action, search, limit });
  return NextResponse.json({ logs });
});

export const POST = withApiHandler(async (req: Request) => {
  const body = auditMutationSchema.parse(await req.json());
  if (body.action === "prune") {
    return NextResponse.json({ ok: true, ...pruneSettingsAuditLogs() });
  }
  const result = rollbackSettingsAuditLog(body.auditId);
  return NextResponse.json({ ok: true, ...result });
});
