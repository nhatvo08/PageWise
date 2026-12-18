import { NextResponse } from "next/server";
import { withApiHandler } from "@/shared/api/route-handler";
import { getDashboardSummary } from "@/features/dashboard/server";

export const dynamic = "force-dynamic";

export const GET = withApiHandler(async () => {
  const summary = getDashboardSummary();
  return NextResponse.json(summary);
});
