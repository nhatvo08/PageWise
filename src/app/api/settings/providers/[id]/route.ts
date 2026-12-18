import { NextResponse } from "next/server";
import { withApiHandler } from "@/shared/api/route-handler";
import {
  deleteProvider,
  updateProvider,
  updateProviderSchema,
} from "@/features/settings/server";

export const PATCH = withApiHandler(
  async (req: Request, context: { params: Promise<{ id: string }> }) => {
    const { id } = await context.params;
    const body = await req.json();
    const parsed = updateProviderSchema.parse(body);
    return NextResponse.json(updateProvider(id, parsed));
  }
);

export const DELETE = withApiHandler(
  async (_req: Request, context: { params: Promise<{ id: string }> }) => {
    const { id } = await context.params;
    return NextResponse.json(deleteProvider(id));
  }
);
