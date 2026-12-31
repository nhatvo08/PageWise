import { NextResponse } from "next/server";
import { ApiError, withApiHandler } from "@/shared/api/route-handler";
import { inspectSessionContext } from "@/features/chat/server";

export const GET = withApiHandler(async (req: Request) => {
  const url = new URL(req.url);
  const sessionId = url.searchParams.get("sessionId");
  const locale = url.searchParams.get("locale") === "en" ? "en" : "vi";
  const rawWindow = url.searchParams.get("contextWindow");
  const contextWindow = rawWindow ? Number(rawWindow) : undefined;

  if (!sessionId) {
    throw new ApiError(400, "sessionId query parameter is required");
  }
  const report = inspectSessionContext({
    sessionId,
    locale,
    contextWindow: Number.isFinite(contextWindow) ? contextWindow : undefined,
  });
  if (!report) {
    throw new ApiError(404, "Chat session not found");
  }
  return NextResponse.json({ report });
});
