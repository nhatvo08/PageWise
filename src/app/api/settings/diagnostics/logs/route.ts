import { NextResponse } from "next/server";
import { z } from "zod";
import { withApiHandler } from "@/shared/api/route-handler";
import {
  clearAllAiRequestLogs,
  listAiRequestLogs,
  pruneAiRequestLogs,
} from "@/features/settings/server";

const deleteLogsSchema = z.object({
  action: z.enum(["clear", "prune"]).optional().default("prune"),
});

export const GET = withApiHandler(async (req: Request) => {
  const url = new URL(req.url);
  const logs = listAiRequestLogs({
    task: url.searchParams.get("task") ?? undefined,
    status: url.searchParams.get("status") ?? undefined,
    search: url.searchParams.get("search") ?? undefined,
    limit: Number(url.searchParams.get("limit") || 100),
  });
  return NextResponse.json({ logs });
});

export const DELETE = withApiHandler(async (req: Request) => {
  const raw = await req.json().catch(() => ({}));
  const parsed = deleteLogsSchema.parse(raw);
  if (parsed.action === "clear") {
    const deletedCount = clearAllAiRequestLogs();
    return NextResponse.json({ ok: true, deletedCount });
  }
  const pruned = pruneAiRequestLogs();
  return NextResponse.json({
    ok: true,
    deletedCount: pruned.deletedByAge + pruned.deletedByCap,
    ...pruned,
  });
});
