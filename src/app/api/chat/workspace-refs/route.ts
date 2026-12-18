import { NextResponse } from "next/server";
import { withApiHandler } from "@/shared/api/route-handler";
import { searchWorkspaceRefs } from "@/features/standalone-chat/server";

export const GET = withApiHandler(async (req: Request) => {
  const { searchParams } = new URL(req.url);
  const q = searchParams.get("q") || "";
  const refs = searchWorkspaceRefs(q);
  return NextResponse.json({ refs });
});
