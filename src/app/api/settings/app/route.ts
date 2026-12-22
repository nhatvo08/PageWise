import { NextResponse } from "next/server";
import { getRawGlobalSettingsMap, saveAppSettings } from "@/features/settings/server";
import { withApiHandler } from "@/shared/api/route-handler";

export const GET = withApiHandler(async () =>
  NextResponse.json({ settings: getRawGlobalSettingsMap() })
);

export const PUT = withApiHandler(async (req: Request) => {
  saveAppSettings(await req.json());
  return NextResponse.json({ ok: true });
});
