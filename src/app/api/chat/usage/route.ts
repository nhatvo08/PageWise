import { NextRequest, NextResponse } from "next/server";
import { withApiHandler } from "@/shared/api/route-handler";
import { getChatUsageSummary } from "@/features/chat/server";

export const GET = withApiHandler(async (req: NextRequest) => {
  const { searchParams } = new URL(req.url);
  const rawDays = Number(searchParams.get("days") ?? "30");
  const days = Number.isFinite(rawDays) ? Math.max(1, Math.min(90, Math.trunc(rawDays))) : 30;
  const sessionId = searchParams.get("sessionId") || null;
  const includeAllTasks = searchParams.get("allTasks") === "1";

  const summary = getChatUsageSummary({ days, sessionId, includeAllTasks });
  return NextResponse.json(summary);
});
