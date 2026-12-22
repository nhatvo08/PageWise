import { NextRequest, NextResponse } from "next/server";
import { withApiHandler } from "@/shared/api/route-handler";
import {
  deleteCustomShapePack,
  getCustomShapePackById,
  upsertCustomShapePack,
} from "@/features/notes/server";

export const GET = withApiHandler(
  async (_req: NextRequest, ctx: { params: Promise<{ id: string }> }) => {
    const { id } = await ctx.params;
    const pack = getCustomShapePackById(id);
    return NextResponse.json({ pack });
  }
);

export const PUT = withApiHandler(
  async (req: NextRequest, ctx: { params: Promise<{ id: string }> }) => {
    const { id } = await ctx.params;
    const body = (await req.json()) as { pack?: Record<string, unknown> };
    const candidate = body?.pack ?? body;
    const pack = upsertCustomShapePack({
      ...(candidate && typeof candidate === "object" ? candidate : {}),
      id,
    });
    return NextResponse.json({ pack });
  }
);

export const DELETE = withApiHandler(
  async (_req: NextRequest, ctx: { params: Promise<{ id: string }> }) => {
    const { id } = await ctx.params;
    deleteCustomShapePack(id);
    return NextResponse.json({ ok: true });
  }
);
