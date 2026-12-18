import { NextResponse } from "next/server";
import { withApiHandler } from "@/shared/api/route-handler";
import {
  createProvider,
  createProviderSchema,
  listProviders,
} from "@/features/settings/server";

export const GET = withApiHandler(async () => {
  const providers = listProviders();
  return NextResponse.json({ providers });
});

export const POST = withApiHandler(async (req: Request) => {
  const body = await req.json();
  const parsed = createProviderSchema.parse(body);
  const result = createProvider(parsed);
  return NextResponse.json(result, { status: 201 });
});
