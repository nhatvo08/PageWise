import { NextResponse } from "next/server";
import { testWebSearchProvider } from "@/features/settings/server";
import { withApiHandler } from "@/shared/api/route-handler";

export const POST = withApiHandler(async (req: Request) => {
  const body = await req.json().catch(() => ({}));
  const result = await testWebSearchProvider(body, req.signal);
  return NextResponse.json(result);
});
