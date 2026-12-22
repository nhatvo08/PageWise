import { NextResponse } from "next/server";
import { withApiHandler } from "@/shared/api/route-handler";
import {
  applySettingsProfile,
  deleteSettingsProfile,
  updateSettingsProfile,
  updateSettingsProfileSchema,
} from "@/features/settings/server";

export const PATCH = withApiHandler(
  async (req: Request, context: { params: Promise<{ id: string }> }) => {
    const { id } = await context.params;
    const raw = await req.json();
    const parsed = updateSettingsProfileSchema.parse(raw);
    const profile = updateSettingsProfile(id, parsed);
    if (!profile) {
      return NextResponse.json({ error: "Profile not found" }, { status: 404 });
    }
    return NextResponse.json({ profile });
  }
);

export const POST = withApiHandler(
  async (_req: Request, context: { params: Promise<{ id: string }> }) => {
    const { id } = await context.params;
    const result = applySettingsProfile(id);
    if (!result) {
      return NextResponse.json({ error: "Profile not found" }, { status: 404 });
    }
    return NextResponse.json({ ok: true, ...result });
  }
);

export const DELETE = withApiHandler(
  async (_req: Request, context: { params: Promise<{ id: string }> }) => {
    const { id } = await context.params;
    const deleted = deleteSettingsProfile(id);
    if (!deleted) {
      return NextResponse.json({ error: "Profile not found" }, { status: 404 });
    }
    return NextResponse.json({ ok: true });
  }
);
