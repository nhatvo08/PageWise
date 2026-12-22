import { NextResponse } from "next/server";
import { z } from "zod";
import { withApiHandler } from "@/shared/api/route-handler";
import {
  applySettingsJson,
  getRawGlobalSettingsMap,
  importSettingsJsonSchema,
  resetGlobalSettingsKeys,
  stripSecretsFromSettings,
} from "@/features/settings/server";

const resetSchema = z.object({
  keys: z.array(z.string().trim().min(1).max(120)).optional(),
});

export const GET = withApiHandler(async () => {
  const settings = stripSecretsFromSettings(getRawGlobalSettingsMap());
  return NextResponse.json({
    version: 1,
    exportedAt: new Date().toISOString(),
    secretsIncluded: false,
    settings,
  });
});

export const PUT = withApiHandler(async (req: Request) => {
  const raw = await req.json();
  const parsed = importSettingsJsonSchema.parse(raw);
  const result = applySettingsJson(parsed.settings, parsed.mode);
  return NextResponse.json({ ok: true, ...result });
});

export const DELETE = withApiHandler(async (req: Request) => {
  const raw = await req.json().catch(() => ({}));
  const parsed = resetSchema.parse(raw);
  const resetCount = resetGlobalSettingsKeys(parsed.keys);
  return NextResponse.json({ ok: true, resetCount });
});
