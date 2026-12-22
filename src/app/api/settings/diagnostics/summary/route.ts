import { NextResponse } from "next/server";
import { withApiHandler } from "@/shared/api/route-handler";
import { getDiagnosticsSummary } from "@/features/settings/server";

export const GET = withApiHandler(async () => {
  const summary = getDiagnosticsSummary();
  return NextResponse.json(summary);
});
