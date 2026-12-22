import { NextRequest, NextResponse } from "next/server";
import {
  forgotPasswordSchema,
  getAppOrigin,
  getClientIp,
  requestPasswordReset,
} from "@/features/auth/server";
import { readRequestBodyWithLimit } from "@/lib/security/request-body";
import { formatErrorResponse } from "@/shared/api/route-handler";

export async function POST(req: NextRequest) {
  try {
    const raw = await readRequestBodyWithLimit(req, 4096);
    const input = forgotPasswordSchema.parse(JSON.parse(raw.toString("utf8")));
    const locale = req.cookies.get("pw_locale")?.value === "en" ? "en" : "vi";
    const result = await requestPasswordReset({
      email: input.email,
      origin: getAppOrigin(req),
      source: getClientIp(req),
      locale,
    });
    if ("error" in result) {
      return NextResponse.json({ error: result.error }, { status: result.status });
    }
    return NextResponse.json(result, { headers: { "Cache-Control": "no-store" } });
  } catch (err) {
    return formatErrorResponse(err);
  }
}
