import { NextResponse } from "next/server";
import { z } from "zod";
import { withApiHandler } from "@/shared/api/route-handler";
import {
  bulkDeleteStandaloneSessions,
  exportAllStandaloneSessions,
  getStandaloneChatStats,
} from "@/features/standalone-chat/server";

const deleteScopeSchema = z.enum(["unpinned", "all"]);

export const GET = withApiHandler(async (req: Request) => {
  const { searchParams } = new URL(req.url);
  const includeMessages = searchParams.get("includeMessages") === "1";
  const stats = getStandaloneChatStats();

  if (includeMessages) {
    const sessions = exportAllStandaloneSessions();
    return NextResponse.json({ stats, sessions, exportedAt: Date.now() });
  }

  return NextResponse.json({ stats });
});

export const DELETE = withApiHandler(async (req: Request) => {
  const { searchParams } = new URL(req.url);
  const scope = deleteScopeSchema.parse(searchParams.get("scope") ?? "unpinned");
  const result = bulkDeleteStandaloneSessions(scope);
  return NextResponse.json({ ok: true, ...result });
});
