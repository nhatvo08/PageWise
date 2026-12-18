import { NextResponse } from "next/server";
import { withApiHandler } from "@/shared/api/route-handler";
import {
  testProviderConnection,
  testProviderSchema,
} from "@/features/settings/server";

export const POST = withApiHandler(async (req: Request) => {
  const body = await req.json();
  const parsed = testProviderSchema.parse(body);
  const result = await testProviderConnection(parsed);
  return NextResponse.json(result, { status: result.ok ? 200 : 400 });
});
