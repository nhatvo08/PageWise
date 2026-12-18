import { NextResponse } from "next/server";
import { withApiHandler } from "@/shared/api/route-handler";
import {
  cloneProvider,
  cloneProviderSchema,
} from "@/features/settings/server";

export const POST = withApiHandler(
  async (req: Request, context: { params: Promise<{ id: string }> }) => {
    const { id } = await context.params;
    const raw = await req.json().catch(() => ({}));
    const parsed = cloneProviderSchema.parse(raw ?? {});
    const result = cloneProvider(id, parsed);
    return NextResponse.json(result, { status: 201 });
  }
);
