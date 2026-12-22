import { NextResponse } from "next/server";
import { withApiHandler } from "@/shared/api/route-handler";
import {
  createSettingsProfile,
  createSettingsProfileSchema,
  listSettingsProfiles,
} from "@/features/settings/server";

export const GET = withApiHandler(async () => {
  const profiles = listSettingsProfiles();
  return NextResponse.json({ profiles });
});

export const POST = withApiHandler(async (req: Request) => {
  const raw = await req.json();
  const parsed = createSettingsProfileSchema.parse(raw);
  const profile = createSettingsProfile(parsed);
  return NextResponse.json({ profile }, { status: 201 });
});
