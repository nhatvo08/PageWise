import { NextRequest, NextResponse } from "next/server";
import { withApiHandler } from "@/shared/api/route-handler";
import {
  listCustomShapePacks,
  upsertCustomShapePack,
} from "@/features/notes/server";

export const GET = withApiHandler(async () => {
  const packs = listCustomShapePacks();
  return NextResponse.json({ packs });
});

export const POST = withApiHandler(async (req: NextRequest) => {
  const body = (await req.json()) as { pack?: unknown };
  const pack = upsertCustomShapePack(body?.pack ?? body);
  return NextResponse.json({ pack }, { status: 201 });
});
