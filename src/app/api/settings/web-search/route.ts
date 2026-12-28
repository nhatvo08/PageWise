import { NextResponse } from "next/server";
import {
  readWebSearchSettings,
  updateWebSearchSettings,
} from "@/features/settings/server";
import { withApiHandler } from "@/shared/api/route-handler";

export const GET = withApiHandler(async () =>
  NextResponse.json({ settings: readWebSearchSettings() })
);

export const PUT = withApiHandler(async (req: Request) => {
  const settings = updateWebSearchSettings(await req.json());
  return NextResponse.json({ ok: true, settings });
});
