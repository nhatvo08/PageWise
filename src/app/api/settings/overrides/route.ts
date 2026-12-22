import { NextResponse } from "next/server";
import { withApiHandler } from "@/shared/api/route-handler";
import {
  deleteOverrideSchema,
  deleteScopeOverride,
  getScopeOverridesMap,
  settingOverrideScopeSchema,
  upsertOverrideSchema,
  upsertScopeOverride,
} from "@/features/settings/server";

export const GET = withApiHandler(async (req: Request) => {
  const url = new URL(req.url);
  const scope = settingOverrideScopeSchema.parse(url.searchParams.get("scope"));
  const scopeId = (url.searchParams.get("scopeId") ?? "").trim();
  if (!scopeId) {
    return NextResponse.json({ error: "scopeId is required" }, { status: 400 });
  }
  const overrides = getScopeOverridesMap(scope, scopeId);
  return NextResponse.json({ scope, scopeId, overrides });
});

export const PUT = withApiHandler(async (req: Request) => {
  const raw = await req.json();
  const parsed = upsertOverrideSchema.parse(raw);
  const entry = upsertScopeOverride(
    parsed.scope,
    parsed.scopeId,
    parsed.key,
    parsed.value
  );
  return NextResponse.json({ ok: true, entry });
});

export const DELETE = withApiHandler(async (req: Request) => {
  const raw = await req.json();
  const parsed = deleteOverrideSchema.parse(raw);
  const deleted = deleteScopeOverride(parsed.scope, parsed.scopeId, parsed.key);
  return NextResponse.json({ ok: true, deleted });
});
