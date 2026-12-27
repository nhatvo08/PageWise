import { NextResponse } from "next/server";
import { clipperRequestSchema, processClipperRequest } from "@/features/library/server";
import { authorizeClip, getClipperSettings } from "@/features/settings/server";
import { buildClipperCorsHeaders } from "@/lib/security/request-guard";
import { formatErrorResponse, withApiHandler } from "@/shared/api/route-handler";

export const OPTIONS = withApiHandler(async (req: Request) => {
  const headers = buildClipperCorsHeaders(req.headers.get("origin"), getClipperSettings().origins);
  return new NextResponse(null, { status: 204, headers });
});

export const POST = withApiHandler(async (req: Request) => {
  const settings = getClipperSettings();
  const corsHeaders = buildClipperCorsHeaders(req.headers.get("origin"), settings.origins);
  try {
    authorizeClip(req, settings);
    const parsed = clipperRequestSchema.parse(await req.json());
    const locale = /^vi\b/i.test(req.headers.get("accept-language") || "") ? "vi" : "en";
    const result = await processClipperRequest(parsed, locale);
    return NextResponse.json(result.body, { status: result.status, headers: corsHeaders });
  } catch (err) {
    const res = formatErrorResponse(err);
    for (const [k, v] of Object.entries(corsHeaders)) {
      res.headers.set(k, v);
    }
    return res;
  }
});
