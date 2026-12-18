import { NextResponse } from "next/server";
import { withApiHandler } from "@/shared/api/route-handler";
import {
  discoverModelsSchema,
  discoverProviderModels,
} from "@/features/settings/server";

export const POST = withApiHandler(async (req: Request) => {
  const body = await req.json();
  const parsed = discoverModelsSchema.parse(body);
  try {
    const result = await discoverProviderModels(parsed);
    return NextResponse.json({ ok: true, ...result });
  } catch (err) {
    if (err instanceof Error && err.name === "ApiError") {
      throw err;
    }
    const message =
      err instanceof Error ? err.message : "Failed to fetch models";
    return NextResponse.json({ ok: false, error: message, models: [] }, { status: 400 });
  }
});
